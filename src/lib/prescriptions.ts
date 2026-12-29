import type { Medicine } from "./types";
import { isoDate } from "./utils";

/** Clock times used for each part of the day in Indian dosing notation (morning-afternoon-night). */
export const SLOT_TIMES = { morning: "08:00", afternoon: "14:00", evening: "18:00", night: "21:00", bedtime: "22:00" };
const DEFAULT_TIMES: Record<number, string[]> = {
  1: ["09:00"],
  2: ["09:00", "21:00"],
  3: ["08:00", "14:00", "20:00"],
  4: ["08:00", "12:00", "16:00", "20:00"],
};

const FRACTION: Record<string, number> = { "½": 0.5, "1/2": 0.5, "¼": 0.25, "1/4": 0.25 };

function amount(part: string): number {
  const p = part.trim();
  if (p in FRACTION) return FRACTION[p];
  const n = Number(p);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Usual clock times for a written frequency. These are only ever offered as a suggestion: nothing is
 * scheduled until the patient accepts them (see scheduleFromPrescription for the strict version).
 *   "1-0-1"   → 08:00, 21:00 (1 each)
 *   "1-1-1"   → 08:00, 14:00, 21:00
 *   "0-0-1"   → 21:00
 *   "1-1-1-1" → 08:00, 14:00, 18:00, 22:00
 *   OD / BD / TDS / QID / HS / SOS, then timesPerDay as a fallback.
 * Returns an empty list for "as needed" (SOS / PRN).
 */
export function suggestTimes(
  frequency?: string,
  timesPerDay?: number,
  instructions?: string,
): { times: string[]; units?: number } {
  const text = `${frequency ?? ""} ${instructions ?? ""}`.toLowerCase();

  const pattern =
    /(½|¼|1\/2|1\/4|\d)\s*[-–—]\s*(½|¼|1\/2|1\/4|\d)\s*[-–—]\s*(½|¼|1\/2|1\/4|\d)(?:\s*[-–—]\s*(½|¼|1\/2|1\/4|\d))?/.exec(
      frequency ?? "",
    );
  if (pattern) {
    const parts = pattern
      .slice(1)
      .filter((p) => p !== undefined)
      .map(amount);
    const slots =
      parts.length === 4
        ? [SLOT_TIMES.morning, "13:00", SLOT_TIMES.evening, SLOT_TIMES.bedtime]
        : [SLOT_TIMES.morning, SLOT_TIMES.afternoon, SLOT_TIMES.night];
    const times = slots.filter((_, i) => parts[i] > 0);
    const nonZero = parts.filter((p) => p > 0);
    const units = nonZero.length && nonZero.every((p) => p === nonZero[0]) ? nonZero[0] : undefined;
    return { times, units };
  }

  if (/\b(sos|prn|as needed|when needed|if needed)\b/.test(text)) return { times: [] };
  if (/\b(qid|qds|4 times)\b/.test(text)) return { times: ["08:00", "12:00", "16:00", "21:00"] };
  if (/\b(tds|tid|thrice|3 times)\b/.test(text))
    return { times: [SLOT_TIMES.morning, SLOT_TIMES.afternoon, SLOT_TIMES.night] };
  if (/\b(bd|bid|twice|2 times)\b/.test(text)) return { times: [SLOT_TIMES.morning, SLOT_TIMES.night] };
  if (/\b(hs|bedtime|at night)\b/.test(text) && (timesPerDay ?? 1) <= 1) return { times: [SLOT_TIMES.bedtime] };
  if (/\b(od|once)\b/.test(text)) return { times: [SLOT_TIMES.morning] };
  return { times: DEFAULT_TIMES[timesPerDay ?? 0] ?? [] };
}

/** Keeps written frequency separate from exact clock times. Only explicit HH:MM values become reminders. */
export function scheduleFromPrescription(
  frequency?: string,
  instructions?: string,
): { times: string[]; units?: number } {
  const text = `${frequency ?? ""} ${instructions ?? ""}`.toLowerCase();
  const explicitTimes = [...(frequency ?? "").matchAll(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g)].map(
    (m) => `${m[1].padStart(2, "0")}:${m[2]}`,
  );

  const pattern =
    /(½|¼|1\/2|1\/4|\d)\s*[-–—]\s*(½|¼|1\/2|1\/4|\d)\s*[-–—]\s*(½|¼|1\/2|1\/4|\d)(?:\s*[-–—]\s*(½|¼|1\/2|1\/4|\d))?/.exec(
      frequency ?? "",
    );
  if (pattern) {
    const parts = pattern
      .slice(1)
      .filter((p) => p !== undefined)
      .map(amount);
    const nonZero = parts.filter((p) => p > 0);
    const units = nonZero.length && nonZero.every((p) => p === nonZero[0]) ? nonZero[0] : undefined;
    return { times: explicitTimes, units };
  }

  if (/\b(sos|prn|as needed|when needed|if needed)\b/.test(text)) return { times: [], units: undefined };
  return { times: explicitTimes };
}

/** "1 tablet", "2 tabs", "½ tab", "5 ml" → units per dose (tablets/capsules only). */
export function unitsFromDosage(dosage?: string): number | undefined {
  const m = /(½|¼|\d+(?:\.\d+)?)\s*(tab|cap)/i.exec(dosage ?? "");
  if (!m) return undefined;
  return m[1] in FRACTION ? FRACTION[m[1]] : Number(m[1]);
}

export interface CourseProgress {
  med: Medicine;
  day: number;
  totalDays?: number;
  scheduled: number;
  taken: number;
  finished: boolean;
}

/** How far through its course each medicine from one prescription is, and how many doses were taken. */
export function courseProgress(meds: Medicine[], doses: Record<string, number>, now = new Date()): CourseProgress[] {
  const today = isoDate(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();
  return meds.map((med) => {
    const start = med.startDate ?? isoDate(new Date(med.addedAt));
    const startD = new Date(start + "T00:00:00");
    const day = Math.max(1, Math.floor((new Date(today + "T00:00:00").getTime() - startD.getTime()) / 86_400_000) + 1);
    const totalDays = med.endDate
      ? Math.floor((new Date(med.endDate + "T00:00:00").getTime() - startD.getTime()) / 86_400_000) + 1
      : undefined;
    const finished = Boolean(med.endDate && med.endDate < today) || med.status !== "active";
    let scheduled = 0;
    let taken = 0;
    const last = med.endDate && med.endDate < today ? med.endDate : today;
    for (let d = new Date(startD); isoDate(d) <= last; d.setDate(d.getDate() + 1)) {
      const key = isoDate(d);
      for (const t of med.times) {
        const [h, m] = t.split(":").map(Number);
        if (key === today && h * 60 + m > nowMin) continue; // not due yet
        scheduled++;
        if (doses[`${key}|${med.id}|${t}`]) taken++;
      }
    }
    return { med, day: totalDays ? Math.min(day, totalDays) : day, totalDays, scheduled, taken, finished };
  });
}
