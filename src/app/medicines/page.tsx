"use client";

import { researchMedicine, withResearch } from "@/lib/research";
import { planFor } from "@/lib/reuse";
import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertOctagon, Bell, BellOff, FlaskConical, Pencil, Pill, Plus, Recycle, Route, Search, Stethoscope, Trash2, Undo2 } from "lucide-react";
import { CdscoCheck } from "@/components/CdscoCheck";
import { DoseList } from "@/components/DoseList";
import { Interactions, toInput } from "@/components/Interactions";
import { emptyMedicine, MedicineForm } from "@/components/MedicineForm";
import { BeforeYouBuy, IntakeToday, useSafety } from "@/components/Safety";
import { Badge, Button, Card, Empty, Modal, Notice, PageHeader } from "@/components/ui";
import { formatMg, overLimitWarning } from "@/lib/drugs";
import { STAGES, stageOf, withEvent } from "@/lib/lifecycle";
import { useHydrated, useStore } from "@/lib/store";
import type { Medicine, MedStatus } from "@/lib/types";
import { cn, daysUntil, expiryState, formatDate, formatTime, isoDate } from "@/lib/utils";

export default function MedicinesPage() {
  return (
    <Suspense>
      <Medicines />
    </Suspense>
  );
}

const TABS: { id: MedStatus; label: string }[] = [
  { id: "active", label: "My medicines" },
  { id: "not-needed", label: "Not needed" },
  { id: "disposed", label: "Returned" },
];

function Medicines() {
  const hydrated = useHydrated();
  const router = useRouter();
  const params = useSearchParams();
  const [medicines, setMedicines] = useStore("medicines");
  const [settings, setSettings] = useStore("settings");
  const [doses, setDoses] = useStore("doses");
  const [tab, setTab] = useState<MedStatus>("active");
  const [editing, setEditing] = useState<Medicine | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const adding = params.get("add") === "1";
  const scanOnly = adding && params.get("scan") === "pack";
  const search = params.get("search")?.trim() ?? "";
  // A fresh draft each time the add form opens (the URL drives it so Home can link here).
  const draft = useMemo(() => (adding ? emptyMedicine() : null), [adding]);
  const formMed = editing ?? draft;

  function close() {
    setEditing(null);
    if (adding) router.replace("/medicines");
  }

  function save(m: Medicine) {
    const withHistory = m.events ? m : { ...m, events: [{ type: "added" as const, at: m.addedAt }] };
    setMedicines((prev) =>
      prev.some((x) => x.id === m.id) ? prev.map((x) => (x.id === m.id ? withHistory : x)) : [withHistory, ...prev],
    );
    close();
  }

  function setStatus(id: string, status: MedStatus) {
    // Marking "not needed" starts research into other household uses (shown in Treatment lab).
    const med = medicines.find((m) => m.id === id);
    if (status === "not-needed" && med && !med.research && planFor(med).autoResearch) {
      researchMedicine(med).then((research) =>
        setMedicines((prev) => prev.map((m) => (m.id === id ? withResearch(m, research) : m))),
      );
    }
    setMedicines((prev) =>
      prev.map((m) => {
        if (m.id !== id) return m;
        const next = { ...m, status };
        if (status === "not-needed") return withEvent(next, { type: "not-needed" });
        // "Still need it": drop the not-needed step from the journey.
        return { ...next, events: next.events?.filter((e) => e.type !== "not-needed") };
      }),
    );
  }

  function takeExtra(m: Medicine) {
    const day = isoDate();
    const warning = overLimitWarning(m, medicines, doses, day);
    if (warning && !confirm(warning + "\n\nLog this dose anyway?")) return;
    setDoses((prev) => ({ ...prev, [`${day}|${m.id}|sos-${Date.now()}`]: Date.now() }));
    if (m.quantity)
      setMedicines((prev) =>
        prev.map((x) =>
          x.id === m.id ? { ...x, quantity: Math.max(0, (x.quantity ?? 1) - (x.unitsPerDose ?? 1)) } : x,
        ),
      );
    setNotice(`Logged a dose of ${m.name}. Today's totals are shown below.`);
  }

  function remove(id: string) {
    if (confirm("Delete this medicine from your list? This can't be undone.")) {
      setMedicines((prev) => prev.filter((m) => m.id !== id));
    }
  }

  async function toggleReminders() {
    if (settings.remindersOn) {
      setSettings({ ...settings, remindersOn: false });
      return;
    }
    if (typeof Notification === "undefined") {
      setNotice("This browser doesn't support notifications.");
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === "granted") {
      setSettings({ ...settings, remindersOn: true });
      setNotice(
        "Reminders are on. You'll get a notification when a dose is due, as long as MedCycle is open in a tab or installed as an app.",
      );
    } else {
      setNotice("Notifications are blocked. Allow them for this site in your browser settings.");
    }
  }

  const list = medicines
    .filter((m) => m.status === tab)
    .filter((m) => !search || [m.name, m.strength, m.form, ...(m.ingredients ?? []).map((item) => item.name)]
      .some((value) => value?.toLocaleLowerCase().includes(search.toLocaleLowerCase())))
    .sort((a, b) => (a.expiry ?? "9999").localeCompare(b.expiry ?? "9999"));
  const active = useMemo(() => medicines.filter((m) => m.status === "active"), [medicines]);

  return (
    <div>
      <PageHeader
        art="pill"
        title="Medicines"
        subtitle="Track what you have, when to take it, and when it expires."
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={toggleReminders}>
              {hydrated && settings.remindersOn ? <Bell size={16} /> : <BellOff size={16} />}
              {hydrated && settings.remindersOn ? "Reminders on" : "Turn on reminders"}
            </Button>
            <Link href="/pharmacist" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold">
              <Stethoscope size={16} /> Show to pharmacist
            </Link>
            <Button variant="secondary" onClick={() => router.push("/medicines?add=1&scan=pack")}>
              <Pill size={16} /> Scan pack
            </Button>
            <Button onClick={() => router.push("/medicines?add=1")}>
              <Plus size={16} /> Add manually
            </Button>
          </div>
        }
      />
      {notice && (
        <div className="mb-4">
          <Notice tone="teal">{notice}</Notice>
        </div>
      )}

      <div className="mb-5 grid gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="mb-1 text-lg font-semibold">Today&apos;s doses</h2>
          {hydrated && <DoseList />}
        </Card>
        <Card>
          <h2 className="mb-1 text-lg font-semibold">Today&apos;s intake vs. daily limits</h2>
          <p className="mb-3 text-xs text-slate-500">
            Adds up every ingredient across all your medicines, so hidden double doses show up.
          </p>
          {hydrated && <IntakeToday />}
        </Card>
      </div>

      {hydrated && active.length > 1 && (
        <div className="mb-5 empty:hidden">
          <Interactions meds={active.map(toInput)} title="Interactions" />
        </div>
      )}

      <form action="/medicines" className="soft-input mb-4 flex items-center gap-3 px-4 py-2">
        <Search size={18} className="shrink-0 text-slate-500" aria-hidden />
        <input name="search" defaultValue={search} aria-label="Search medicines" placeholder="Search your medicine kit..." className="min-w-0 flex-1 bg-transparent py-1 text-sm outline-none" />
        {search && <Link href="/medicines" className="text-xs font-semibold text-slate-500">Clear</Link>}
        <button className="rounded-full bg-slate-100 px-4 py-2 text-xs font-bold">Search</button>
      </form>

      <Card className="mb-5">
        <h2 className="text-lg font-semibold">Before you buy</h2>
        <p className="mb-3 text-sm text-slate-600">
          Check your cabinet first. You might already have it, or something with the same ingredient.
        </p>
        <BeforeYouBuy />
      </Card>

      <div className="mb-4 flex gap-1 rounded-sm bg-slate-100 p-1">
        {TABS.map((t) => {
          const count = medicines.filter((m) => m.status === t.id).length;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                "flex-1 rounded-md px-3 py-1.5 text-sm font-medium",
                tab === t.id ? "bg-white text-slate-900" : "text-slate-600 hover:text-slate-900",
              )}
            >
              {t.label}
              {hydrated && count > 0 && <span className="ml-1 text-slate-500">({count})</span>}
            </button>
          );
        })}
      </div>

      {hydrated && list.length === 0 ? (
        <Empty icon={<Pill size={36} />} title={search ? "No matching medicines" : tab === "active" ? "No medicines yet" : "Nothing here"}>
          {search ? "Try another medicine name, strength or ingredient." : tab === "active" ? (
            <>
              Add one by hand, scan its barcode, or{" "}
              <Link href="/prescriptions" className="font-medium text-teal-700 underline">
                read a prescription
              </Link>
              .
            </>
          ) : tab === "not-needed" ? (
            "Medicines you mark as not needed show up here, ready to take back."
          ) : (
            "Medicines you've returned to a collection point show up here."
          )}
        </Empty>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {list.map((m) => (
            <MedicineCard
              key={m.id}
              med={m}
              onEdit={() => setEditing(m)}
              onExtra={() => takeExtra(m)}
              onStatus={(s) => setStatus(m.id, s)}
              onDelete={() => remove(m.id)}
            />
          ))}
        </div>
      )}

      <Modal open={!!formMed} onClose={close} title={editing ? "Edit medicine" : scanOnly ? "Scan medicine pack" : "Add medicine"}>
        {formMed && <MedicineForm key={formMed.id} initial={formMed} onSave={save} onCancel={close} scanOnly={scanOnly} />}
      </Modal>
    </div>
  );
}

function ExpiryBadge({ expiry }: { expiry?: string }) {
  const state = expiryState(expiry);
  if (state === "unknown") return <Badge>No expiry set</Badge>;
  if (state === "expired") return <Badge tone="red">Expired {formatDate(expiry)}</Badge>;
  if (state === "soon") return <Badge tone="amber">Expires in {daysUntil(expiry!)} days</Badge>;
  return <Badge tone="green">Exp {formatDate(expiry)}</Badge>;
}

function reuseCount(med: Medicine): number | null {
  const plan = planFor(med);
  const expired = expiryState(med.expiry) === "expired";
  const verified = plan.uses.filter((u) => !expired || u.afterExpiry.ok).length;
  const researched = med.research?.status === "done" ? med.research.uses.length : 0;
  if (!verified && !researched && plan.researchable.length > 0 && !med.research) return null;
  return verified + researched;
}

function ReuseLink({ med }: { med: Medicine }) {
  const n = reuseCount(med);
  const expired = expiryState(med.expiry) === "expired";
  const plan = planFor(med);
  const titles = [
    ...plan.uses.filter((u) => !expired || u.afterExpiry.ok).sort((a) => (a.case === "emergency" ? -1 : 1)),
    ...(med.research?.status === "done" ? med.research.uses : []),
  ].map((u) => u.title);
  return (
    <Link href={`/lab?med=${med.id}`} className="mt-2 flex items-start gap-1.5 text-sm font-medium text-teal-800 underline-offset-2 hover:underline">
      <FlaskConical size={14} className="mt-0.5 shrink-0" />
      <span>{n === null ? (plan.autoResearch ? "Finding other uses…" : "Research reuse evidence") : n === 0 ? "View reuse and return guidance" : `${n > 1 ? "Other uses" : "Other use"}: ${titles[0]}${n > 1 ? ` (+${n - 1} more)` : ""}`}</span>
    </Link>
  );
}

function MedicineCard({
  med,
  onEdit,
  onExtra,
  onStatus,
  onDelete,
}: {
  med: Medicine;
  onEdit: () => void;
  onExtra: () => void;
  onStatus: (s: MedStatus) => void;
  onDelete: () => void;
}) {
  const expired = expiryState(med.expiry) === "expired";
  const alerts = useSafety(med.status === "active" ? med.ingredients : undefined, med.id).filter(
    (w) => w.level === "danger",
  );
  const stage = stageOf(med);
  return (
    <Card className={cn(expired && med.status === "active" && "ring-2 ring-red-200")}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-serif text-2xl font-semibold leading-tight text-slate-900">{med.name}</p>
          <p className="mt-0.5 font-mono text-xs uppercase tracking-wide text-slate-600">
            {[med.strength, med.form, med.quantity != null && `${med.quantity} left`].filter(Boolean).join(" · ")}
          </p>
        </div>
        <ExpiryBadge expiry={med.expiry} />
      </div>
      <div className="my-3 border-t border-slate-200" />
      <p className="font-mono text-sm uppercase tracking-wide text-slate-900">
        {med.times.length ? med.times.map(formatTime).join(", ") : med.frequency ? `${med.frequency} · no clock reminders` : "No clock reminders / as needed"}
        {med.endDate && ` · until ${formatDate(med.endDate)}`}
      </p>
      {med.instructions && <p className="text-sm text-slate-500">{med.instructions}</p>}
      {med.ingredients?.length ? (
        <p className="mt-1 text-xs text-slate-500">
          Contains: {med.ingredients.map((i) => (i.mg ? `${i.name} ${formatMg(i.mg)}` : i.name)).join(" + ")}
        </p>
      ) : null}
      {alerts.map((a) => (
        <p
          key={a.title}
          className="mt-2 flex items-start gap-1.5 rounded-md bg-red-50 px-2 py-1.5 text-xs text-red-800"
        >
          <AlertOctagon size={14} className="mt-px shrink-0" /> {a.title}
        </p>
      ))}
      {med.status !== "disposed" && <ReuseLink med={med} />}
      {med.status !== "disposed" && <CdscoCheck med={med} />}
      <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
        <Route size={13} />
        <span className="flex gap-0.5">
          {STAGES.map((st, i) => (
            <span key={st.id} className={cn("h-1.5 w-5", i <= stage ? "bg-slate-900" : "bg-slate-200")} />
          ))}
        </span>
        {STAGES[stage].label}
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {med.status === "active" && (
          <>
            <Button size="sm" variant="secondary" onClick={onEdit}>
              <Pencil size={14} /> Edit
            </Button>
            {!expired && med.times.length === 0 && (
              <Button size="sm" variant="secondary" onClick={onExtra}>
                Took a dose
              </Button>
            )}
            {expired ? (
              <Link
                href={`/disposal?med=${med.id}`}
                className="inline-flex items-center gap-2 rounded-sm bg-emergency px-3 py-1.5 text-sm font-medium"
              >
                <Recycle size={14} /> Dispose
              </Link>
            ) : (
              <Button size="sm" variant="secondary" onClick={() => onStatus("not-needed")}>
                Don&apos;t need it
              </Button>
            )}
          </>
        )}
        {med.status === "not-needed" && (
          <>
            {reuseCount(med) !== 0 && (
              <Link href={`/lab?med=${med.id}`} className="inline-flex items-center gap-2 rounded-full bg-teal-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-teal-800">
                <FlaskConical size={14} /> Reuse it
              </Link>
            )}
            <Link
              href={`/disposal?med=${med.id}`}
              className="inline-flex items-center gap-2 rounded-sm bg-teal-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-800"
            >
              <Recycle size={14} /> How to dispose
            </Link>
            <Button size="sm" variant="ghost" onClick={() => onStatus("active")}>
              <Undo2 size={14} /> Still need it
            </Button>
          </>
        )}
        <Button size="sm" variant="ghost" onClick={onDelete} aria-label="Delete" className="ml-auto">
          <Trash2 size={14} />
        </Button>
      </div>
    </Card>
  );
}
