import type { Place } from "@/lib/types";
import { haversineKm } from "@/lib/utils";
import bengaluru from "@/data/bengaluru-health.json";

/** Hospitals and clinics in Bengaluru, downloaded once from OpenStreetMap (see src/data). */
const LOCAL = bengaluru as { meta: { area: string; fetched: string }; places: Omit<Place, "distanceKm">[] };
const LOCAL_BOUNDS = { south: 12.7, north: 13.25, west: 77.3, east: 77.85 };
const insideLocal = (lat: number, lng: number) =>
  lat >= LOCAL_BOUNDS.south && lat <= LOCAL_BOUNDS.north && lng >= LOCAL_BOUNDS.west && lng <= LOCAL_BOUNDS.east;

// Free OpenStreetMap services: no API key needed. Mirrors are tried in order.
const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
const OSRM = "https://router.project-osrm.org/table/v1/driving/";
const UA = "MedCycle student project (DTL)";

interface OsmElement {
  id: number;
  type: string;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const lat = Number(url.searchParams.get("lat"));
  const lng = Number(url.searchParams.get("lng"));
  const kind = url.searchParams.get("kind") === "pharmacy" ? "pharmacy" : "hospital";
  const radius = Math.min(Number(url.searchParams.get("radius")) || 8000, 25000);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return Response.json({ error: "Location missing." }, { status: 400 });
  }

  // Inside Bengaluru, use the bundled list: instant, works offline, and never "busy".
  if (kind === "hospital" && insideLocal(lat, lng)) {
    const near = LOCAL.places
      .map((p) => ({ ...p, distanceKm: haversineKm({ lat, lng }, p) }))
      .filter((p) => p.distanceKm * 1000 <= radius)
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 40);
    return Response.json({
      places: await rankByDriveTime(near, lat, lng),
      source: `OpenStreetMap, saved ${LOCAL.meta.fetched}`,
    });
  }

  const filters =
    kind === "hospital"
      ? ['["amenity"="hospital"]', '["amenity"="clinic"]', '["healthcare"="hospital"]']
      : ['["amenity"="pharmacy"]'];
  const query = `[out:json][timeout:20];(${filters
    .map((f) => `nwr${f}(around:${radius},${lat},${lng});`)
    .join("")});out center tags 80;`;

  let elements: OsmElement[] | null = null;
  for (const endpoint of OVERPASS) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": UA },
        body: "data=" + encodeURIComponent(query),
        signal: AbortSignal.timeout(20000),
      });
      if (res.ok) {
        elements = (await res.json()).elements;
        break;
      }
    } catch {
      // Try the next mirror.
    }
  }
  if (!elements) {
    return Response.json({ error: "The map data service is busy. Try again in a moment." }, { status: 502 });
  }

  const seen = new Set<string>();
  const places: Place[] = elements
    .map((el): Place | null => {
      const pLat = el.lat ?? el.center?.lat;
      const pLng = el.lon ?? el.center?.lon;
      const t = el.tags ?? {};
      if (pLat == null || pLng == null) return null;
      const name = t.name || t["name:en"];
      if (!name) return null;
      return {
        id: `${el.type}/${el.id}`,
        name,
        lat: pLat,
        lng: pLng,
        distanceKm: haversineKm({ lat, lng }, { lat: pLat, lng: pLng }),
        phone: t.phone || t["contact:phone"] || t["phone:mobile"],
        emergency: t.emergency === "yes",
        address: [t["addr:housenumber"], t["addr:street"], t["addr:suburb"] || t["addr:city"]]
          .filter(Boolean)
          .join(", "),
        kind: t.amenity || t.healthcare || kind,
      };
    })
    .filter((p): p is Place => {
      if (!p) return false;
      const key = p.name.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 25);

  return Response.json({ places: await rankByDriveTime(places, lat, lng), source: "OpenStreetMap (live)" });
}

/** Re-orders the closest places by real driving time (OSRM), which matters more than straight-line distance. */
async function rankByDriveTime(places: Place[], lat: number, lng: number): Promise<Place[]> {
  // Rank the closest ones by real driving time, which matters more than straight-line distance.
  const top = places.slice(0, 15);
  if (top.length) {
    try {
      const coords = [[lng, lat], ...top.map((p) => [p.lng, p.lat])].map((c) => c.join(",")).join(";");
      const res = await fetch(`${OSRM}${coords}?sources=0&annotations=duration,distance`, {
        headers: { "User-Agent": UA },
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const data = await res.json();
        const durations: (number | null)[] = data.durations?.[0] ?? [];
        const distances: (number | null)[] = data.distances?.[0] ?? [];
        top.forEach((p, i) => {
          const d = durations[i + 1];
          if (d != null) p.durationMin = Math.max(1, Math.round(d / 60));
          const km = distances[i + 1];
          if (km != null) p.distanceKm = km / 1000;
        });
        return [...top.sort((a, b) => (a.durationMin ?? 1e9) - (b.durationMin ?? 1e9)), ...places.slice(15)];
      }
    } catch {
      // Travel times are a bonus; straight-line order is still useful.
    }
  }

  return places;
}
