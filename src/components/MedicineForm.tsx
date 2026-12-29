"use client";

import { useEffect, useState } from "react";
import { Loader2, Plus, ScanBarcode, Sparkles, X } from "lucide-react";
import { BarcodeScanner } from "./BarcodeScanner";
import { IngredientEditor, useSafety, WarningList } from "./Safety";
import { PhotoInput } from "./PhotoInput";
import { Button, Field, Input, Notice, Select, Textarea } from "./ui";
import { scanPack } from "@/lib/scanPack";
import { lookupIngredients } from "@/lib/drugs";
import { parseGs1 } from "@/lib/gs1";
import { loadFile, saveFile } from "@/lib/files";
import { useStore } from "@/lib/store";
import type { MedCategory, MedForm, Medicine, PackData } from "@/lib/types";
import { toForm, uid } from "@/lib/utils";

export const FORMS: MedForm[] = ["tablet", "capsule", "syrup", "drops", "cream", "inhaler", "injection", "other"];
export const CATEGORIES: { value: MedCategory; label: string }[] = [
  { value: "general", label: "General" },
  { value: "painkiller", label: "Painkiller / fever" },
  { value: "antibiotic", label: "Antibiotic" },
  { value: "chronic", label: "Long-term (e.g. asthma, thyroid)" },
  { value: "controlled", label: "Controlled / habit-forming" },
  { value: "supplement", label: "Vitamin / supplement" },
  { value: "other", label: "Other" },
];

export function emptyMedicine(): Medicine {
  return {
    id: uid(),
    name: "",
    form: "tablet",
    category: "general",
    times: [],
    status: "active",
    source: "manual",
    addedAt: Date.now(),
  };
}

export function MedicineForm({
  initial,
  onSave,
  onCancel,
  scanOnly = false,
}: {
  initial: Medicine;
  onSave: (m: Medicine) => void;
  onCancel: () => void;
  /** Pack scanning is intentionally a catalogue entry, not a prescription schedule. */
  scanOnly?: boolean;
}) {
  const [m, setM] = useState<Medicine>(initial);
  const [barcodes, setBarcodes] = useStore("barcodes");
  const [mode, setMode] = useState<"none" | "scan">("none");
  const [busy, setBusy] = useState(false);
  const [packScan, setPackScan] = useState<PackData | null>(initial.packScan ?? null);
  const [readingLocally, setReadingLocally] = useState(false);
  const [packPreview, setPackPreview] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ tone: "teal" | "amber" | "red"; text: string } | null>(null);
  const isNew = !initial.name;

  const update = (patch: Partial<Medicine>) => setM((prev) => ({ ...prev, ...patch }));
  const warnings = useSafety(m.ingredients, m.id);
  useEffect(() => {
    if (!initial.packImageKey) return;
    void loadFile(initial.packImageKey).then((photo) => {
      if (photo) setPackPreview(URL.createObjectURL(photo));
    });
  }, [initial.packImageKey]);
  useEffect(() => () => { if (packPreview) URL.revokeObjectURL(packPreview); }, [packPreview]);

  /** Curated on-device reference list. Photo/model ingredients never become saved facts. */
  function ingredientsFor(name: string, strength?: string): Partial<Medicine> {
    const local = lookupIngredients(name, strength);
    if (local) return { ingredients: local, ingredientsSource: "database" };
    return {};
  }

  function autoLookup() {
    if (m.ingredients?.length || !m.name.trim()) return;
    const local = lookupIngredients(m.name, m.strength);
    if (local) update({ ingredients: local, ingredientsSource: "database" });
  }

  function onScan(code: string) {
    setMode("none");
    const gs1 = parseGs1(code);
    const key = gs1?.gtin ?? code;
    const known = barcodes[key];
    update({
      barcode: key,
      source: "barcode",
      ...(gs1?.expiry && { expiry: gs1.expiry }),
      ...(gs1?.batch && { batch: gs1.batch }),
      ...(known && {
        name: known.name ?? "",
        strength: known.strength,
        form: toForm(known.form),
        category: (known.category as MedCategory) ?? "general",
        ...ingredientsFor(known.name ?? "", known.strength),
      }),
    });
    setMsg(
      known
        ? { tone: "teal", text: `Recognised ${known.name} from an earlier scan.` }
        : gs1?.expiry
          ? {
              tone: "teal",
              text: 'Read the expiry date and batch from the barcode. Type the medicine name, or use "Read pack photo".',
            }
          : {
              tone: "amber",
              text: "Barcode saved. It doesn't include the medicine name, so type it once and MedCycle will remember it next time.",
            },
    );
  }

  async function onPhoto(file: File) {
    setBusy(true);
    setMsg(null);
    try {
      const photoKey = `pack-${uid()}`;
      setPackPreview(URL.createObjectURL(file));
      const { data: d, usedOcr } = await scanPack(file, () => setReadingLocally(true));
      await saveFile(photoKey, file);
      setPackScan(d);
      update({
        name: d.name ?? "",
        strength: d.strength || undefined,
        form: d.form ? toForm(d.form) : "other",
        batch: d.batch || undefined,
        expiry: d.expiry || undefined,
        manufacturer: d.manufacturer || undefined,
        packagingMaterial: d.packagingMaterial || undefined,
        ingredients: d.ingredients?.length ? d.ingredients : undefined,
        ingredientsSource: d.ingredients?.length ? "local-catalogue" : undefined,
        source: m.source === "barcode" ? "barcode" : "photo",
        packImageKey: photoKey,
        packScan: d,
      });
      setMsg({
        tone: d.databaseMatch?.status === "verified-database-match" ? "teal" : "amber",
        text: usedOcr
          ? "Gemini was unavailable. Review the device scan and enter or confirm the printed details."
          : d.name ? "Check the scanned details against the pack before saving." : "The name was unclear. Enter it from the pack before saving.",
      });
    } catch (e) {
      setMsg({ tone: "red", text: (e as Error).message });
    } finally {
      setBusy(false);
      setReadingLocally(false);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !m.name.trim()) return;
    if (m.barcode) {
      setBarcodes((prev) => ({
        ...prev,
        [m.barcode!]: {
          name: m.name,
          strength: m.strength,
          form: m.form,
          category: m.category,
          ingredients: m.ingredients,
        },
      }));
    }
    onSave({ ...m, name: m.name.trim(), times: [...m.times].sort() });
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {isNew && (
        <div className="space-y-3 rounded-sm bg-slate-50 p-3">
          <p className="text-sm font-medium text-slate-700">Fill in automatically</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={() => setMode(mode === "scan" ? "none" : "scan")}>
              <ScanBarcode size={16} /> {mode === "scan" ? "Close scanner" : "Scan barcode"}
            </Button>
          </div>
          {mode === "scan" && <BarcodeScanner onScan={onScan} />}
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <Sparkles size={16} className="text-teal-700" /> Gemini reads the text printed on the strip or box.
          </div>
          <PhotoInput onPick={onPhoto} disabled={busy} label="Take pack photo" />
          <p className="text-xs text-slate-500">Taking or uploading a photo here sends it to Google Gemini for transcription.</p>
          {busy && (
            <p className="flex items-center gap-2 text-sm text-slate-600">
              <Loader2 size={16} className="animate-spin" /> {readingLocally ? "Reading on this device…" : "Reading with Gemini…"}
            </p>
          )}
        </div>
      )}
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      {(packPreview || packScan) && <section className="space-y-2 rounded-xl bg-slate-50 p-3" aria-label="Pack scan">
        {packPreview && <div className={busy ? "scan-frame" : ""}>
          {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
          <img src={packPreview} alt="Original medicine package" className="max-h-48 w-full object-contain" />
          {busy && <span className="scan-beam" aria-hidden="true" />}
        </div>}
        {packScan && !busy && <details className="text-sm">
          <summary className="cursor-pointer font-medium">Scan text and references</summary>
          {packScan.expiryAsRead && <p className="mt-2">Printed expiry: {packScan.expiryAsRead}</p>}
          {packScan.compositionAsPrinted && <p className="mt-2 whitespace-pre-wrap">{packScan.compositionAsPrinted}</p>}
          <p className="mt-2 whitespace-pre-wrap">{packScan.ocrText || packScan.transcription || "No additional text was read."}</p>
          {packScan.databaseMatch && <p className="mt-2">{packScan.databaseMatch.reason}</p>}
          {packScan.ingredients?.length ? <p className="mt-2">Catalogue ingredients: {packScan.ingredients.map((ingredient) => ingredient.name).join(", ")}</p> : null}
          {packScan.sourceReferences?.map((source) => <a key={source.url} href={source.url} target="_blank" rel="noreferrer" className="mt-2 block underline">{source.label}</a>)}
        </details>}
      </section>}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Medicine name *">
          <Input
            required
            value={m.name}
            onChange={(e) => update({ name: e.target.value })}
            onBlur={autoLookup}
            placeholder="e.g. Dolo 650"
          />
        </Field>
        <Field label="Strength">
          <Input
            value={m.strength ?? ""}
            onChange={(e) => update({ strength: e.target.value })}
            placeholder="e.g. 650 mg"
          />
        </Field>
        <Field label="Form">
          <Select value={m.form} onChange={(e) => update({ form: e.target.value as MedForm })}>
            {FORMS.map((f) => (
              <option key={f} value={f}>
                {f[0].toUpperCase() + f.slice(1)}
              </option>
            ))}
          </Select>
        </Field>
        {!scanOnly && <Field label="Type">
          <Select value={m.category} onChange={(e) => update({ category: e.target.value as MedCategory })}>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>}
        <Field
          label="Expiry date"
          hint='If the pack only says a month (e.g. "08/2027"), pick the last day of that month.'
        >
          <Input type="date" value={m.expiry ?? ""} onChange={(e) => update({ expiry: e.target.value || undefined })} />
        </Field>
        <Field label="Manufacturer">
          <Input value={m.manufacturer ?? ""} onChange={(e) => update({ manufacturer: e.target.value || undefined })} />
        </Field>
        {!scanOnly && <Field label="Packaging material" hint="Unknown by default. Recycling acceptance depends on your local collector.">
          <Select value={m.packagingMaterial ?? "unknown"} onChange={(e) => update({ packagingMaterial: e.target.value as Medicine["packagingMaterial"] })}>
            <option value="unknown">Unknown / not checked</option>
            <option value="aluminium-blister">Aluminium blister</option>
            <option value="plastic-blister">Plastic blister</option>
            <option value="glass-bottle">Glass bottle</option>
            <option value="plastic-container">Plastic container</option>
            <option value="cardboard-box">Cardboard box</option>
            <option value="paper-leaflet">Paper leaflet</option>
            <option value="other">Other</option>
          </Select>
        </Field>}
        {!scanOnly && <Field label="Quantity left">
          <Input
            type="number"
            min={0}
            value={m.quantity ?? ""}
            onChange={(e) => update({ quantity: e.target.value === "" ? undefined : Number(e.target.value) })}
            placeholder="e.g. 10"
          />
        </Field>}
        {!scanOnly && <Field label="Tablets per dose" hint="Used to add up your daily intake.">
          <Input
            type="number"
            min={0.5}
            step={0.5}
            value={m.unitsPerDose ?? 1}
            onChange={(e) => update({ unitsPerDose: Number(e.target.value) || 1 })}
          />
        </Field>}
      </div>

      {!scanOnly && <div className="space-y-3 rounded-sm p-3 ring-1 ring-slate-200">
        <div>
          <p className="text-sm font-medium text-slate-700">What&apos;s in it</p>
          <p className="mb-2 text-xs text-slate-500">
            Active ingredients per tablet. MedCycle uses them to catch allergies, double doses and daily limits.
          </p>
          <IngredientEditor
            name={m.name}
            strength={m.strength}
            ingredients={m.ingredients}
            source={m.ingredientsSource}
            onChange={(ingredients, ingredientsSource) => update({ ingredients, ingredientsSource })}
          />
        </div>
        <WarningList warnings={warnings} />
      </div>}

      {!scanOnly && <div>
        <p className="mb-1 text-sm font-medium text-slate-700">Dose times</p>
        <p className="mb-2 text-xs text-slate-500">Leave empty if you only take it when needed (SOS).</p>
        <div className="flex flex-wrap items-center gap-2">
          {m.times.map((t, i) => (
            <span key={i} className="flex items-center gap-1 rounded-sm bg-teal-50 py-1 pl-2 pr-1 ring-1 ring-teal-200">
              <input
                type="time"
                value={t}
                onChange={(e) => update({ times: m.times.map((x, j) => (j === i ? e.target.value : x)) })}
                className="bg-transparent text-sm"
                aria-label={`Dose time ${i + 1}`}
              />
              <button
                type="button"
                onClick={() => update({ times: m.times.filter((_, j) => j !== i) })}
                className="rounded p-0.5 text-slate-500 hover:bg-teal-100"
                aria-label="Remove time"
              >
                <X size={14} />
              </button>
            </span>
          ))}
          <Button type="button" size="sm" variant="secondary" onClick={() => update({ times: [...m.times, "09:00"] })}>
            <Plus size={14} /> Add time
          </Button>
        </div>
      </div>}

      {!scanOnly && <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Start date">
          <Input
            type="date"
            value={m.startDate ?? ""}
            onChange={(e) => update({ startDate: e.target.value || undefined })}
          />
        </Field>
        <Field label="End date" hint="The last day of the course, if there is one.">
          <Input
            type="date"
            value={m.endDate ?? ""}
            onChange={(e) => update({ endDate: e.target.value || undefined })}
          />
        </Field>
      </div>}
      {!scanOnly && <Field label="Instructions">
        <Textarea
          rows={2}
          value={m.instructions ?? ""}
          onChange={(e) => update({ instructions: e.target.value })}
          placeholder="e.g. After food"
        />
      </Field>}
      <Field label="Batch number">
        <Input value={m.batch ?? ""} onChange={(e) => update({ batch: e.target.value })} />
      </Field>

      {m.packagingMaterial && m.packagingMaterial !== "unknown" && <p className="text-xs text-amber-800">Material identified by user. MedCycle has not verified whether your local recycling program accepts it; check with the local collector.</p>}
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>{scanOnly ? "Save to med kit" : isNew ? "Add medicine" : "Save changes"}</Button>
      </div>
    </form>
  );
}
