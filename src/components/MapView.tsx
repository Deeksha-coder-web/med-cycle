"use client";

import { useEffect } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer, useMap } from "react-leaflet";

export interface MapPoint {
  id: string;
  lat: number;
  lng: number;
  label: string;
  sub?: string;
  color?: string;
}

function FitBounds({ points, center }: { points: MapPoint[]; center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    const all: [number, number][] = [center, ...points.map((p) => [p.lat, p.lng] as [number, number])];
    if (all.length > 1) map.fitBounds(all, { padding: [30, 30], maxZoom: 15 });
    else map.setView(center, 14);
  }, [map, points, center]);
  return null;
}

/** OpenStreetMap map. Load it with next/dynamic and ssr: false (Leaflet needs `window`). */
export default function MapView({
  center,
  points,
  selectedId,
  onSelect,
  height = 320,
}: {
  center: [number, number];
  points: MapPoint[];
  selectedId?: string;
  onSelect?: (id: string) => void;
  height?: number;
}) {
  return (
    <MapContainer
      center={center}
      zoom={13}
      style={{ height, width: "100%" }}
      className="z-0 rounded-sm ring-1 ring-slate-200"
      scrollWheelZoom={false}
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitBounds points={points} center={center} />
      <CircleMarker
        center={center}
        radius={9}
        pathOptions={{ color: "#fff", weight: 3, fillColor: "#2563eb", fillOpacity: 1 }}
      >
        <Popup>You are here</Popup>
      </CircleMarker>
      {points.map((p) => (
        <CircleMarker
          key={p.id}
          center={[p.lat, p.lng]}
          radius={p.id === selectedId ? 11 : 8}
          pathOptions={{ color: "#fff", weight: 2, fillColor: p.color ?? "#dc2626", fillOpacity: 0.95 }}
          eventHandlers={{ click: () => onSelect?.(p.id) }}
        >
          <Popup>
            <strong>{p.label}</strong>
            {p.sub && <div>{p.sub}</div>}
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
