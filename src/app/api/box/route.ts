import { readDb, updateDb } from "@/lib/db";
import type { BoxState } from "@/lib/types";

/**
 * Smart Collection Box telemetry.
 *
 * The ESP32 in each box POSTs JSON here, e.g.:
 *   { "boxId": "BOX-001", "fillPct": 64, "weightG": 812, "itemCount": 37,
 *     "locked": true, "event": "deposit", "detail": "8901234567890" }
 *
 * When the box's scanner reads a student's drop-off pass QR ("MEDCYCLE:PASS:MC-XXXXXX"),
 * it sends { "boxId": "BOX-001", "event": "pass-scan", "detail": "<scanned text>" }.
 * The response says whether the pass is valid (so the box can unlock / show a green light).
 *
 * If BOX_TOKEN is set in .env.local, send it as the header "x-box-token".
 */
const PASS_TTL = 48 * 3_600_000;

export async function GET() {
  const db = await readDb();
  const now = Date.now();
  const boxes = db.boxes.map((b) => ({
    ...b,
    // Offline if it hasn't reported in 10 minutes.
    online: now - b.lastSeen < 600_000,
  }));
  return Response.json({ boxes });
}

export async function POST(req: Request) {
  const token = process.env.BOX_TOKEN;
  if (token && req.headers.get("x-box-token") !== token) {
    return Response.json({ error: "Bad box token." }, { status: 401 });
  }
  const body = (await req.json()) as Partial<BoxState> & {
    event?: string;
    detail?: string;
  };
  if (!body.boxId) return Response.json({ error: "boxId is required." }, { status: 400 });

  const result = await updateDb((db) => {
    const now = Date.now();
    let box = db.boxes.find((b) => b.boxId === body.boxId);
    if (!box) {
      box = {
        boxId: body.boxId!,
        name: body.name ?? body.boxId!,
        lat: body.lat ?? 0,
        lng: body.lng ?? 0,
        fillPct: 0,
        weightG: 0,
        itemCount: 0,
        locked: true,
        online: true,
        lastSeen: now,
        history: [],
      };
      db.boxes.push(box);
    }
    const prevFill = box.fillPct;
    let pass: { ok: boolean; message: string; code?: string } | undefined;

    // Fill level and weight come from the box's own sensors; only the item count is updated here.
    const addDeposit = (items: number, detail: string) => {
      if (body.itemCount === undefined) box!.itemCount += items;
      box!.history.unshift({ at: now, event: "deposit", detail });
    };

    if (body.event === "emptied") {
      box.fillPct = 0;
      box.weightG = 0;
      box.itemCount = 0;
      box.history.unshift({ at: now, event: "emptied", detail: "Collected by staff" });
      // Chain of custody: every verified return in this box is now collected.
      for (const p of db.passes) {
        if (p.boxId === box.boxId && p.status === "verified") {
          p.status = "collected";
          p.collectedAt = now;
        }
      }
    } else if (body.event === "pass-scan") {
      const code = /MC-[A-Z0-9]{6}/.exec((body.detail ?? "").toUpperCase())?.[0];
      const p = code ? db.passes.find((x) => x.code === code) : undefined;
      if (!p) pass = { ok: false, message: "Unknown pass." };
      else if (p.status !== "pending") pass = { ok: false, message: "This pass was already used.", code };
      else if (now - p.createdAt > PASS_TTL) {
        p.status = "expired";
        pass = { ok: false, message: "This pass has expired. Make a new one in the app.", code };
      } else {
        p.status = "verified";
        p.boxId = box.boxId;
        p.boxName = box.name;
        p.verifiedAt = now;
        addDeposit(p.items.length, `pass ${p.code}`);
        pass = { ok: true, message: `Pass accepted. ${p.items.length} item(s) received.`, code };
      }
      box.history.unshift({
        at: now,
        event: pass.ok ? "pass-accepted" : "pass-rejected",
        detail: `${code ?? "?"} · ${pass.message}`,
      });
    }

    for (const k of ["fillPct", "weightG", "itemCount", "locked", "name", "lat", "lng"] as const) {
      if (body[k] !== undefined) (box as unknown as Record<string, unknown>)[k] = body[k];
    }
    if (body.event && !["pass-scan", "emptied"].includes(body.event)) {
      box.history.unshift({ at: now, event: body.event, detail: body.detail });
    }
    box.lastSeen = now;
    if (prevFill < 80 && box.fillPct >= 80) {
      box.history.unshift({ at: now, event: "collection-required", detail: `Fill level ${box.fillPct}%` });
    }
    box.history = box.history.slice(0, 50);
    return { box: { ...box }, pass };
  });

  return Response.json({ ok: true, ...result, collectionRequired: result.box.fillPct >= 80 });
}
