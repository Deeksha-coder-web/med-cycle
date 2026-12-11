"use client";

import { useCallback, useEffect, useState } from "react";
import { Beaker, ClipboardCheck, Lock, PackageCheck, RefreshCw, Truck } from "lucide-react";
import { Badge, Button, Card, Input, Notice, PageHeader } from "@/components/ui";
import type { BoxState, Pickup, ReturnPass, TreatmentBatch } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";

interface Overview {
  pinRequired: boolean;
  awaitingCollection: ReturnPass[];
  awaitingTreatment: { passes: ReturnPass[]; pickups: Pickup[] };
  batches: TreatmentBatch[];
}

const PIN_KEY = "medcycle:staff-pin";

function getPin() {
  try {
    return sessionStorage.getItem(PIN_KEY) ?? "";
  } catch {
    return "";
  }
}

async function staffFetch(url: string, init?: RequestInit) {
  return fetch(url, {
    ...init,
    cache: "no-store",
    headers: { "Content-Type": "application/json", "x-staff-pin": getPin(), ...(init?.headers ?? {}) },
  });
}

export default function StaffPage() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [pickups, setPickups] = useState<Pickup[]>([]);
  const [boxes, setBoxes] = useState<BoxState[]>([]);
  const [locked, setLocked] = useState(false);
  const [pin, setPin] = useState("");
  const [msg, setMsg] = useState<{ tone: "teal" | "red"; text: string } | null>(null);

  const load = useCallback(async () => {
    const [o, p, b] = await Promise.all([
      staffFetch("/api/staff"),
      staffFetch("/api/pickups"),
      fetch("/api/box", { cache: "no-store" }),
    ]);
    if (o.status === 401) {
      setLocked(true);
      return;
    }
    setLocked(false);
    setOverview(await o.json());
    setPickups((await p.json()).pickups ?? []);
    setBoxes((await b.json()).boxes ?? []);
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 0);
    const id = setInterval(load, 10_000);
    return () => {
      clearTimeout(t);
      clearInterval(id);
    };
  }, [load]);

  async function act(url: string, method: string, body: object, ok: string) {
    setMsg(null);
    const res = await staffFetch(url, { method, body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({}));
    setMsg(res.ok ? { tone: "teal", text: ok } : { tone: "red", text: json.error ?? "Failed." });
    load();
    return res.ok ? json : null;
  }

  if (locked) {
    return (
      <div className="mx-auto max-w-sm pt-10">
        <Card>
          <h1 className="flex items-center gap-2 text-lg font-bold">
            <Lock size={18} /> Staff console
          </h1>
          <form
            className="mt-3 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              try {
                sessionStorage.setItem(PIN_KEY, pin);
              } catch {}
              load();
            }}
          >
            <Input
              type="password"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Staff PIN"
              aria-label="Staff PIN"
            />
            <Button type="submit" className="w-full">
              Unlock
            </Button>
          </form>
        </Card>
      </div>
    );
  }

  const open = pickups.filter((p) => p.status === "requested" || p.status === "scheduled");
  const fullBoxes = boxes.filter((b) => b.fillPct >= 80);
  const waiting = overview ? overview.awaitingTreatment.passes.length + overview.awaitingTreatment.pickups.length : 0;

  return (
    <div>
      <PageHeader
        art="clipboard"
        title="Staff console"
        subtitle="Collection runs, pickups, and treatment batches."
        action={
          <Button variant="ghost" size="sm" onClick={load}>
            <RefreshCw size={14} /> Refresh
          </Button>
        }
      />
      {overview && !overview.pinRequired && (
        <div className="mb-4">
          <Notice tone="amber">
            This console is not locked. Set STAFF_PIN in .env.local so only staff can open it.
          </Notice>
        </div>
      )}
      {msg && (
        <div className="mb-4">
          <Notice tone={msg.tone}>{msg.text}</Notice>
        </div>
      )}

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile icon={<Truck size={18} />} label="Open pickups" value={open.length} alert={open.length > 0} />
        <Tile
          icon={<PackageCheck size={18} />}
          label="Boxes to empty"
          value={fullBoxes.length}
          alert={fullBoxes.length > 0}
        />
        <Tile
          icon={<ClipboardCheck size={18} />}
          label="Verified, in boxes"
          value={overview?.awaitingCollection.length ?? "–"}
        />
        <Tile icon={<Beaker size={18} />} label="Awaiting treatment" value={waiting} alert={waiting > 0} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="mb-3 text-lg font-semibold">Pickup requests</h2>
          {open.length === 0 && <p className="text-sm text-slate-500">No open pickups.</p>}
          <ul className="space-y-3">
            {open
              .sort((a, b) => (a.date + a.slot).localeCompare(b.date + b.slot) || a.hostel.localeCompare(b.hostel))
              .map((p) => (
                <PickupRow key={p.id} p={p} act={act} />
              ))}
          </ul>
        </Card>

        <Card>
          <h2 className="mb-3 text-lg font-semibold">Collection run: boxes</h2>
          <ul className="space-y-2">
            {[...boxes]
              .sort((a, b) => b.fillPct - a.fillPct)
              .map((b) => (
                <li
                  key={b.boxId}
                  className="flex items-center justify-between gap-3 rounded-sm p-3 ring-1 ring-slate-200"
                >
                  <span className="min-w-0">
                    <span className="block font-medium">{b.name}</span>
                    <span className="text-xs text-slate-500">
                      {b.fillPct}% full · {b.itemCount} items · {(b.weightG / 1000).toFixed(2)} kg
                    </span>
                  </span>
                  <Button
                    size="sm"
                    variant={b.fillPct >= 80 ? "primary" : "secondary"}
                    onClick={() =>
                      act(
                        "/api/box",
                        "POST",
                        { boxId: b.boxId, event: "emptied" },
                        `${b.name} emptied. Its verified returns are now marked collected.`,
                      )
                    }
                  >
                    Mark emptied
                  </Button>
                </li>
              ))}
          </ul>
        </Card>

        <Card>
          <h2 className="mb-1 text-lg font-semibold">Send to treatment</h2>
          <p className="mb-3 text-sm text-slate-600">
            Hand the collected waste to the authorised biomedical waste facility (and the leachate to the carbon
            filter), then record the batch. Students see their medicines move to &quot;Treated&quot;.
          </p>
          {overview && waiting > 0 ? (
            <TreatForm
              count={waiting}
              onSubmit={(note, weightG) =>
                act(
                  "/api/staff",
                  "POST",
                  { action: "treat", note, weightG },
                  "Batch recorded. The loop is closed for these returns.",
                )
              }
            />
          ) : (
            <p className="text-sm text-slate-500">Nothing collected is waiting.</p>
          )}
          {overview && overview.batches.length > 0 && (
            <ul className="mt-4 divide-y divide-slate-100 text-sm">
              {overview.batches.map((b) => (
                <li key={b.id} className="flex justify-between gap-2 py-2">
                  <span>
                    <span className="font-mono text-xs">{b.id}</span>
                    {b.note && <span className="block text-xs text-slate-500">{b.note}</span>}
                  </span>
                  <span className="text-right text-xs text-slate-500">
                    {b.passIds.length + b.pickupIds.length} returns
                    {b.weightG ? ` · ${(b.weightG / 1000).toFixed(2)} kg` : ""}
                    <br />
                    {new Date(b.at).toLocaleDateString("en-IN")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function Tile({
  icon,
  label,
  value,
  alert,
}: {
  icon: React.ReactNode;
  label: string;
  value: number | string;
  alert?: boolean;
}) {
  return (
    <div className={cn("rounded-sm bg-white p-4 ring-1", alert ? "ring-amber-300" : "ring-slate-200")}>
      <p className="flex items-center gap-2 text-xs text-slate-500">
        {icon} {label}
      </p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
    </div>
  );
}

function PickupRow({
  p,
  act,
}: {
  p: Pickup;
  act: (url: string, method: string, body: object, ok: string) => Promise<unknown>;
}) {
  const [note, setNote] = useState(p.scheduledNote ?? "");
  const [weight, setWeight] = useState("");
  return (
    <li className="rounded-sm p-3 ring-1 ring-slate-200">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-medium">
            {p.hostel} · Room {p.room}
          </p>
          <p className="text-xs text-slate-500">
            {formatDate(p.date)} · {p.slot} · {p.nickname}
            {p.phone && ` · ${p.phone}`}
          </p>
        </div>
        <Badge tone={p.status === "scheduled" ? "teal" : "amber"}>{p.status}</Badge>
      </div>
      <p className="mt-1 text-sm text-slate-600">
        {p.items.map((i) => `${i.name}${i.quantity ? ` ×${i.quantity}` : ""}`).join(", ")}
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Note, e.g. collector name"
          className="w-auto flex-1 py-1.5"
        />
        <Button
          size="sm"
          variant="secondary"
          onClick={() => act("/api/pickups", "PATCH", { id: p.id, status: "scheduled", note }, "Pickup scheduled.")}
        >
          Schedule
        </Button>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <Input
          type="number"
          value={weight}
          onChange={(e) => setWeight(e.target.value)}
          placeholder="Weight (g)"
          className="w-28 py-1.5"
        />
        <Button
          size="sm"
          onClick={() =>
            act(
              "/api/pickups",
              "PATCH",
              { id: p.id, status: "collected", weightG: weight ? Number(weight) : undefined },
              "Collected. The student's points have been credited.",
            )
          }
        >
          Mark collected
        </Button>
      </div>
    </li>
  );
}

function TreatForm({ count, onSubmit }: { count: number; onSubmit: (note: string, weightG?: number) => void }) {
  const [note, setNote] = useState("");
  const [weight, setWeight] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(note, weight ? Number(weight) : undefined);
      }}
      className="space-y-2"
    >
      <Input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Facility / manifest no., carbon filter batch…"
      />
      <div className="flex gap-2">
        <Input
          type="number"
          value={weight}
          onChange={(e) => setWeight(e.target.value)}
          placeholder="Total weight (g)"
        />
        <Button type="submit">Record batch ({count})</Button>
      </div>
    </form>
  );
}
