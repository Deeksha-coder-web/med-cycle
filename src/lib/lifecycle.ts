"use client";

import { ensureIdentity, readStore, write } from "./store";
import type { DisposalLog, LifecycleEvent, LifecycleEventType, Medicine, Pickup, ReturnPass } from "./types";
import { isoDate } from "./utils";

export const STAGES = [
  { id: "added", label: "Added", hint: "In your cabinet" },
  { id: "done", label: "Done with", hint: "Finished, not needed or expired" },
  { id: "returned", label: "Returned", hint: "Dropped at a box or picked up" },
  { id: "collected", label: "Collected", hint: "Taken from the box by staff" },
  { id: "treated", label: "Treated", hint: "Handed to an authorised biomedical waste handler for safe destruction" },
] as const;

export type StageId = (typeof STAGES)[number]["id"];

export function withEvent(med: Medicine, event: Omit<LifecycleEvent, "at"> & { at?: number }): Medicine {
  const events = med.events ?? [{ type: "added" as const, at: med.addedAt }];
  if (events.some((e) => e.type === event.type && e.detail === event.detail)) return med;
  return { ...med, events: [...events, { at: Date.now(), ...event }] };
}

export function eventsOf(med: Medicine): LifecycleEvent[] {
  const events = [...(med.events ?? [{ type: "added" as const, at: med.addedAt }])];
  if (med.expiry && med.expiry < isoDate() && !events.some((e) => e.type === "expired")) {
    events.push({ type: "expired", at: new Date(med.expiry + "T23:59:59").getTime() });
  }
  return events.sort((a, b) => a.at - b.at);
}

export function stageOf(med: Medicine): number {
  const types = new Set(eventsOf(med).map((e) => e.type));
  if (types.has("treated")) return 4;
  if (types.has("collected")) return 3;
  if (types.has("returned") || med.status === "disposed") return 2;
  if (types.has("not-needed") || types.has("expired") || med.status === "not-needed") return 1;
  return 0;
}

export const EVENT_LABEL: Record<LifecycleEventType, string> = {
  added: "Added to cabinet",
  "not-needed": "Marked as not needed",
  expired: "Expired",
  "pass-created": "Drop-off pass created",
  "pickup-requested": "Pickup requested",
  returned: "Returned",
  collected: "Collected by staff",
  treated: "Sent for treatment",
};

/**
 * Pulls this student's passes and pickups from the server and moves their medicines
 * along the cycle. Returns passes/pickups that became verified since the last sync.
 */
export async function syncReturns(): Promise<{ newlyVerified: (ReturnPass | Pickup)[] }> {
  const { userId } = ensureIdentity();
  const res = await fetch(`/api/passes?userId=${encodeURIComponent(userId)}`, { cache: "no-store" });
  if (!res.ok) return { newlyVerified: [] };
  const { passes, pickups } = (await res.json()) as { passes: ReturnPass[]; pickups: Pickup[] };

  let medicines = readStore("medicines");
  let disposals = readStore("disposals");
  const newlyVerified: (ReturnPass | Pickup)[] = [];
  let changed = false;

  const apply = (
    ref: ReturnPass | Pickup,
    returnedAt: number | undefined,
    where: string,
    collectedAt?: number,
    treatedAt?: number,
  ) => {
    if (!returnedAt) return;
    for (const item of ref.items) {
      const logId = `${ref.id}:${item.medId ?? item.name}`;
      if (!disposals.some((d) => d.id === logId)) {
        const log: DisposalLog = {
          id: logId,
          medicineName: item.name,
          form: item.form,
          quantity: item.quantity,
          apiMg: item.apiMg,
          pointId: "boxId" in ref ? (ref.boxId ?? "") : "pickup",
          pointName: where,
          date: isoDate(new Date(returnedAt)),
        };
        disposals = [log, ...disposals];
        changed = true;
        if (!newlyVerified.includes(ref)) newlyVerified.push(ref);
      }
      if (!item.medId) continue;
      medicines = medicines.map((m) => {
        if (m.id !== item.medId) return m;
        let next: Medicine = { ...m, status: "disposed" };
        next = withEvent(next, { type: "returned", at: returnedAt, detail: where, verified: true });
        if (collectedAt) next = withEvent(next, { type: "collected", at: collectedAt, verified: true });
        if (treatedAt) next = withEvent(next, { type: "treated", at: treatedAt, verified: true });
        if (JSON.stringify(next) !== JSON.stringify(m)) changed = true;
        return next;
      });
    }
  };

  for (const p of passes) apply(p, p.verifiedAt, p.boxName ?? "MedCycle box", p.collectedAt, p.treatedAt);
  for (const p of pickups) apply(p, p.collectedAt, `Pickup · ${p.hostel} ${p.room}`, p.collectedAt, p.treatedAt);

  if (changed) {
    write("medicines", medicines);
    write("disposals", disposals);
  }
  return { newlyVerified };
}
