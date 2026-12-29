import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import L from "leaflet";
import { Truck, CheckCircle2, Send } from "lucide-react";
import { Badge, Button } from "./ui";
import { CAMPUS_ORIGIN_GEO } from "./data";
import { supports3D } from "./scene/stage";
import type { CompartmentId, DestinationCategory, SimulationState } from "./types";

function routeColor(category: DestinationCategory) {
  if (category === "recycling-expired") return "#c46246";
  return category === "ngo-takeback" ? "#3f7856" : "#c78c36";
}

const CityScene3D = dynamic(() => import("./CityScene3D").then((module) => module.CityScene3D), {
  ssr: false,
  loading: () => <div className="campus-stage-shell scene-host scene-loading">Building the city…</div>,
});

interface DestinationMapPanelProps {
  state: SimulationState;
  onAnimateTransit: (destId: string, compartment: CompartmentId) => void;
  onCompleteJourney: () => void;
}

export function DestinationMapPanel({ state, onAnimateTransit, onCompleteJourney }: DestinationMapPanelProps) {
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<"all" | DestinationCategory>("all");
  const [selectedDestId, setSelectedDestId] = useState<string>("dest-ngo-takeback");
  const [can3D] = useState(supports3D);
  const [showStreetMap, setShowStreetMap] = useState(!can3D);

  const destinations = useMemo(
    () =>
      Object.values(state.destinations).filter(
        (destination) => categoryFilter === "all" || destination.category === categoryFilter,
      ),
    [state.destinations, categoryFilter],
  );

  useEffect(() => {
    if (!showStreetMap || !mapEl.current || mapRef.current) return;
    const map = L.map(mapEl.current, { scrollWheelZoom: false, zoomAnimation: false }).setView(
      [CAMPUS_ORIGIN_GEO.lat, CAMPUS_ORIGIN_GEO.lon],
      12,
    );
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.stop();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, [showStreetMap]);

  useEffect(() => {
    const map = mapRef.current;
    if (!showStreetMap || !map) return;
    const tiles = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "© OpenStreetMap contributors",
      maxZoom: 18,
    }).addTo(map);
    return () => {
      tiles.remove();
    };
  }, [showStreetMap]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const bounds: [number, number][] = [
      [CAMPUS_ORIGIN_GEO.lat, CAMPUS_ORIGIN_GEO.lon],
      ...destinations.map((d): [number, number] => [d.lat, d.lon]),
    ];
    if (bounds.length > 1) {
      map.fitBounds(L.latLngBounds(bounds), { padding: [40, 40], maxZoom: 13, animate: false });
    }
  }, [destinations, showStreetMap]);

  useEffect(() => {
    const group = layerRef.current;
    const map = mapRef.current;
    if (!group || !map) return;
    group.clearLayers();

    const campusIcon = L.divIcon({
      className: "sim-leaflet-pin campus",
      html: "<span>🏫</span>",
      iconSize: [38, 38],
      iconAnchor: [19, 19],
    });
    L.marker([CAMPUS_ORIGIN_GEO.lat, CAMPUS_ORIGIN_GEO.lon], { icon: campusIcon })
      .addTo(group)
      .bindTooltip(`${CAMPUS_ORIGIN_GEO.name}`, { direction: "top" });

    destinations.forEach((d) => {
      const color = routeColor(d.category);

      L.polyline(
        [
          [CAMPUS_ORIGIN_GEO.lat, CAMPUS_ORIGIN_GEO.lon],
          [d.lat, d.lon],
        ],
        {
          color,
          weight: selectedDestId === d.id ? 4.5 : 2.8,
          dashArray: "7 7",
          opacity: selectedDestId === d.id ? 0.95 : 0.65,
        },
      ).addTo(group);

      const pinIcon = L.divIcon({
        className: "sim-leaflet-pin dest",
        html: `<span style="background:${color}">✳</span>`,
        iconSize: [34, 42],
        iconAnchor: [17, 38],
      });
      const marker = L.marker([d.lat, d.lon], { icon: pinIcon }).addTo(group);
      const tip = document.createElement("div");
      tip.textContent = `${d.name} — Simulated / Not a confirmed partner`;
      marker.bindTooltip(tip);
      marker.on("click", () => setSelectedDestId(d.id));
    });

    state.shipments
      .filter((s) => s.status === "in-transit")
      .forEach((ship) => {
        const dest = state.destinations[ship.destinationId];
        if (!dest) return;
        const lat = CAMPUS_ORIGIN_GEO.lat + (dest.lat - CAMPUS_ORIGIN_GEO.lat) * ship.progress;
        const lon = CAMPUS_ORIGIN_GEO.lon + (dest.lon - CAMPUS_ORIGIN_GEO.lon) * ship.progress;
        const truckIcon = L.divIcon({
          className: "sim-leaflet-pin transit",
          html: `<span>🚚</span>`,
          iconSize: [34, 34],
          iconAnchor: [17, 17],
        });
        L.marker([lat, lon], { icon: truckIcon })
          .addTo(group)
          .bindTooltip(
            `Simulated Van (${Math.round(ship.progress * 100)}%) · ${
              ship.compartment === "B"
                ? "Unused & New → NGO"
                : ship.compartment === "A"
                  ? "Expired → Recycling"
                  : "Loose → Recycling"
            }`,
          );
      });
  }, [destinations, selectedDestId, state.shipments, state.destinations, showStreetMap]);

  const selectedDest = destinations.find((destination) => destination.id === selectedDestId) ?? destinations[0];

  return (
    <div className="space-y-4">
      <section className="panel space-y-3" aria-labelledby="delivery-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="delivery-heading" className="text-xl">
              Delivery routes
            </h2>
            <p className="text-sm text-slate-600">From campus to proposed take-back and treatment partners.</p>
          </div>
          <Button type="button" onClick={onCompleteJourney}>
            <Truck size={16} aria-hidden /> Run all 3 routes
          </Button>
        </div>
        {showStreetMap ? (
          <div ref={mapEl} className="collector-map" aria-label="Street map of the example destinations" />
        ) : (
          <CityScene3D
            state={state}
            selectedId={selectedDest?.id ?? ""}
            shownIds={destinations.map((destination) => destination.id)}
            onSelect={setSelectedDestId}
          />
        )}
        <div className="medbox-route-key" role="group" aria-label="Highlight a route">
          {destinations.map((destination) => (
            <button
              type="button"
              key={destination.id}
              aria-pressed={selectedDest?.id === destination.id}
              onClick={() => setSelectedDestId(destination.id)}
            >
              <span aria-hidden="true" style={{ background: routeColor(destination.category) }} />
              {destination.acceptedCategories.includes("A")
                ? "Expired"
                : destination.acceptedCategories.includes("B")
                  ? "Unused & new"
                  : "Loose"}
              <strong>{destination.itemsDelivered} delivered</strong>
            </button>
          ))}
        </div>
        {selectedDest && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
            <p className="text-sm">
              <strong>{selectedDest.name}</strong>
              <br />
              <span className="text-slate-600">{selectedDest.collectionStatus}</span>
            </p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => onAnimateTransit(selectedDest.id, selectedDest.acceptedCategories[0] ?? "A")}
            >
              <Send size={15} aria-hidden /> Preview route
            </Button>
          </div>
        )}
      </section>

      <details className="sim-advanced">
        <summary>Map options and destination details</summary>
        <div className="button-row">
          <select
            aria-label="Filter destination category"
            value={categoryFilter}
            onChange={(event) => setCategoryFilter(event.target.value as "all" | DestinationCategory)}
          >
            <option value="all">All routes</option>
            <option value="recycling-expired">Expired medicines</option>
            <option value="ngo-takeback">Unused &amp; new intact packs</option>
            <option value="recycling-loose">Loose medicines</option>
          </select>
          <Button type="button" variant="secondary" size="sm" onClick={() => setShowStreetMap((show) => !show)} disabled={!can3D}>
            {showStreetMap ? "Show 3D city" : "Show street map"}
          </Button>
        </div>
        {selectedDest && (
          <p className="text-sm text-slate-700">
            {selectedDest.proposedRouteSummary} {selectedDest.notes}
          </p>
        )}
        <p className="text-sm text-slate-600">
          Running all three routes adds sample packs to empty bins. The facilities are illustrative.
        </p>
      </details>

      <details className="sim-advanced">
        <summary>Transit log</summary>
        {state.shipments.length === 0 ? (
          <p className="muted">No vans dispatched yet.</p>
        ) : (
          <ul className="shipment-list">
            {state.shipments.slice(0, 6).map((shipment) => (
              <li key={shipment.id} className="shipment-row">
                {shipment.status === "delivered" ? (
                  <CheckCircle2 size={17} aria-hidden />
                ) : (
                  <Truck size={17} aria-hidden />
                )}
                <strong className="flex-1">
                  {shipment.destinationName} {shipment.quantity ? `(${shipment.quantity} packs)` : "(route preview)"}
                </strong>
                <Badge tone={shipment.status === "delivered" ? "" : "amber"}>
                  {shipment.status === "in-transit"
                    ? `${Math.round(shipment.progress * 100)}% en route`
                    : shipment.quantity
                      ? "Delivered"
                      : "Preview complete"}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </details>
    </div>
  );
}
