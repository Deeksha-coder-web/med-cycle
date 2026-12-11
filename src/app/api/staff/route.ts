import { readDb, staffAllowed, updateDb } from "@/lib/db";

const deny = () => Response.json({ error: "Staff PIN required." }, { status: 401 });

export async function GET(req: Request) {
  if (!staffAllowed(req)) return deny();
  const db = await readDb();
  const awaitingTreatment = {
    passes: db.passes.filter((p) => p.status === "collected"),
    pickups: db.pickups.filter((p) => p.status === "collected"),
  };
  return Response.json({
    pinRequired: Boolean(process.env.STAFF_PIN),
    awaitingCollection: db.passes.filter((p) => p.status === "verified"),
    awaitingTreatment,
    batches: [...db.batches].sort((a, b) => b.at - a.at).slice(0, 20),
  });
}

export async function POST(req: Request) {
  if (!staffAllowed(req)) return deny();
  const b = (await req.json()) as { action: "treat"; note?: string; weightG?: number };

  if (b.action === "treat") {
    const batch = await updateDb((db) => {
      const now = Date.now();
      const passes = db.passes.filter((p) => p.status === "collected");
      const pickups = db.pickups.filter((p) => p.status === "collected");
      if (!passes.length && !pickups.length) return null;
      passes.forEach((p) => {
        p.status = "treated";
        p.treatedAt = now;
      });
      pickups.forEach((p) => {
        p.status = "treated";
        p.treatedAt = now;
      });
      const batch = {
        id: "BATCH-" + new Date(now).toISOString().slice(0, 10) + "-" + (db.batches.length + 1),
        at: now,
        passIds: passes.map((p) => p.id),
        pickupIds: pickups.map((p) => p.id),
        weightG: b.weightG ?? pickups.reduce((s, p) => s + (p.weightG ?? 0), 0),
        note: b.note,
      };
      db.batches.push(batch);
      return batch;
    });
    if (!batch) return Response.json({ error: "Nothing collected is waiting for treatment." }, { status: 400 });
    return Response.json({ batch });
  }

  return Response.json({ error: "Unknown action." }, { status: 400 });
}
