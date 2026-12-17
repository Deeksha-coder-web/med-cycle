"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Camera, CheckCircle2, Loader2, Plus, ScrollText, Sparkles, Trash2, X } from "lucide-react";
import { PhotoInput } from "@/components/PhotoInput";
import { WarningList } from "@/components/Safety";
import { Badge, Button, Card, Empty, Input, Notice, PageHeader } from "@/components/ui";
import { analysePrescription, readPack } from "@/lib/api";
import type { AnalysedItem, Candidate, FieldStatus } from "@/lib/rxanalyse";
import { allergyMatches, duplicateWarnings, lookupIngredients } from "@/lib/drugs";
import { compressImage, saveFile } from "@/lib/files";
import { courseProgress, scheduleFromPrescription, unitsFromDosage } from "@/lib/prescriptions";
import { useHydrated, useStore } from "@/lib/store";
import type { HealthRecord, Ingredient, Medicine, PackData, PrescriptionData, PrescriptionItem } from "@/lib/types";
import { cn, formatDate, formatTime, isoDate, toForm, uid } from "@/lib/utils";

type FieldKey = "name" | "strength" | "times" | "units" | "durationDays" | "instructions";
/**
 * One medicine under review. `unread`: the dose times are a blank or a guess, not a decision.
 * `tags`: where each field's value came from (our rules, the database, the AI, or the student).
 */
type Row = PrescriptionItem & {
  selected: boolean;
  times: string[];
  units?: number;
  unread?: boolean;
  ingredients?: Ingredient[];
  analysis?: AnalysedItem;
  tags: Partial<Record<FieldKey, { status: FieldStatus | "you"; why?: string }>>;
};
type Item = {
  id: string;
  photo: Blob;
  preview: string;
  status: "waiting" | "reading" | "review" | "failed";
  data?: PrescriptionData;
  rows: Row[];
  error?: string;
  /** Which Gemini model read the photo (backups are less accurate on handwriting). */
  model?: string;
  /** Does each medicine fit the diagnosis? Indexed like `rows`. */
  fit?: { state: "checking" } | { state: "done"; results: Fit[] } | { state: "failed"; error: string };
};
type Fit = { index: number; verdict: "treats" | "supports" | "unclear" | "unusual"; reason: string };

async function checkFit(data: PrescriptionData, rows: Row[]): Promise<Fit[]> {
  const res = await fetch("/api/rx-fit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      diagnosis: data.diagnosis,
      medicines: rows.map((r) => ({
        name: r.name,
        ingredients: r.ingredients?.map((x) => `${x.name}${x.mg ? ` ${x.mg}mg` : ""}`).join(" + "),
        use:
          r.analysis?.match.status === "exact" || r.analysis?.match.status === "likely"
            ? r.analysis.match.best?.use
            : undefined,
        dosing: [r.frequency, r.durationDays ? `x${r.durationDays}d` : ""].filter(Boolean).join(" "),
      })),
    }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? "Check failed.");
  return json.medicines ?? [];
}

function toRows(data: PrescriptionData, analysis: AnalysedItem[]): Row[] {
  return (data.medicines ?? []).map((m, i) => {
    const a = analysis[i];
    if (a) {
      const meal = a.meal.status === "confirmed" ? a.meal.value : undefined;
      return {
        ...m,
        name: a.name.value,
        strength: a.strength.value,
        form: a.form.value ?? m.form,
        frequency: a.frequency ?? m.frequency,
        durationDays: a.durationDays.value,
        instructions: [meal, m.instructions].filter((x, k, all) => x && all.indexOf(x) === k).join(" · ") || undefined,
        selected: true,
        times: a.times.value,
        units: a.units.value,
        unread: a.times.status === "missing" || a.times.status === "ai",
        ingredients: a.ingredients,
        analysis: a,
        tags: {
          name: { status: a.name.status, why: a.name.why },
          strength: { status: a.strength.status, why: a.strength.why },
          times: { status: a.times.status, why: a.times.why },
          units: { status: a.units.status, why: a.units.why },
          durationDays: { status: a.durationDays.status, why: a.durationDays.why },
          instructions: {
            status: a.meal.status === "confirmed" ? "confirmed" : m.instructions ? "ai" : "missing",
            why: a.meal.why,
          },
        },
      };
    }
    const schedule = scheduleFromPrescription(m.frequency, m.timesPerDay, m.instructions);
    // Without the dosing as written (1-0-1, BD, SOS…), any times are the AI's guess, so the student must confirm them.
    const unread = !m.frequency?.trim() && !/\b(sos|prn|as needed)\b/i.test(m.instructions ?? "");
    return {
      ...m,
      selected: true,
      times: schedule.times,
      units: unitsFromDosage(m.dosage) ?? schedule.units,
      unread,
      tags: {},
    };
  });
}

function toItem(row: Row): PrescriptionItem {
  const item: Partial<Row> = { ...row };
  delete item.selected;
  delete item.times;
  delete item.units;
  delete item.unread;
  delete item.ingredients;
  delete item.analysis;
  delete item.tags;
  return item as PrescriptionItem;
}

export default function PrescriptionsPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => () => items.forEach((i) => URL.revokeObjectURL(i.preview)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const update = (id: string, patch: Partial<Item>) =>
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  async function add(file: File) {
    const photo = await compressImage(file, 2000, 0.9);
    setDone(null);
    setItems((prev) => [
      ...prev,
      { id: uid(), photo, preview: URL.createObjectURL(photo), status: "waiting", rows: [] },
    ]);
  }

  async function readAll() {
    setBusy(true);
    for (const item of items.filter((i) => i.status === "waiting" || i.status === "failed")) {
      update(item.id, { status: "reading", error: undefined });
      try {
        const { data, analysis, model } = await analysePrescription(item.photo);
        const rows = toRows(data, analysis);
        if (!rows.length)
          update(item.id, {
            status: "failed",
            error: data.unreadable || "No medicines found. Try a clearer, well-lit photo.",
          });
        else {
          update(item.id, {
            status: "review",
            data,
            rows,
            model,
            fit: data.diagnosis ? { state: "checking" } : undefined,
          });
          // Second opinion on the whole prescription: does each medicine fit the diagnosis? Runs in the background.
          if (data.diagnosis)
            checkFit(data, rows)
              .then((results) => update(item.id, { fit: { state: "done", results } }))
              .catch((e) => update(item.id, { fit: { state: "failed", error: (e as Error).message } }));
        }
      } catch (e) {
        update(item.id, { status: "failed", error: (e as Error).message });
      }
    }
    setBusy(false);
  }

  function remove(id: string) {
    setItems((prev) => {
      const gone = prev.find((i) => i.id === id);
      if (gone) URL.revokeObjectURL(gone.preview);
      return prev.filter((i) => i.id !== id);
    });
  }

  const pending = items.filter((i) => i.status === "waiting" || i.status === "failed").length;

  return (
    <div>
      <PageHeader
        eyebrow="Prescription manager"
        title="Prescriptions"
        subtitle="Upload your prescriptions. MedCycle reads each one, checks it against your other medicines, then builds your schedule and reminds you."
      />

      <ol className="mb-6 grid border-l border-t border-slate-900 sm:grid-cols-3">
        {[
          ["01", "Upload", "Photograph or upload one or more prescriptions."],
          ["02", "Check", "Confirm what was read. Clashes and allergies are flagged."],
          ["03", "Track", "Doses are scheduled, reminded and counted for each course."],
        ].map(([n, t, d]) => (
          <li key={n} className="border-b border-r border-slate-900 bg-white p-4">
            <p className="label-caption">{n}</p>
            <p className="mt-1 font-serif text-xl font-semibold">{t}</p>
            <p className="text-sm text-slate-600">{d}</p>
          </li>
        ))}
      </ol>

      {done && (
        <div className="mb-4">
          <Notice tone="teal">
            <span className="flex flex-wrap items-center gap-2">
              <CheckCircle2 size={16} /> {done}
              <Link href="/" className="font-medium underline">
                See today&apos;s schedule
              </Link>
            </span>
          </Notice>
        </div>
      )}

      <Card className="mb-6">
        <h2 className="text-lg font-semibold">Add prescriptions</h2>
        <p className="mb-3 text-sm text-slate-600">
          Lay each one flat in good light. You can pick several files at once.
        </p>
        <PhotoInput onPick={add} disabled={busy} multiple />
        {items.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-300 pt-4">
            <div className="flex flex-wrap gap-2">
              {items.map((i) => (
                <div key={i.id} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={i.preview} alt="Prescription" className="h-16 w-12 object-cover ring-1 ring-slate-400" />
                  <span className="absolute inset-x-0 bottom-0 bg-slate-900/80 text-center font-mono text-[9px] uppercase text-white">
                    {i.status === "reading"
                      ? "reading"
                      : i.status === "review"
                        ? "read"
                        : i.status === "failed"
                          ? "retry"
                          : "new"}
                  </span>
                </div>
              ))}
            </div>
            {pending > 0 && (
              <Button onClick={readAll} disabled={busy}>
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                {busy ? "Reading…" : `Read ${pending} prescription${pending > 1 ? "s" : ""}`}
              </Button>
            )}
          </div>
        )}
        <p className="mt-3 text-xs text-slate-500">
          Photos are sent to Google Gemini to be read. The photos and results are stored only on this device.
        </p>
      </Card>

      <div className="space-y-6">
        {items.map((item) => (
          <ReviewItem
            key={item.id}
            item={item}
            onChange={(patch) => update(item.id, patch)}
            onRemove={() => remove(item.id)}
            onSaved={(msg) => {
              setDone(msg);
              remove(item.id);
            }}
          />
        ))}
      </div>

      <Courses />
    </div>
  );
}

function ReviewItem({
  item,
  onChange,
  onRemove,
  onSaved,
}: {
  item: Item;
  onChange: (patch: Partial<Item>) => void;
  onRemove: () => void;
  onSaved: (msg: string) => void;
}) {
  const [medicines, setMedicines] = useStore("medicines");
  const [records, setRecords] = useStore("records");
  const [profile] = useStore("profile");
  const { data, rows } = item;
  if (item.status === "waiting") return null;

  const editRow = (i: number, patch: Partial<Row>) =>
    onChange({
      rows: rows.map((r, j) => {
        if (j !== i) return r;
        const tags = { ...r.tags };
        for (const k of Object.keys(patch) as FieldKey[]) if (k in tags) tags[k] = { status: "you" };
        return { ...r, ...patch, tags };
      }),
    });
  /** The handwriting couldn't be matched: use what's printed on the strip the pharmacy gave instead. */
  const fromPack = (i: number, d: PackData) =>
    onChange({
      rows: rows.map((r, j) =>
        j === i
          ? {
              ...r,
              name: d.name || r.name,
              strength: d.strength || r.strength,
              form: d.form || r.form,
              ingredients: d.ingredients?.length ? d.ingredients : r.ingredients,
              tags: {
                ...r.tags,
                name: { status: "you", why: "Read from the strip" },
                ...(d.strength ? { strength: { status: "you" as const, why: "Read from the strip" } } : {}),
              },
              analysis: r.analysis && { ...r.analysis, match: { ...r.analysis.match, status: "exact" } },
            }
          : r,
      ),
    });
  const pick = (i: number, c: Candidate) =>
    onChange({
      rows: rows.map((r, j) =>
        j === i
          ? {
              ...r,
              name: c.name,
              form: c.form || r.form,
              ingredients: c.ingredients,
              tags: { ...r.tags, name: { status: "you", why: `You chose ${c.name}` } },
              analysis: r.analysis && { ...r.analysis, match: { ...r.analysis.match, status: "exact" } },
            }
          : r,
      ),
    });
  const active = medicines.filter((m) => m.status === "active" && m.ingredients?.length);
  const selectedCount = rows.filter((r) => r.selected && r.name.trim()).length;
  const unreadCount = rows.filter((r) => r.selected && r.unread).length;

  async function save() {
    if (!data) return;
    const today = isoDate();
    const rxId = uid();
    const selected = rows.filter((r) => r.selected && r.name.trim());
    const meds: Medicine[] = selected.map((r) => {
      const ingredients = r.ingredients ?? lookupIngredients(r.name, r.strength);
      let endDate: string | undefined;
      if (r.durationDays) {
        const d = new Date();
        d.setDate(d.getDate() + r.durationDays - 1);
        endDate = isoDate(d);
      }
      return {
        id: uid(),
        name: r.name.trim(),
        strength: r.strength,
        form: toForm(r.form),
        category: "general",
        times: [...r.times].sort(),
        unitsPerDose: r.units,
        instructions: [r.dosage, r.frequency, r.instructions].filter(Boolean).join(" · "),
        startDate: today,
        endDate,
        status: "active",
        source: "prescription",
        prescriptionId: rxId,
        addedAt: Date.now(),
        events: [{ type: "added", at: Date.now(), detail: "From prescription" }],
        ...(ingredients && { ingredients, ingredientsSource: "database" as const }),
      };
    });
    const fileKey = "rx-" + uid();
    await saveFile(fileKey, item.photo);
    const record: HealthRecord = {
      id: rxId,
      title: `Prescription${data.doctorName ? ` – ${data.doctorName}` : ""}`,
      type: "prescription",
      issuer: data.clinic || data.doctorName,
      issueDate: data.date || today,
      fileKey,
      fileName: "prescription.jpg",
      mime: item.photo.type || "image/jpeg",
      extracted: { ...data, medicines: selected.map(toItem) },
      notes: data.diagnosis,
      createdAt: Date.now(),
    };
    setRecords([record, ...records]);
    setMedicines((prev) => [...meds, ...prev]);
    onSaved(
      `Saved${data.doctorName ? ` ${data.doctorName}'s` : " the"} prescription and scheduled ${meds.length} medicine${meds.length === 1 ? "" : "s"}.`,
    );
  }

  return (
    <section className="border-2 border-slate-900 bg-white">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-slate-900 px-4 py-2">
        <p className="font-mono text-xs uppercase tracking-wide text-slate-600">
          Rx · {data?.date ? formatDate(data.date) : "date not read"}
          {data?.doctorName && ` · ${data.doctorName}`}
          {data?.clinic && ` · ${data.clinic}`}
        </p>
        <Button size="sm" variant="ghost" onClick={onRemove} aria-label="Discard this prescription">
          <X size={14} /> Discard
        </Button>
      </header>
      <div className="grid gap-5 p-4 lg:grid-cols-5">
        <div className="lg:col-span-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={item.preview}
            alt="Prescription photo"
            className="max-h-[28rem] w-full object-contain ring-1 ring-slate-300"
          />
        </div>
        <div className="space-y-4 lg:col-span-3">
          {item.status === "reading" && (
            <p className="flex items-center gap-2 text-sm text-slate-600">
              <Loader2 size={16} className="animate-spin" /> Reading the prescription…
            </p>
          )}
          {item.status === "failed" && <Notice tone="red">{item.error}</Notice>}
          {item.status === "review" && data && (
            <>
              <Notice tone="amber">
                Handwriting can be misread. Check every line against the photo before saving, and confirm with your
                pharmacist if anything is unclear.
                {item.model && /lite/i.test(item.model) && (
                  <span className="mt-1 block font-medium">
                    Google&apos;s main model was busy, so a lighter backup model read this. It is less accurate on
                    handwriting: if names look wrong, discard and read it again later.
                  </span>
                )}
              </Notice>
              {data.diagnosis ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span>
                    <span className="label-caption mr-2">Diagnosis</span>
                    {data.diagnosis}
                  </span>
                  {item.fit?.state === "checking" && (
                    <span className="flex items-center gap-1 font-mono text-xs uppercase text-slate-500">
                      <Loader2 size={12} className="animate-spin" /> Checking medicines against it…
                    </span>
                  )}
                  {item.fit?.state === "failed" && (
                    <span className="text-xs text-slate-500">
                      Couldn&apos;t check against the diagnosis: {item.fit.error}
                    </span>
                  )}
                  {item.fit?.state === "done" && (
                    <button
                      className="font-mono text-xs uppercase text-slate-600 underline"
                      onClick={() => {
                        onChange({ fit: { state: "checking" } });
                        checkFit(data, rows)
                          .then((results) => onChange({ fit: { state: "done", results } }))
                          .catch((e) => onChange({ fit: { state: "failed", error: (e as Error).message } }));
                      }}
                    >
                      Check again
                    </button>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  No diagnosis was written, so the medicines can&apos;t be checked against it.
                </p>
              )}
              <ul className="space-y-4">
                {rows.map((r, i) => {
                  const ingredients = r.ingredients ?? lookupIngredients(r.name, r.strength);
                  const siblings = rows
                    .map((o, j) => ({ o, j }))
                    .filter(({ o, j }) => j !== i && o.selected)
                    .map(({ o, j }) => ({
                      id: `row-${j}`,
                      name: o.name,
                      ingredients: o.ingredients ?? lookupIngredients(o.name, o.strength) ?? undefined,
                    }));
                  const match = r.analysis?.match;
                  const fit = item.fit?.state === "done" ? item.fit.results.find((f) => f.index === i) : undefined;
                  const changes = (Object.entries(r.tags) as [FieldKey, { status: string; why?: string }][]).filter(
                    ([, t]) => (t.status === "corrected" || t.status === "database") && t.why,
                  );
                  const warnings =
                    r.selected && ingredients
                      ? [
                          ...allergyMatches(ingredients, profile.allergies),
                          ...duplicateWarnings(ingredients, [...active, ...siblings]),
                        ]
                      : [];
                  return (
                    <li key={i} className={cn("border-t border-slate-900 pt-3", !r.selected && "opacity-50")}>
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={r.selected}
                          onChange={(e) => editRow(i, { selected: e.target.checked })}
                          aria-label={`Include ${r.name}`}
                          className="h-4 w-4 accent-slate-900"
                        />
                        <Input
                          value={r.name}
                          onChange={(e) => editRow(i, { name: e.target.value })}
                          aria-label="Medicine name"
                          className="font-serif text-lg font-semibold"
                        />
                      </div>
                      <div className="mt-1.5 space-y-2 pl-6">
                        {fit && <FitLine fit={fit} diagnosis={data.diagnosis} />}
                        {r.analysis?.raw && (
                          <p className="font-mono text-xs text-slate-600">
                            <span className="uppercase tracking-wide">Written:</span> &ldquo;{r.analysis.raw}&rdquo;
                          </p>
                        )}
                        {match && (match.status === "exact" || r.tags.name?.status === "you") && ingredients ? (
                          <Badge tone="green">
                            In medicine database ·{" "}
                            {ingredients.map((x) => `${x.name}${x.mg ? ` ${x.mg} mg` : ""}`).join(" + ")}
                          </Badge>
                        ) : match?.foreign && r.tags.name?.status !== "you" ? (
                          <Badge tone="amber">
                            {match.foreign.source === "fda"
                              ? `US brand of ${match.foreign.composition} (FDA list) · check the pack`
                              : `AI: brand of ${match.foreign.composition}${match.foreign.country ? ` (${match.foreign.country})` : ""} · check the pack`}
                          </Badge>
                        ) : match?.consensus && r.tags.name?.status !== "you" ? (
                          <Badge tone="amber">Brand unclear · but every close match is {match.consensus}</Badge>
                        ) : match?.status === "likely" ? (
                          <Badge tone="amber">Closest match in database · {match.best?.composition}</Badge>
                        ) : match ? (
                          <Badge tone="red">
                            <AlertTriangle size={11} />{" "}
                            {match.status === "notfound"
                              ? "Not found in the medicine database"
                              : "Not sure which medicine this is"}
                          </Badge>
                        ) : ingredients ? (
                          <Badge tone="green">Recognised · {ingredients.map((x) => x.name).join(" + ")}</Badge>
                        ) : (
                          <Badge tone="amber">
                            <AlertTriangle size={11} /> Not recognised · check the spelling
                          </Badge>
                        )}
                        {match &&
                          match.status !== "exact" &&
                          r.tags.name?.status !== "you" &&
                          (match.best || match.alternatives.length > 0) && (
                            <div>
                              <p className="mb-1 text-xs text-slate-600">
                                {match.foreign
                                  ? "If your strip shows one of these instead, pick it:"
                                  : match.status === "likely"
                                    ? "Not this one? Other close matches:"
                                    : "Did you mean one of these? Pick the one on your strip or ask the pharmacist."}
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {[
                                  ...(match.status === "likely" ? [] : match.best ? [match.best] : []),
                                  ...match.alternatives,
                                ]
                                  .slice(0, 5)
                                  .map((c) => (
                                    <button
                                      key={c.name}
                                      onClick={() => pick(i, c)}
                                      className="border border-slate-400 px-2 py-1 text-left text-xs hover:border-slate-900 hover:bg-slate-100"
                                    >
                                      <span className="font-medium">{c.name}</span>
                                      {c.composition && (
                                        <span className="block font-mono text-[10px] text-slate-500">
                                          {c.composition}
                                        </span>
                                      )}
                                    </button>
                                  ))}
                              </div>
                            </div>
                          )}
                        {((match && match.status !== "exact" && r.tags.name?.status !== "you") ||
                          (!match && !ingredients)) && <StripReader onRead={(d) => fromPack(i, d)} />}
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-2 pl-6 sm:grid-cols-4">
                        <Small
                          label="Strength"
                          tag={r.tags.strength}
                          value={r.strength}
                          onChange={(v) => editRow(i, { strength: v })}
                        />
                        <Small label="As written" value={r.frequency} onChange={(v) => editRow(i, { frequency: v })} />
                        <Small
                          label="Per dose"
                          tag={r.tags.units}
                          value={r.units?.toString()}
                          type="number"
                          onChange={(v) => editRow(i, { units: v === "" ? undefined : Number(v) })}
                        />
                        <Small
                          label="Days"
                          tag={r.tags.durationDays}
                          value={r.durationDays?.toString()}
                          type="number"
                          onChange={(v) => editRow(i, { durationDays: v === "" ? undefined : Number(v) })}
                        />
                      </div>
                      <div className="mt-2 pl-6">
                        {r.unread && r.selected && (
                          <div className="mb-2 flex flex-wrap items-center gap-2 border-l-4 border-red-700 bg-red-50 px-3 py-2 text-sm text-red-900">
                            <AlertTriangle size={14} /> The dosing (like 1-0-1) wasn&apos;t read
                            {r.times.length ? ", so these times are a guess" : ""}. Check them against the prescription
                            and edit, or
                            {r.times.length > 0 && (
                              <button className="font-medium underline" onClick={() => editRow(i, { unread: false })}>
                                confirm these times
                              </button>
                            )}
                            {r.times.length > 0 && "or"}
                            <button
                              className="font-medium underline"
                              onClick={() => editRow(i, { unread: false, times: [] })}
                            >
                              mark it as needed only
                            </button>
                          </div>
                        )}
                        <TimesEditor
                          times={r.times}
                          tag={r.tags.times}
                          onChange={(times) => editRow(i, { times, unread: false })}
                        />
                      </div>
                      <div className="mt-2 pl-6">
                        <Small
                          label="Instructions"
                          tag={r.tags.instructions}
                          value={r.instructions}
                          onChange={(v) => editRow(i, { instructions: v })}
                        />
                      </div>
                      {changes.length > 0 && (
                        <div className="mt-3 border-l-4 border-slate-900 bg-slate-50 px-3 py-2 pl-3 text-sm sm:ml-6">
                          <p className="label-caption mb-1">What MedCycle checked</p>
                          <ul className="space-y-0.5">
                            {changes.map(([k, t]) => (
                              <li key={k}>
                                <span className="font-mono text-xs uppercase text-slate-500">{FIELD_LABEL[k]}:</span>{" "}
                                {t.why}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {r.selected && r.analysis && r.analysis.checks.length > 0 && (
                        <div className="mt-3 pl-6">
                          <WarningList
                            warnings={r.analysis.checks.map((c) => ({
                              level: c.level,
                              title:
                                c.level === "danger" ? "Check this" : c.level === "caution" ? "Double-check" : "Note",
                              detail: c.text,
                            }))}
                          />
                        </div>
                      )}
                      {warnings.length > 0 && (
                        <div className="mt-3 pl-6">
                          <WarningList warnings={warnings} />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              {data.advice && <Notice tone="slate">Doctor&apos;s advice: {data.advice}</Notice>}
              {data.unreadable && <Notice tone="amber">Could not read clearly: {data.unreadable}</Notice>}
              {unreadCount > 0 && (
                <Notice tone="red">
                  {unreadCount} medicine{unreadCount === 1 ? "" : "s"} still need their dose times checked. Saving is
                  blocked until you confirm them, so no medicine gets wrong or missing reminders.
                </Notice>
              )}
              <Button onClick={save} className="w-full" disabled={!selectedCount || unreadCount > 0}>
                Save and schedule {selectedCount} medicine{selectedCount === 1 ? "" : "s"}
              </Button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

/** Dose times for one medicine: edit, remove or add; empty means "as needed". */
function TimesEditor({ times, onChange, tag }: { times: string[]; onChange: (t: string[]) => void; tag?: Tag }) {
  return (
    <div>
      <span className="flex items-center gap-1.5 text-xs text-slate-500">
        Dose times <FieldTag tag={tag} />
      </span>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        {times.length === 0 && (
          <span className="font-mono text-xs uppercase tracking-wide text-slate-600">As needed · no reminders</span>
        )}
        {times.map((t, k) => (
          <span key={k} className="inline-flex items-center border border-slate-900">
            <input
              type="time"
              value={t}
              onChange={(e) => onChange(times.map((x, j) => (j === k ? e.target.value : x)))}
              aria-label={`Dose time ${k + 1}`}
              className="bg-transparent px-2 py-1 font-mono text-sm focus:outline-none"
            />
            <button
              onClick={() => onChange(times.filter((_, j) => j !== k))}
              aria-label={`Remove ${t}`}
              className="px-1.5 text-slate-500 hover:text-slate-900"
            >
              <X size={13} />
            </button>
          </span>
        ))}
        <button
          onClick={() => onChange([...times, "12:00"])}
          className="inline-flex items-center gap-1 border border-dashed border-slate-500 px-2 py-1 font-mono text-xs uppercase tracking-wide text-slate-600 hover:border-slate-900 hover:text-slate-900"
        >
          <Plus size={12} /> Time
        </button>
      </div>
    </div>
  );
}

/** Every saved prescription as a course: progress per medicine and doses taken so far. */
function Courses() {
  const hydrated = useHydrated();
  const [records] = useStore("records");
  const [medicines, setMedicines] = useStore("medicines");
  const [doses] = useStore("doses");
  const saved = records.filter((r) => r.type === "prescription").sort((a, b) => b.createdAt - a.createdAt);

  function endEarly(rxId: string) {
    if (
      !confirm(
        "End this course early? Its reminders stop, and any leftover medicine is marked as not needed so you can return it.",
      )
    )
      return;
    setMedicines((prev) =>
      prev.map((m) => (m.prescriptionId === rxId && m.status === "active" ? { ...m, status: "not-needed" } : m)),
    );
  }

  return (
    <section aria-labelledby="courses" className="mt-10">
      <h2 id="courses" className="mb-3 border-b border-slate-900 pb-2 font-serif text-2xl font-semibold">
        Your prescriptions
      </h2>
      {!hydrated ? null : saved.length === 0 ? (
        <Empty icon={<ScrollText size={32} />} title="No prescriptions yet">
          Upload one above to start tracking it.
        </Empty>
      ) : (
        <div className="space-y-4">
          {saved.map((r) => {
            const meds = medicines.filter((m) => m.prescriptionId === r.id);
            const progress = courseProgress(meds, doses);
            const running = progress.some((p) => !p.finished);
            return (
              <article key={r.id} className="border-2 border-slate-900 bg-white">
                <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900 px-4 py-2">
                  <p className="font-mono text-xs uppercase tracking-wide text-slate-600">
                    Rx · {formatDate(r.issueDate)}
                    {r.issuer && ` · ${r.issuer}`}
                  </p>
                  {meds.length > 0 && (running ? <Badge tone="green">In progress</Badge> : <Badge>Completed</Badge>)}
                </header>
                <div className="px-4 py-3">
                  <p className="font-serif text-xl font-semibold">{r.notes || r.title}</p>
                  {progress.length > 0 ? (
                    <ul className="mt-2">
                      {progress.map(({ med, day, totalDays, scheduled, taken, finished }) => (
                        <li
                          key={med.id}
                          className="grid gap-1 border-t border-dashed border-slate-300 py-2.5 sm:grid-cols-[1fr_auto] sm:items-center sm:gap-4"
                        >
                          <div>
                            <p className="font-medium">
                              {med.name}{" "}
                              {med.strength && <span className="font-normal text-slate-500">{med.strength}</span>}
                            </p>
                            <p className="font-mono text-xs uppercase tracking-wide text-slate-600">
                              {med.times.length ? med.times.map(formatTime).join(" · ") : "As needed"}
                              {totalDays ? ` · day ${day} of ${totalDays}` : ""}
                              {med.status !== "active" && " · ended"}
                            </p>
                          </div>
                          {med.times.length > 0 && (
                            <div className="sm:w-48">
                              <div className="flex justify-between font-mono text-[11px] uppercase text-slate-600">
                                <span>Doses taken</span>
                                <span>
                                  {taken}/{scheduled}
                                </span>
                              </div>
                              <div className="mt-1 h-1.5 bg-slate-200">
                                <div
                                  className={cn("h-full", finished ? "bg-slate-500" : "bg-slate-900")}
                                  style={{ width: `${scheduled ? (taken / scheduled) * 100 : 0}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : r.extracted?.medicines.length ? (
                    <p className="mt-1 text-sm text-slate-600">{r.extracted.medicines.map((m) => m.name).join(", ")}</p>
                  ) : null}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link
                      href={`/records?open=${r.id}`}
                      className="inline-flex min-h-9 items-center border border-slate-900 px-3 font-mono text-xs uppercase tracking-wide hover:bg-slate-100"
                    >
                      View photo
                    </Link>
                    {running && meds.some((m) => m.status === "active") && (
                      <Button size="sm" variant="ghost" onClick={() => endEarly(r.id)}>
                        <Trash2 size={14} /> End course early
                      </Button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

const FIT_STYLE: Record<Fit["verdict"], { mark: string; label: string; cls: string }> = {
  treats: { mark: "✓", label: "Treats", cls: "border-teal-700 text-teal-800" },
  supports: { mark: "+", label: "Supports treatment", cls: "border-slate-500 text-slate-700" },
  unclear: { mark: "?", label: "Can't tell", cls: "border-amber-600 text-amber-800" },
  unusual: { mark: "!", label: "Unusual for", cls: "border-red-700 text-red-800" },
};

/** How this medicine relates to the written diagnosis. Advice, not a verdict on the doctor. */
function FitLine({ fit, diagnosis }: { fit: Fit; diagnosis?: string }) {
  const f = FIT_STYLE[fit.verdict];
  return (
    <p className={cn("border-l-2 pl-2 text-sm", f.cls)}>
      <span className="font-mono text-xs font-semibold uppercase tracking-wide">
        {f.mark} {f.label}
        {fit.verdict === "treats" || fit.verdict === "unusual" ? ` ${diagnosis?.toLowerCase() ?? "the diagnosis"}` : ""}
      </span>
      <span className="text-slate-700"> · {fit.reason}</span>
      {fit.verdict === "unusual" && (
        <span className="block text-xs text-slate-600">
          Doctors sometimes prescribe for another condition. Ask your doctor or pharmacist why this was given.
        </span>
      )}
    </p>
  );
}

type Tag = { status: FieldStatus | "you"; why?: string };

const FIELD_LABEL: Record<FieldKey, string> = {
  name: "Medicine",
  strength: "Strength",
  times: "Dose times",
  units: "Per dose",
  durationDays: "Days",
  instructions: "Instructions",
};

const TAG_STYLE: Record<Tag["status"], { label: string; cls: string }> = {
  confirmed: { label: "✓ read", cls: "text-teal-700" },
  corrected: { label: "✎ corrected", cls: "text-slate-900 font-semibold" },
  database: { label: "◆ database", cls: "text-slate-900" },
  ai: { label: "? AI guess", cls: "text-amber-700" },
  missing: { label: "✗ not read", cls: "text-red-700" },
  you: { label: "you", cls: "text-slate-500" },
};

/** Where a value came from: read and confirmed by MedCycle's rules, corrected, from the database, an AI guess, or missing. */
function FieldTag({ tag }: { tag?: Tag }) {
  if (!tag) return null;
  const t = TAG_STYLE[tag.status];
  return (
    <span title={tag.why} className={cn("font-mono text-[10px] uppercase tracking-wide", t.cls)}>
      {t.label}
    </span>
  );
}

function Small({
  label,
  value,
  onChange,
  type = "text",
  tag,
}: {
  label: string;
  value?: string;
  onChange: (v: string) => void;
  type?: string;
  tag?: Tag;
}) {
  return (
    <label className="block">
      <span className="flex items-center gap-1.5 text-xs text-slate-500">
        {label} <FieldTag tag={tag} />
      </span>
      <Input type={type} value={value ?? ""} onChange={(e) => onChange(e.target.value)} className="py-1.5" />
    </label>
  );
}

/** "Photograph the strip": reads the printed name, strength and ingredients when the handwriting can't be matched. */
function StripReader({ onRead }: { onRead: (d: PackData) => void }) {
  const [state, setState] = useState<"idle" | "reading" | "failed">("idle");
  return (
    <label className="inline-flex cursor-pointer items-center gap-1.5 border border-slate-900 px-2 py-1 text-xs font-medium hover:bg-slate-100">
      {state === "reading" ? <Loader2 size={13} className="animate-spin" /> : <Camera size={13} />}
      {state === "reading"
        ? "Reading the strip…"
        : state === "failed"
          ? "Couldn't read it. Try a sharper photo"
          : "Have the medicine? Photograph the strip"}
      <input
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        disabled={state === "reading"}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setState("reading");
          try {
            const d = await readPack(file);
            if (!d.name && !d.ingredients?.length) throw new Error("nothing read");
            onRead(d);
            setState("idle");
          } catch {
            setState("failed");
          }
        }}
      />
    </label>
  );
}
