"use client";

import { useCallback, useState } from "react";

/** Used when the student doesn't share their location (central Bengaluru). */
export const FALLBACK: [number, number] = [12.9716, 77.5946];

export function useLocation() {
  const [coords, setCoords] = useState<[number, number] | null>(null);
  const [status, setStatus] = useState<"idle" | "locating" | "ok" | "denied">("idle");

  const request = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setStatus("denied");
      return;
    }
    setStatus("locating");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords([pos.coords.latitude, pos.coords.longitude]);
        setStatus("ok");
      },
      () => setStatus("denied"),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  }, []);

  return { coords, status, request };
}
