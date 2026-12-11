"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  Ambulance,
  Car,
  HeartHandshake,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  Phone,
  Send,
  Siren,
} from "lucide-react";
import { Badge, Button, Card, Notice, PageHeader } from "@/components/ui";
import { FALLBACK, useLocation } from "@/lib/location";
import { useHydrated, useStore } from "@/lib/store";
import type { Place } from "@/lib/types";
import { cn, directionsUrl } from "@/lib/utils";

const MapView = dynamic(() => import("@/components/MapView"), {
  ssr: false,
  loading: () => <div className="h-[320px] animate-pulse rounded-sm bg-slate-200" />,
});

const HELPLINES = [
  { number: "112", label: "Emergency", icon: Siren, tone: "bg-emergency" },
  { number: "108", label: "Ambulance", icon: Ambulance, tone: "border-2 border-red-700 text-red-700 hover:bg-red-50" },
  {
    number: "14416",
    label: "Tele-MANAS (mental health)",
    icon: HeartHandshake,
    tone: "border-2 border-slate-900 text-slate-900 hover:bg-white",
  },
];

export default function HospitalsPage() {
  const hydrated = useHydrated();
  const [profile] = useStore("profile");
  const { coords, status, request } = useLocation();
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emergencyOnly, setEmergencyOnly] = useState(false);
  const [includeClinics, setIncludeClinics] = useState(true);
  const [selected, setSelected] = useState<string | undefined>();

  useEffect(() => {
    request();
  }, [request]);

  const center = coords ?? FALLBACK;

  useEffect(() => {
    if (status !== "ok" && status !== "denied") return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`/api/places?kind=hospital&lat=${center[0]}&lng=${center[1]}&radius=10000`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        if (!cancelled) setPlaces(json.places);
      } catch (e) {
        if (!cancelled) setError((e as Error).message || "Couldn't load hospitals.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, center[0], center[1]]);

  const shown = useMemo(
    () => (places ?? []).filter((p) => (!emergencyOnly || p.emergency) && (includeClinics || p.kind !== "clinic")),
    [places, emergencyOnly, includeClinics],
  );
  const points = useMemo(
    () =>
      shown.map((p) => ({
        id: p.id,
        lat: p.lat,
        lng: p.lng,
        label: p.name,
        sub: p.durationMin ? `~${p.durationMin} min by road` : `${p.distanceKm.toFixed(1)} km`,
        color: p.emergency ? "#dc2626" : p.kind === "clinic" ? "#f59e0b" : "#e11d48",
      })),
    [shown],
  );

  const mapsLink = `https://maps.google.com/?q=${center[0]},${center[1]}`;
  const sosText = `I need help. My location: ${mapsLink}`;

  return (
    <div>
      <PageHeader
        art="ambulance"
        title="Hospitals & SOS"
        subtitle="Get help fast. Nearby hospitals are sorted by driving time."
      />

      <div className="mb-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
        {HELPLINES.map(({ number, label, icon: Icon, tone }) => (
          <a key={number} href={`tel:${number}`} className={cn("flex items-center gap-3 rounded-sm px-4 py-3", tone)}>
            <Icon size={22} strokeWidth={1.5} />
            <span>
              <span className="block font-mono text-xl leading-tight">{number}</span>
              <span className="block text-xs">{label}</span>
            </span>
          </a>
        ))}
      </div>

      {hydrated && (
        <Card className="mb-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm">
              <p className="font-medium">Send my location to my emergency contact</p>
              <p className="text-slate-500">
                {profile.emergencyPhone
                  ? `${profile.emergencyName || "Contact"} · ${profile.emergencyPhone}`
                  : "Add an emergency contact in your Health profile first."}
              </p>
            </div>
            <div className="flex gap-2">
              {profile.emergencyPhone ? (
                <>
                  <a
                    href={`sms:${profile.emergencyPhone}?&body=${encodeURIComponent(sosText)}`}
                    className="inline-flex items-center gap-2 rounded-sm bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800"
                  >
                    <Send size={14} /> SMS
                  </a>
                  <a
                    href={`https://wa.me/${profile.emergencyPhone.replace(/\D/g, "").replace(/^(\d{10})$/, "91$1")}?text=${encodeURIComponent(sosText)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 rounded-sm bg-white px-3 py-2 text-sm font-medium text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50"
                  >
                    WhatsApp
                  </a>
                </>
              ) : (
                <a href="/profile" className="text-sm font-medium text-teal-700 underline">
                  Add contact
                </a>
              )}
            </div>
          </div>
          {status !== "ok" && profile.emergencyPhone && (
            <p className="mt-2 text-xs text-amber-700">
              Your location isn&apos;t available, so the message will show an approximate city location.
            </p>
          )}
        </Card>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-3">
        {status === "locating" && (
          <span className="flex items-center gap-2 text-sm text-slate-600">
            <Loader2 size={16} className="animate-spin" /> Finding your location…
          </span>
        )}
        {status === "denied" && (
          <Notice tone="amber">
            Location is off, so this shows hospitals around central Bengaluru.{" "}
            <button className="font-medium underline" onClick={request}>
              Try again
            </button>
          </Notice>
        )}
        {status === "ok" && (
          <Button variant="secondary" size="sm" onClick={request}>
            <LocateFixed size={14} /> Refresh location
          </Button>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="accent-teal-700"
            checked={emergencyOnly}
            onChange={(e) => setEmergencyOnly(e.target.checked)}
          />
          Emergency departments only
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="accent-teal-700"
            checked={includeClinics}
            onChange={(e) => setIncludeClinics(e.target.checked)}
          />
          Include clinics
        </label>
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        <div className="lg:col-span-3 lg:order-2">
          <div className="lg:sticky lg:top-5">
            <MapView center={center} points={points} selectedId={selected} onSelect={setSelected} height={380} />
            <p className="mt-1 text-xs text-slate-500">
              Hospital data from OpenStreetMap. It may be incomplete, and not every hospital listed has an emergency
              department. Call ahead if you can.
            </p>
          </div>
        </div>
        <div className="space-y-3 lg:col-span-2 lg:order-1">
          {loading && (
            <p className="flex items-center gap-2 text-sm text-slate-600">
              <Loader2 size={16} className="animate-spin" /> Finding nearby hospitals…
            </p>
          )}
          {error && <Notice tone="red">{error}</Notice>}
          {places && !loading && shown.length === 0 && <Notice>No matches nearby. Try clearing the filters.</Notice>}
          {shown.map((p, i) => (
            <Card key={p.id} className={cn("p-4", selected === p.id && "ring-2 ring-teal-500")}>
              <button className="block w-full text-left" onClick={() => setSelected(p.id)}>
                <div className="flex items-start justify-between gap-2">
                  <p className="font-bold text-slate-900">
                    {i === 0 && !emergencyOnly && (
                      <span className="mr-1 text-xs font-medium text-teal-700">FASTEST ·</span>
                    )}
                    {p.name}
                  </p>
                  <span className="shrink-0 text-right text-sm">
                    {p.durationMin != null && (
                      <span className="block font-bold text-slate-900">{p.durationMin} min</span>
                    )}
                    <span className="block text-xs text-slate-500">{p.distanceKm.toFixed(1)} km</span>
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {p.emergency && <Badge tone="red">Emergency</Badge>}
                  <Badge>{p.kind === "clinic" ? "Clinic" : "Hospital"}</Badge>
                </div>
                {p.address && (
                  <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                    <MapPin size={12} /> {p.address}
                  </p>
                )}
              </button>
              <div className="mt-3 flex flex-wrap gap-2">
                <a
                  href={directionsUrl(p.lat, p.lng)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-sm bg-teal-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-800"
                >
                  <Navigation size={14} /> Directions
                </a>
                <a
                  href={`https://m.uber.com/ul/?action=setPickup&pickup=my_location&dropoff[latitude]=${p.lat}&dropoff[longitude]=${p.lng}&dropoff[nickname]=${encodeURIComponent(p.name)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-sm bg-white px-3 py-1.5 text-sm font-medium text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50"
                >
                  <Car size={14} /> Book a cab
                </a>
                {p.phone && (
                  <a
                    href={`tel:${p.phone.split(/[;,]/)[0].replace(/\s/g, "")}`}
                    className="inline-flex items-center gap-1.5 rounded-sm bg-white px-3 py-1.5 text-sm font-medium text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50"
                  >
                    <Phone size={14} /> Call
                  </a>
                )}
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
