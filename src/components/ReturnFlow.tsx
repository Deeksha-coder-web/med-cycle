"use client";

import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { CheckCircle2, Loader2, QrCode, Truck, X } from "lucide-react";
import { Badge, Button, Card, Field, Input, Notice, Select } from "./ui";
import { estimateApiMg, formatMg } from "@/lib/drugs";
import { syncReturns, withEvent } from "@/lib/lifecycle";
import { readStore, useHydrated, useStore, who } from "@/lib/store";
import type { BoxState, Medicine, Pickup, ReturnItem, ReturnPass } from "@/lib/types";
import { cn, expiryState, formatDate, isoDate } from "@/lib/utils";

type Selection = Record<string, { on: boolean; qty?: number }>;

function useSelection(preselect: string[]) {
  const [medicines] = useStore("medicines");
  const candidates = medicines.filter(
    (m) =>
      m.status === "not-needed" ||
      (m.status === "active" && expiryState(m.expiry) === "expired") ||
      preselect.includes(m.id),
  );
  const [sel, setSel] = useState<Selection>(() =>
    Object.fromEntries(preselect.map((id) => [id, { on: true, qty: medicines.find((m) => m.id === id)?.quantity }])),
  );
  const items: ReturnItem[] = candidates
    .filter((m) => sel[m.id]?.on)
    .map((m) => {
      const qty = sel[m.id]?.qty ?? m.quantity;
      return { medId: m.id, name: m.name, form: m.form, quantity: qty, apiMg: estimateApiMg(m, qty) };
    });
  return { candidates, sel, setSel, items };
}

function ItemPicker({
  candidates,
  sel,
  setSel,
}: {
  candidates: Medicine[];
  sel: Selection;
  setSel: (s: Selection) => void;
}) {
  if (!candidates.length) {
    return (
      <Notice>
        Nothing to return right now. Mark medicines as &quot;Don&apos;t need it&quot;, or expired ones will show up
        here.
      </Notice>
    );
  }
  return (
    <ul className="divide-y divide-slate-100 rounded-sm ring-1 ring-slate-200">
      {candidates.map((m) => {
        const s = sel[m.id] ?? { on: false };
        return (
          <li key={m.id} className="flex items-center gap-3 px-3 py-2">
            <input
              type="checkbox"
              className="h-4 w-4 accent-teal-700"
              checked={s.on}
              onChange={(e) => setSel({ ...sel, [m.id]: { ...s, on: e.target.checked, qty: s.qty ?? m.quantity } })}
              aria-label={`Return ${m.name}`}
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{m.name}</span>
              <span className="text-xs capitalize text-slate-500">
                {m.form}
                {expiryState(m.expiry) === "expired" && " · expired"}
              </span>
            </span>
            {(m.form === "tablet" || m.form === "capsule") && (
              <label className="flex items-center gap-1 text-xs text-slate-500">
                Qty
                <input
                  type="number"
                  min={0}
                  value={s.qty ?? m.quantity ?? ""}
                  onChange={(e) =>
                    setSel({
                      ...sel,
                      [m.id]: { ...s, qty: e.target.value === "" ? undefined : Number(e.target.value) },
                    })
                  }
                  className="w-14 rounded border border-slate-300 px-1.5 py-0.5 text-sm"
                />
              </label>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function markPending(items: ReturnItem[], type: "pass-created" | "pickup-requested", detail: string) {
  const ids = new Set(items.map((i) => i.medId));
  const medicines = readStore("medicines");
  return medicines.map((m) =>
    ids.has(m.id) ? withEvent({ ...m, status: m.status === "active" ? "not-needed" : m.status }, { type, detail }) : m,
  );
}

export function DropOffPass({
  preselect,
  boxes,
  onVerified,
}: {
  preselect: string[];
  boxes: BoxState[];
  onVerified: () => void;
}) {
  const [, setMedicines] = useStore("medicines");
  const { candidates, sel, setSel, items } = useSelection(preselect);
  const [pass, setPass] = useState<ReturnPass | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const apiMg = items.reduce((s, i) => s + (i.apiMg ?? 0), 0);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/passes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...who(), items }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setPass(json.pass);
      setQr(await QRCode.toDataURL(`MEDCYCLE:PASS:${json.pass.code}`, { width: 280, margin: 1 }));
      setMedicines(markPending(items, "pass-created", json.pass.code));
    } catch (e) {
      setError((e as Error).message || "Couldn't create a pass.");
    } finally {
      setBusy(false);
    }
  }

  // Watch for the box scan.
  useEffect(() => {
    if (!pass || pass.status !== "pending") return;
    const id = setInterval(async () => {
      const res = await fetch(`/api/passes?id=${pass.id}`, { cache: "no-store" });
      if (!res.ok) return;
      const { pass: p } = (await res.json()) as { pass: ReturnPass };
      if (p.status !== "pending") {
        setPass(p);
        await syncReturns();
        onVerified();
      }
    }, 2500);
    return () => clearInterval(id);
  }, [pass, onVerified]);

  if (pass && pass.status !== "pending") {
    return (
      <div className="py-4 text-center">
        <CheckCircle2 className="mx-auto mb-2 text-teal-600" size={44} />
        {pass.status === "expired" ? (
          <p className="font-medium">This pass expired. Make a new one.</p>
        ) : (
          <>
            <p className="text-lg font-bold">Return verified at {pass.boxName}</p>
            <p className="mt-1 text-sm text-slate-600">
              {pass.items.length} item(s) are on their way to safe treatment.
            </p>
          </>
        )}
        <Button
          className="mt-4"
          variant="secondary"
          onClick={() => {
            setPass(null);
            setQr(null);
            setSel({});
          }}
        >
          Return something else
        </Button>
      </div>
    );
  }

  if (pass) {
    return (
      <div className="text-center">
        <p className="text-sm text-slate-600">
          Show this at any MedCycle box. The box scans it, unlocks and logs your return.
        </p>
        {qr && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={qr}
            alt={`Drop-off pass ${pass.code}`}
            className="mx-auto my-3 h-56 w-56 rounded-sm ring-1 ring-slate-200"
          />
        )}
        <p className="font-mono text-xl font-bold tracking-widest">{pass.code}</p>
        <p className="mt-1 text-xs text-slate-500">
          {pass.items.length} item(s) · valid for 48 hours · no keypad? Type this code in instead.
        </p>
        <p className="mt-3 flex items-center justify-center gap-2 text-sm text-slate-600">
          <Loader2 size={14} className="animate-spin" /> Waiting for the box to scan…
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <ItemPicker candidates={candidates} sel={sel} setSel={setSel} />
      {apiMg > 0 && (
        <p className="text-sm text-emerald-700">
          This keeps about <strong>{formatMg(apiMg)}</strong> of active medicine out of water and soil.
        </p>
      )}
      {!boxes.some((b) => b.online) && (
        <Notice tone="amber">
          No MedCycle box is online right now. You can still create a pass; it stays valid for 48 hours.
        </Notice>
      )}
      {error && <Notice tone="red">{error}</Notice>}
      <Button onClick={create} disabled={!items.length || busy} className="w-full">
        {busy ? <Loader2 size={16} className="animate-spin" /> : <QrCode size={16} />} Create drop-off pass
      </Button>
    </div>
  );
}

const SLOTS = ["9 AM – 12 PM", "12 PM – 4 PM", "4 PM – 8 PM"];

export function PickupRequest({ preselect }: { preselect: string[] }) {
  const hydrated = useHydrated();
  const [profile, setProfile] = useStore("profile");
  const [, setMedicines] = useStore("medicines");
  const { candidates, sel, setSel, items } = useSelection(preselect);
  const [form, setForm] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return { hostel: profile.hostel, room: profile.room, phone: "", date: isoDate(d), slot: SLOTS[2] };
  });
  const [mine, setMine] = useState<Pickup[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "teal" | "red"; text: string } | null>(null);

  const load = useMemo(
    () => async () => {
      const res = await fetch(`/api/passes?userId=${encodeURIComponent(who().userId)}`, { cache: "no-store" });
      if (res.ok) setMine(((await res.json()).pickups as Pickup[]).sort((a, b) => b.createdAt - a.createdAt));
    },
    [],
  );
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/pickups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...who(), ...form, hostel: form.hostel, items }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      if (!profile.hostel || !profile.room) setProfile({ ...profile, hostel: form.hostel, room: form.room });
      setMedicines(markPending(items, "pickup-requested", `${form.date} ${form.slot}`));
      setMsg({
        tone: "teal",
        text: "Pickup requested. Keep the medicines in a bag by your door at that time. You will be notified once they have been collected.",
      });
      setSel({});
      load();
    } catch (err) {
      setMsg({ tone: "red", text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function cancel(id: string) {
    await fetch("/api/pickups", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: "cancelled", userId: who().userId }),
    });
    load();
  }

  const up = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="space-y-3">
        <ItemPicker candidates={candidates} sel={sel} setSel={setSel} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Hostel / block">
            <Input
              required
              value={form.hostel}
              onChange={(e) => up({ hostel: e.target.value })}
              placeholder="e.g. Girls' Hostel 1"
            />
          </Field>
          <Field label="Room">
            <Input required value={form.room} onChange={(e) => up({ room: e.target.value })} placeholder="e.g. 214" />
          </Field>
          <Field label="Date">
            <Input
              type="date"
              required
              min={isoDate()}
              value={form.date}
              onChange={(e) => up({ date: e.target.value })}
            />
          </Field>
          <Field label="Time slot">
            <Select value={form.slot} onChange={(e) => up({ slot: e.target.value })}>
              {SLOTS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Phone (optional)" hint="Only if you want the collector to call when they arrive.">
          <Input type="tel" value={form.phone} onChange={(e) => up({ phone: e.target.value })} />
        </Field>
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        <Button type="submit" disabled={!items.length || busy} className="w-full">
          <Truck size={16} /> Request pickup
        </Button>
      </form>

      {hydrated && mine.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-bold">Your pickups</h3>
          <ul className="space-y-2">
            {mine.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between gap-2 rounded-sm p-3 text-sm ring-1 ring-slate-200"
              >
                <span>
                  {formatDate(p.date)} · {p.slot}
                  <span className="block text-xs text-slate-500">
                    {p.items.map((i) => i.name).join(", ")}
                    {p.scheduledNote && ` · ${p.scheduledNote}`}
                  </span>
                </span>
                <span className="flex items-center gap-2">
                  <Badge
                    tone={
                      p.status === "collected" || p.status === "treated"
                        ? "green"
                        : p.status === "cancelled"
                          ? "slate"
                          : "amber"
                    }
                  >
                    {p.status}
                  </Badge>
                  {(p.status === "requested" || p.status === "scheduled") && (
                    <button
                      onClick={() => cancel(p.id)}
                      className="text-slate-500 hover:text-red-600"
                      aria-label="Cancel pickup"
                    >
                      <X size={14} />
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function ReturnPanel({
  preselect,
  boxes,
  onVerified,
}: {
  preselect: string[];
  boxes: BoxState[];
  onVerified: () => void;
}) {
  const [mode, setMode] = useState<"pass" | "pickup">("pass");
  return (
    <Card>
      <div className="mb-4 grid grid-cols-2 gap-2">
        {(
          [
            ["pass", QrCode, "Drop at a box", "Get a QR pass"],
            ["pickup", Truck, "Pickup from my room", "Hostel collection"],
          ] as const
        ).map(([id, Icon, title, sub]) => (
          <button
            key={id}
            onClick={() => setMode(id)}
            className={cn(
              "flex items-center gap-3 rounded-sm p-3 text-left ring-1",
              mode === id ? "bg-teal-50 ring-2 ring-teal-600" : "ring-slate-200 hover:bg-slate-50",
            )}
          >
            <Icon size={22} className="shrink-0 text-teal-700" />
            <span>
              <span className="block text-sm font-bold">{title}</span>
              <span className="block text-xs text-slate-500">{sub}</span>
            </span>
          </button>
        ))}
      </div>
      {mode === "pass" ? (
        <DropOffPass preselect={preselect} boxes={boxes} onVerified={onVerified} />
      ) : (
        <PickupRequest preselect={preselect} />
      )}
    </Card>
  );
}
