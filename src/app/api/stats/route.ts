import { readDb } from "@/lib/db";

/** Campus-wide impact numbers from verified returns. */
export async function GET() {
  const db = await readDb();
  const passes = db.passes.filter((p) => ["verified", "collected", "treated"].includes(p.status));
  const pickups = db.pickups.filter((p) => ["collected", "treated"].includes(p.status));
  const items = [...passes, ...pickups].flatMap((r) => r.items);
  const treated =
    passes.filter((p) => p.status === "treated").reduce((s, p) => s + p.items.length, 0) +
    pickups.filter((p) => p.status === "treated").reduce((s, p) => s + p.items.length, 0);
  return Response.json({
    verifiedReturns: passes.length + pickups.length,
    items: items.length,
    apiMg: items.reduce((s, i) => s + (i.apiMg ?? 0), 0),
    treatedItems: treated,
    batches: db.batches.length,
    participants: new Set([...passes, ...pickups].map((r) => r.userId)).size,
  });
}
