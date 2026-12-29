"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import {
  Ban,
  CheckCircle2,
  Cpu,
  Droplets,
  Lock,
  Navigation,
  Package,
  QrCode,
  RefreshCw,
  Scale,
  Unlock,
} from "lucide-react";
import { CATEGORIES, FORMS } from "@/components/MedicineForm";
import { Badge, Button, Card, Field, PageHeader, Select } from "@/components/ui";
import { guidanceFor, LAST_RESORT, DISPOSAL_SOURCES, type CollectionPoint } from "@/lib/disposal";
import { FALLBACK, useLocation } from "@/lib/location";
import { useHydrated, useStore } from "@/lib/store";
import type { BoxState, MedCategory, MedForm } from "@/lib/types";
import { cn, directionsUrl, haversineKm, isoDate, uid } from "@/lib/utils";
import { ReturnPanel } from "@/components/ReturnFlow";
import { estimateApiMg, formatMg } from "@/lib/drugs";
import { withEvent } from "@/lib/lifecycle";

const MapView = dynamic(() => import("@/components/MapView"), {
  ssr: false,
  loading: () => <div className="h-[300px] animate-pulse rounded-sm bg-slate-200" />,
});

type Tab = "guide" | "return" | "points" | "boxes" | "impact";
const TABS: { id: Tab; label: string }[] = [
  { id: "guide", label: "What to do" },
  { id: "return", label: "Return medicines" },
  { id: "points", label: "Collection points" },
  { id: "boxes", label: "Smart boxes" },
  { id: "impact", label: "Impact" },
];

export default function DisposalPage() {
  return (
    <Suspense>
      <Disposal />
    </Suspense>
  );
}

function useBoxes() {
  const [boxes, setBoxes] = useState<BoxState[]>([]);
  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/box", { cache: "no-store" });
      setBoxes((await res.json()).boxes);
    } catch {
      // Keep the last known state.
    }
  }, []);
  useEffect(() => {
    const first = setTimeout(refresh, 0);
    const id = setInterval(refresh, 5000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [refresh]);
  return { boxes, refresh };
}

function Disposal() {
  const params = useSearchParams();
  const initialTab = params.get("tab");
  const [tab, setTab] = useState<Tab>(initialTab === "return" || initialTab === "points" || initialTab === "boxes" || initialTab === "impact" ? initialTab : "guide");
  const [preselect, setPreselect] = useState<string[]>(() => (params.get("med") ? [params.get("med")!] : []));
  const { boxes, refresh } = useBoxes();

  // Collection points are the MedCycle boxes that have reported in with a location.
  // A box that's (nearly) full or offline stops accepting until it's emptied or reconnects.
  const points = useMemo(
    () =>
      boxes
        .filter((b) => b.lat && b.lng)
        .map((b) => ({
          id: b.boxId,
          name: b.name,
          kind: "MedCycle box",
          lat: b.lat,
          lng: b.lng,
          accepting: b.fillPct < 95 && b.online,
          boxId: b.boxId,
          fillPct: b.fillPct,
        })) as (CollectionPoint & { fillPct?: number })[],
    [boxes],
  );

  return (
    <div>
      <PageHeader
        art="recycle"
        title="Dispose & return"
        subtitle="Return medicines safely so they don't end up in water, soil or open burning."
        action={<Link href="/campus-simulation" className="rounded-full bg-[#E6F4EA] px-4 py-2.5 text-sm font-semibold text-teal-900">Open MedBox simulation</Link>}
      />
      <p className="mb-4 text-xs text-slate-600">Guidance sources: {DISPOSAL_SOURCES.map((source, index) => <span key={source.url}>{index > 0 && " · "}<a className="underline" href={source.url} target="_blank" rel="noreferrer">{source.label}</a></span>)}</p>
      <div className="mb-5 flex gap-1 overflow-x-auto rounded-sm bg-slate-100 p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "shrink-0 flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium",
              tab === t.id ? "bg-white text-slate-900" : "text-slate-600 hover:text-slate-900",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === "guide" && (
        <Guide
          initialMed={params.get("med") ?? ""}
          points={points}
          onReturn={(ids) => {
            setPreselect(ids);
            setTab("return");
          }}
        />
      )}
      {tab === "return" && (
        <ReturnPanel key={preselect.join()} preselect={preselect} boxes={boxes} onVerified={refresh} />
      )}
      {tab === "points" && <Points points={points} />}
      {tab === "boxes" && <Boxes boxes={boxes} refresh={refresh} />}
      {tab === "impact" && <Impact boxes={boxes} />}
    </div>
  );
}

function Guide({
  initialMed,
  points,
  onReturn,
}: {
  initialMed: string;
  points: (CollectionPoint & { fillPct?: number })[];
  onReturn: (medIds: string[]) => void;
}) {
  const hydrated = useHydrated();
  const [medicines, setMedicines] = useStore("medicines");
  const [, setDisposals] = useStore("disposals");
  const [medId, setMedId] = useState(initialMed);
  const [custom, setCustom] = useState<{ form: MedForm; category: MedCategory; expired: boolean }>({
    form: "tablet",
    category: "general",
    expired: true,
  });
  const [prescribed, setPrescribed] = useState<boolean | null>(null);
  const [pointId, setPointId] = useState("");
  const [done, setDone] = useState<string | null>(null);

  const candidates = medicines.filter((m) => m.status !== "disposed");
  const med = candidates.find((m) => m.id === medId);
  const subject = med ?? {
    form: custom.form,
    category: custom.category,
    status: "active" as const,
    expiry: custom.expired ? "2000-01-01" : undefined,
  };
  const expired = med ? med.expiry != null && med.expiry < isoDate() : custom.expired;
  const askPrescribed = !expired && (med ? med.status === "active" : true);
  const effectivePrescribed = askPrescribed ? prescribed : false;
  const g = effectivePrescribed === null ? null : guidanceFor(subject, effectivePrescribed);
  const accepting = points.filter((p) => p.accepting);

  function markDropped() {
    const point = points.find((p) => p.id === pointId);
    if (!point) return;
    const name = med?.name ?? `Unlisted ${custom.form}`;
    setDisposals((prev) => [
      {
        id: uid(),
        medicineName: name,
        form: subject.form,
        quantity: med?.quantity,
        apiMg: med ? estimateApiMg(med, med.quantity) : undefined,
        pointId: point.id,
        pointName: point.name,
        date: isoDate(),
      },
      ...prev,
    ]);
    if (med) {
      setMedicines((prev) =>
        prev.map((m) =>
          m.id === med.id
            ? withEvent({ ...m, status: "disposed" }, { type: "returned", detail: point.name, verified: false })
            : m,
        ),
      );
    }
    setDone(`Thank you! ${name} was returned at ${point.name}. It's counted in your impact.`);
    setMedId("");
    setPrescribed(null);
    setPointId("");
  }

  if (done) {
    return (
      <Card className="text-center">
        <CheckCircle2 className="mx-auto mb-2 text-teal-600" size={40} />
        <p className="font-medium">{done}</p>
        <Button className="mt-4" variant="secondary" onClick={() => setDone(null)}>
          Dispose of another medicine
        </Button>
      </Card>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <h2 className="mb-3 text-lg font-semibold">Which medicine?</h2>
        <div className="space-y-3">
          <Field label="From your list">
            <Select
              value={medId}
              onChange={(e) => {
                setMedId(e.target.value);
                setPrescribed(null);
              }}
            >
              <option value="">Something not in my list…</option>
              {hydrated &&
                candidates.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                    {m.expiry && m.expiry < isoDate() ? " (expired)" : m.status === "not-needed" ? " (not needed)" : ""}
                  </option>
                ))}
            </Select>
          </Field>
          {!med && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Form">
                <Select value={custom.form} onChange={(e) => setCustom({ ...custom, form: e.target.value as MedForm })}>
                  {FORMS.map((f) => (
                    <option key={f} value={f}>
                      {f[0].toUpperCase() + f.slice(1)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Type">
                <Select
                  value={custom.category}
                  onChange={(e) => setCustom({ ...custom, category: e.target.value as MedCategory })}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <label className="col-span-2 flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="accent-teal-700"
                  checked={custom.expired}
                  onChange={(e) => {
                    setCustom({ ...custom, expired: e.target.checked });
                    setPrescribed(null);
                  }}
                />
                It has expired
              </label>
            </div>
          )}
          {askPrescribed && (
            <div>
              <p className="mb-2 text-sm font-medium text-slate-700">Has a doctor told you to keep taking it?</p>
              <div className="flex gap-2">
                <Button
                  variant={prescribed === true ? "primary" : "secondary"}
                  size="sm"
                  onClick={() => setPrescribed(true)}
                >
                  Yes
                </Button>
                <Button
                  variant={prescribed === false ? "primary" : "secondary"}
                  size="sm"
                  onClick={() => setPrescribed(false)}
                >
                  No / course finished
                </Button>
              </div>
            </div>
          )}
        </div>
      </Card>

      {g && (
        <Card
          className={cn(
            g.verdict === "dispose" && "ring-red-200",
            g.verdict === "keep" && "ring-emerald-200",
            g.verdict === "consult" && "ring-amber-200",
          )}
        >
          <Badge tone={g.verdict === "dispose" ? "red" : g.verdict === "keep" ? "green" : "amber"}>
            {g.verdict === "dispose" ? "Dispose" : g.verdict === "keep" ? "Keep" : "Check first"}
          </Badge>
          <h2 className="mt-2 text-lg font-bold">{g.headline}</h2>
          <p className="mt-1 text-sm text-slate-600">{g.reason}</p>
          {g.steps.length > 0 && (
            <>
              <h3 className="mt-4 text-sm font-bold">How to do it</h3>
              <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm text-slate-700">
                {g.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            </>
          )}
          {g.never.length > 0 && (
            <>
              <h3 className="mt-4 text-sm font-bold">Never</h3>
              <ul className="mt-1 space-y-1 text-sm text-slate-700">
                {g.never.map((s) => (
                  <li key={s} className="flex gap-2">
                    <Ban size={14} className="mt-0.5 shrink-0 text-red-500" /> {s}
                  </li>
                ))}
              </ul>
            </>
          )}
          {g.verdict !== "keep" && (
            <div className="mt-5 rounded-sm bg-slate-50 p-3">
              <Button className="w-full" onClick={() => onReturn(med ? [med.id] : [])}>
                <QrCode size={16} /> Return it at a collection point
              </Button>
              <details className="mt-3 text-sm text-slate-600">
                <summary className="cursor-pointer font-medium">Already handed it in without a pass?</summary>
                <p className="mt-1 text-xs text-slate-500">You can also log it here without a verified return.</p>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <Select value={pointId} onChange={(e) => setPointId(e.target.value)}>
                    <option value="">Choose collection point…</option>
                    {accepting.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                  <Button variant="secondary" disabled={!pointId} onClick={markDropped}>
                    Log return
                  </Button>
                </div>
              </details>
              <details className="mt-3 text-sm text-slate-600">
                <summary className="cursor-pointer font-medium">No collection point nearby?</summary>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">
                  {LAST_RESORT.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              </details>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

function Points({ points }: { points: (CollectionPoint & { fillPct?: number })[] }) {
  const { coords, status, request } = useLocation();
  const [selected, setSelected] = useState<string | undefined>();
  useEffect(() => {
    request();
  }, [request]);
  const center = coords ?? FALLBACK;
  const sorted = useMemo(
    () =>
      points
        .map((p) => ({ ...p, km: haversineKm({ lat: center[0], lng: center[1] }, p) }))
        .sort((a, b) => Number(b.accepting) - Number(a.accepting) || a.km - b.km),
    [points, center],
  );
  const mapPoints = useMemo(
    () =>
      points.map((p) => ({
        id: p.id,
        lat: p.lat,
        lng: p.lng,
        label: p.name,
        sub: p.accepting ? "Accepting" : "Not accepting right now",
        color: p.accepting ? "#0f766e" : "#94a3b8",
      })),
    [points],
  );

  return (
    <div className="grid gap-5 lg:grid-cols-5">
      <div className="lg:order-2 lg:col-span-3">
        <MapView center={center} points={mapPoints} selectedId={selected} onSelect={setSelected} height={360} />
        {status === "denied" && (
          <p className="mt-1 text-xs text-amber-700">Location is off, so distances are from central Bengaluru.</p>
        )}
      </div>
      <div className="space-y-3 lg:order-1 lg:col-span-2">
        {!sorted.length && (
          <p className="border border-dashed border-slate-400 p-4 text-sm text-slate-600">
            No collection points yet. Each MedCycle box appears here once it connects and reports its location.
          </p>
        )}
        {sorted.map((p) => (
          <Card key={p.id} className={cn("p-4", selected === p.id && "ring-2 ring-teal-500")}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-bold">{p.name}</p>
                <p className="text-xs text-slate-500">
                  {[p.kind, p.hours, `${p.km.toFixed(1)} km`].filter(Boolean).join(" · ")}
                </p>
              </div>
              {p.accepting ? <Badge tone="green">Accepting</Badge> : <Badge tone="slate">Not accepting</Badge>}
            </div>
            {p.accepts && <p className="mt-2 text-xs text-slate-600">Accepts: {p.accepts.join(", ")}</p>}
            {p.fillPct != null && (
              <div className="mt-2">
                <FillBar pct={p.fillPct} />
              </div>
            )}
            <a
              href={directionsUrl(p.lat, p.lng)}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-teal-700 hover:underline"
            >
              <Navigation size={14} /> Directions
            </a>
          </Card>
        ))}
      </div>
    </div>
  );
}

function FillBar({ pct }: { pct: number }) {
  const tone = pct >= 80 ? "bg-red-500" : pct >= 60 ? "bg-amber-500" : "bg-teal-600";
  return (
    <div>
      <div className="flex justify-between text-xs text-slate-500">
        <span>Fill level</span>
        <span className="font-medium text-slate-700">{pct}%</span>
      </div>
      <div
        className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className={cn("h-full rounded-full transition-all", tone)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function Boxes({ boxes, refresh }: { boxes: BoxState[]; refresh: () => void }) {
  async function markEmptied(boxId: string) {
    await fetch("/api/box", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ boxId, event: "emptied" }),
    });
    refresh();
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-600">Live status from the ESP32 collection boxes. Updates every 5 seconds.</p>
        <Button size="sm" variant="ghost" onClick={refresh}>
          <RefreshCw size={14} /> Refresh
        </Button>
      </div>
      {!boxes.length && (
        <p className="border border-dashed border-slate-400 p-4 text-sm text-slate-600">
          No boxes have connected yet. A box appears here after its first report to /api/box (see below).
        </p>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {boxes.map((b) => (
          <Card key={b.boxId}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-bold">{b.name}</p>
                <p className="text-xs text-slate-500">{b.boxId}</p>
              </div>
              <div className="flex gap-1">
                {b.fillPct >= 80 && <Badge tone="red">Collection required</Badge>}
                <Badge tone={b.online ? "green" : "slate"}>{b.online ? "Online" : "Offline"}</Badge>
              </div>
            </div>
            <div className="mt-3">
              <FillBar pct={b.fillPct} />
            </div>
            <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
              <Metric icon={<Package size={14} />} label="Items" value={b.itemCount} />
              <Metric icon={<Scale size={14} />} label="Weight" value={`${(b.weightG / 1000).toFixed(2)} kg`} />
              <Metric
                icon={b.locked ? <Lock size={14} /> : <Unlock size={14} />}
                label="Lock"
                value={b.locked ? "Locked" : "Open"}
              />
            </dl>
            <h3 className="mt-4 text-xs font-bold uppercase tracking-wide text-slate-500">Recent activity</h3>
            <ul className="mt-1 max-h-32 space-y-1 overflow-y-auto text-xs text-slate-600">
              {b.history.slice(0, 8).map((h, i) => (
                <li key={i} className="flex justify-between gap-2">
                  <span className={cn(h.event === "collection-required" && "font-medium text-red-600")}>
                    {h.event.replace("-", " ")}
                    {h.detail && <span className="text-slate-500"> · {h.detail}</span>}
                  </span>
                  <span className="shrink-0 text-slate-500">
                    {new Date(h.at).toLocaleString("en-IN", {
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => markEmptied(b.boxId)}>
                Mark emptied
              </Button>
            </div>
          </Card>
        ))}
      </div>
      <Card>
        <h2 className="flex items-center gap-2 font-bold">
          <Cpu size={18} /> Connect a real box (ESP32)
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Have the box send an HTTP POST to <code className="rounded bg-slate-100 px-1">/api/box</code> whenever its
          sensors change. If you set <code className="rounded bg-slate-100 px-1">BOX_TOKEN</code> in{" "}
          <code className="rounded bg-slate-100 px-1">.env.local</code>, include it as the{" "}
          <code className="rounded bg-slate-100 px-1">x-box-token</code> header.
        </p>
        <pre className="mt-3 overflow-x-auto rounded-sm bg-slate-900 p-3 text-xs text-slate-100">{`POST /api/box
Content-Type: application/json

{
  "boxId": "BOX-001",
  "fillPct": 64,        // from IR / ultrasonic sensor
  "weightG": 812,       // from load cell (HX711)
  "itemCount": 37,
  "locked": true,       // solenoid lock state
  "event": "deposit",   // or "door-open", "tamper"
  "detail": "8901234567890"  // scanned barcode, optional
}

// When the scanner reads a student's drop-off pass QR:
{ "boxId": "BOX-001", "event": "pass-scan", "detail": "MEDCYCLE:PASS:MC-7K3P9Q" }
// → { "pass": { "ok": true, "message": "Pass accepted…" } }  → unlock + green LED`}</pre>
        <p className="mt-2 text-xs text-slate-500">
          The response includes &quot;collectionRequired&quot;: true once the box is at least 80% full.
        </p>
      </Card>
    </div>
  );
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | number }) {
  return (
    <div className="rounded-sm bg-slate-50 p-2">
      <dt className="flex items-center justify-center gap-1 text-xs text-slate-500">
        {icon} {label}
      </dt>
      <dd className="mt-0.5 text-sm font-bold">{value}</dd>
    </div>
  );
}

function Impact({ boxes }: { boxes: BoxState[] }) {
  const hydrated = useHydrated();
  const [disposals] = useStore("disposals");
  const byForm = disposals.reduce<Record<string, number>>((acc, d) => {
    acc[d.form] = (acc[d.form] ?? 0) + 1;
    return acc;
  }, {});
  const boxItems = boxes.reduce((s, b) => s + b.itemCount, 0);
  const boxKg = boxes.reduce((s, b) => s + b.weightG, 0) / 1000;
  const myApiMg = disposals.reduce((s, d) => s + (d.apiMg ?? 0), 0);
  const [campus, setCampus] = useState<{
    verifiedReturns: number;
    items: number;
    apiMg: number;
    treatedItems: number;
    participants: number;
  } | null>(null);
  useEffect(() => {
    fetch("/api/stats", { cache: "no-store" })
      .then((r) => r.json())
      .then(setCampus)
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="mb-2 text-lg font-semibold">Your impact</h2>
        <div className="mb-3 flex items-center gap-4 rounded-sm bg-gradient-to-r from-sky-600 to-teal-600 p-5 text-white">
          <Droplets size={36} className="shrink-0 opacity-90" />
          <div>
            <p className="text-3xl font-bold">{hydrated ? formatMg(myApiMg) : "–"}</p>
            <p className="text-sm opacity-90">
              of active medicine kept out of our water and soil by you. Estimated from strength × quantity of the
              tablets you returned.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <BigStat label="Medicines you returned" value={hydrated ? disposals.length : "–"} />
          <BigStat label="Forms returned" value={hydrated ? Object.keys(byForm).length : "–"} />
          <BigStat label="Last return" value={hydrated && disposals[0] ? disposals[0].date : "–"} />
        </div>
      </div>
      <div>
        <h2 className="mb-2 text-lg font-semibold">Campus (verified returns)</h2>
        <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <BigStat label="Active medicine kept out" value={campus ? formatMg(campus.apiMg) : "–"} />
          <BigStat label="Verified returns" value={campus?.verifiedReturns ?? "–"} />
          <BigStat label="Items safely treated" value={campus ? `${campus.treatedItems}/${campus.items}` : "–"} />
          <BigStat label="Students taking part" value={campus?.participants ?? "–"} />
        </div>
        <h2 className="mb-2 text-lg font-semibold">Smart boxes right now</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <BigStat label="Items collected (current cycle)" value={boxItems} />
          <BigStat label="Weight diverted" value={`${boxKg.toFixed(2)} kg`} />
          <BigStat label="Boxes online" value={`${boxes.filter((b) => b.online).length}/${boxes.length}`} />
          <BigStat label="Boxes needing collection" value={boxes.filter((b) => b.fillPct >= 80).length} />
        </div>
      </div>
      {hydrated && disposals.length > 0 && (
        <Card>
          <h2 className="mb-2 text-lg font-semibold">Return history</h2>
          <ul className="divide-y divide-slate-100 text-sm">
            {disposals.map((d) => (
              <li key={d.id} className="flex justify-between gap-2 py-2">
                <span>
                  {d.medicineName} <span className="capitalize text-slate-500">· {d.form}</span>
                </span>
                <span className="text-right text-slate-500">
                  {d.pointName}
                  <br />
                  <span className="text-xs">{d.date}</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function BigStat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-sm bg-white p-4 ring-1 ring-slate-200">
      <p className="text-2xl font-bold text-slate-900">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{label}</p>
    </div>
  );
}
