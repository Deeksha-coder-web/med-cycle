import type { Medicine } from "./types";
import { isoDate } from "./utils";

export interface DoseSlot {
  key: string;
  med: Medicine;
  time: string;
  taken: boolean;
  overdue: boolean;
}

export function dosesFor(medicines: Medicine[], doses: Record<string, number>, date = new Date()): DoseSlot[] {
  const day = isoDate(date);
  const now = date.getHours() * 60 + date.getMinutes();
  const out: DoseSlot[] = [];
  for (const med of medicines) {
    if (med.status !== "active") continue;
    if (med.startDate && med.startDate > day) continue;
    if (med.endDate && med.endDate < day) continue;
    for (const time of med.times) {
      const key = `${day}|${med.id}|${time}`;
      const [h, m] = time.split(":").map(Number);
      const taken = Boolean(doses[key]);
      out.push({ key, med, time, taken, overdue: !taken && h * 60 + m + 60 < now });
    }
  }
  return out.sort((a, b) => a.time.localeCompare(b.time));
}

/** Share of scheduled doses taken over the last `days` days (including today so far). */
export function adherence(medicines: Medicine[], doses: Record<string, number>, days = 7) {
  let due = 0;
  let taken = 0;
  const now = new Date();
  for (let i = 0; i < days; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    if (i > 0) d.setHours(23, 59);
    for (const slot of dosesFor(medicines, doses, d)) {
      const [h, m] = slot.time.split(":").map(Number);
      if (i === 0 && h * 60 + m > now.getHours() * 60 + now.getMinutes()) continue;
      due++;
      if (slot.taken) taken++;
    }
  }
  return due ? Math.round((taken / due) * 100) : null;
}
