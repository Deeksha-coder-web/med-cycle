import type { MedForm } from "./types";

export function uid() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function cn(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

/** Local date as YYYY-MM-DD (not UTC, so it matches the student's day). */
export function isoDate(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function daysUntil(date: string) {
  const target = new Date(date + "T23:59:59");
  return Math.ceil((target.getTime() - Date.now()) / 86_400_000);
}

export type ExpiryState = "expired" | "soon" | "ok" | "unknown";

export function expiryState(expiry?: string): ExpiryState {
  if (!expiry) return "unknown";
  const d = daysUntil(expiry);
  if (d < 0) return "expired";
  if (d <= 30) return "soon";
  return "ok";
}

/**
 * Normalises what packs and the AI return ("08/2027", "2027-08", "AUG 2027",
 * "2027-08-15") to YYYY-MM-DD. Month-only dates mean the last day of that month.
 */
export function normaliseExpiry(input?: string): string | undefined {
  if (!input) return undefined;
  const s = input
    .trim()
    .toUpperCase()
    .replace(/^(EXP(IRY)?(\s*DATE)?|USE\s+BEFORE|BEST\s+BEFORE)[.:\s]*/, "");
  const months = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  let y: number | undefined;
  let m: number | undefined;
  let d: number | undefined;
  let match: RegExpMatchArray | null;
  if ((match = s.match(/^(\d{4})-(\d{1,2})(?:-(\d{1,2}))?$/))) {
    y = +match[1];
    m = +match[2];
    d = match[3] ? +match[3] : undefined;
  } else if ((match = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/))) {
    d = +match[1];
    m = +match[2];
    y = +match[3];
  } else if ((match = s.match(/^(\d{1,2})[/.-](\d{2,4})$/))) {
    m = +match[1];
    y = +match[2];
  } else if ((match = s.match(/^([A-Z]{3})[A-Z]*[\s./-]*(\d{2,4})$/))) {
    m = months.indexOf(match[1]) + 1 || undefined;
    y = +match[2];
  }
  if (!y || !m || m < 1 || m > 12) return undefined;
  if (y < 100) y += 2000;
  if (!d) d = new Date(y, m, 0).getDate();
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function formatDate(date?: string) {
  if (!date) return "—";
  const d = new Date(date + "T00:00:00");
  if (isNaN(d.getTime())) return date;
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatTime(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function defaultTimes(timesPerDay?: number): string[] {
  switch (timesPerDay) {
    case 1:
      return ["09:00"];
    case 2:
      return ["09:00", "21:00"];
    case 3:
      return ["08:00", "14:00", "20:00"];
    case 4:
      return ["08:00", "12:00", "16:00", "20:00"];
    default:
      return [];
  }
}

export function toForm(value?: string): MedForm {
  const v = (value ?? "").toLowerCase();
  if (v.includes("cap")) return "capsule";
  if (v.includes("tab")) return "tablet";
  if (v.includes("syr") || v.includes("susp") || v.includes("liquid")) return "syrup";
  if (v.includes("drop")) return "drops";
  if (v.includes("cream") || v.includes("oint") || v.includes("gel")) return "cream";
  if (v.includes("inhal")) return "inhaler";
  if (v.includes("inj") || v.includes("syringe")) return "injection";
  return v ? "other" : "tablet";
}

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

export function directionsUrl(lat: number, lng: number) {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
}

export function downloadText(filename: string, text: string, mime = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
