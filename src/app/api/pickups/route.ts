import { readDb, staffAllowed, updateDb } from "@/lib/db";
import type { Pickup, PickupStatus, ReturnItem } from "@/lib/types";

/** Student requests a hostel/room pickup. */
export async function POST(req: Request) {
  const b = (await req.json()) as Partial<Pickup> & { items?: ReturnItem[] };
  if (!b.userId || !b.hostel || !b.room || !b.date || !b.slot || !b.items?.length) {
    return Response.json(
      { error: "Fill in hostel, room, date, time slot and at least one medicine." },
      { status: 400 },
    );
  }
  const pickup = await updateDb((db) => {
    const p: Pickup = {
      id: crypto.randomUUID(),
      userId: b.userId!,
      nickname: (b.nickname || "Student").slice(0, 30),
      hostel: b.hostel!.slice(0, 60),
      room: b.room!.slice(0, 20),
      phone: b.phone?.slice(0, 20),
      date: b.date!,
      slot: b.slot!,
      items: b.items!.slice(0, 30),
      status: "requested",
      createdAt: Date.now(),
    };
    db.pickups.push(p);
    return p;
  });
  return Response.json({ pickup });
}

/** Staff: all pickups. */
export async function GET(req: Request) {
  if (!staffAllowed(req)) return Response.json({ error: "Staff PIN required." }, { status: 401 });
  const db = await readDb();
  return Response.json({ pickups: [...db.pickups].sort((a, b) => b.createdAt - a.createdAt) });
}

/**
 * Update a pickup. Students may cancel their own ("cancelled" with their userId);
 * staff may schedule it or mark it collected (which verifies the return).
 */
export async function PATCH(req: Request) {
  const b = (await req.json()) as {
    id: string;
    status: PickupStatus;
    userId?: string;
    note?: string;
    weightG?: number;
  };
  const isStaff = staffAllowed(req);
  const res = await updateDb((db) => {
    const p = db.pickups.find((x) => x.id === b.id);
    if (!p) return { error: "Not found", status: 404 };
    if (b.status === "cancelled") {
      if (!isStaff && p.userId !== b.userId) return { error: "Not allowed", status: 403 };
      if (p.status === "collected" || p.status === "treated") return { error: "Already collected", status: 400 };
      p.status = "cancelled";
      return { pickup: p };
    }
    if (!isStaff) return { error: "Staff PIN required.", status: 401 };
    if (b.status === "scheduled") {
      p.status = "scheduled";
      p.scheduledNote = b.note;
    } else if (b.status === "collected" && p.status !== "collected" && p.status !== "treated") {
      p.status = "collected";
      p.collectedAt = Date.now();
      p.weightG = b.weightG;
    }
    return { pickup: p };
  });
  if ("error" in res) return Response.json({ error: res.error }, { status: res.status });
  return Response.json(res);
}
