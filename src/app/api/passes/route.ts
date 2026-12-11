import { readDb, shortCode, updateDb } from "@/lib/db";
import type { ReturnItem, ReturnPass } from "@/lib/types";

/** Create a drop-off pass: the student shows its QR at a MedCycle box. */
export async function POST(req: Request) {
  const body = (await req.json()) as { userId?: string; nickname?: string; hostel?: string; items?: ReturnItem[] };
  if (!body.userId || !Array.isArray(body.items) || body.items.length === 0) {
    return Response.json({ error: "Choose at least one medicine to return." }, { status: 400 });
  }
  const pass = await updateDb((db) => {
    let code = shortCode("MC");
    while (db.passes.some((p) => p.code === code)) code = shortCode("MC");
    const p: ReturnPass = {
      id: crypto.randomUUID(),
      code,
      userId: body.userId!,
      nickname: (body.nickname || "Student").slice(0, 30),
      hostel: (body.hostel || "Unassigned").slice(0, 60),
      items: body.items!.slice(0, 30).map((i) => ({
        medId: i.medId,
        name: String(i.name).slice(0, 80),
        form: i.form,
        quantity: i.quantity,
        apiMg: i.apiMg,
      })),
      status: "pending",
      createdAt: Date.now(),
    };
    db.passes.push(p);
    return p;
  });
  return Response.json({ pass });
}

/** ?id=<passId> for one pass, or ?userId=<id> for a student's passes and pickups. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const id = url.searchParams.get("id");
  const userId = url.searchParams.get("userId");
  const db = await readDb();
  if (id) {
    const pass = db.passes.find((p) => p.id === id);
    return pass ? Response.json({ pass }) : Response.json({ error: "Not found" }, { status: 404 });
  }
  if (userId) {
    return Response.json({
      passes: db.passes.filter((p) => p.userId === userId),
      pickups: db.pickups.filter((p) => p.userId === userId),
    });
  }
  return Response.json({ error: "id or userId required" }, { status: 400 });
}
