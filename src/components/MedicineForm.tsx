"use client";

import { useState } from "react";
import { Loader2, Plus, ScanBarcode, Sparkles, X } from "lucide-react";
import { BarcodeScanner } from "./BarcodeScanner";
import { IngredientEditor, useSafety, WarningList } from "./Safety";
import { PhotoInput } from "./PhotoInput";
import { Button, Field, Input, Notice, Select, Textarea } from "./ui";
import { readPack } from "@/lib/api";
import { lookupIngredients } from "@/lib/drugs";
import { parseGs1 } from "@/lib/gs1";
import { useStore } from "@/lib/store";
import type { MedCategory, MedForm, Medicine, PackData } from "@/lib/types";
import { normaliseExpiry, toForm, uid } from "@/lib/utils";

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
}: {
  initial: Medicine;
  onSave: (m: Medicine) => void;
  onCancel: () => void;
}) {
  const [m, setM] = useState<Medicine>(initial);
  const [barcodes, setBarcodes] = useStore("barcodes");
  const [mode, setMode] = useState<"none" | "scan">("none");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "teal" | "amber" | "red"; text: string } | null>(null);
  const isNew = !initial.name;

  const update = (patch: Partial<Medicine>) => setM((prev) => ({ ...prev, ...patch }));
  const warnings = useSafety(m.ingredients, m.id);

  /** Built-in list first; otherwise whatever the pack photo showed. */
  function ingredientsFor(name: string, strength?: string, fromPack?: PackData["ingredients"]): Partial<Medicine> {
    const local = lookupIngredients(name, strength);
    if (local) return { ingredients: local, ingredientsSource: "database" };
    if (fromPack?.length) return { ingredients: fromPack, ingredientsSource: "ai" };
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
        ...ingredientsFor(known.name ?? "", known.strength, known.ingredients),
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
      const d = await readPack(file);
      if (!d.name)
        throw new Error("Couldn't find a medicine name in that photo. Try a clearer shot of the front of the pack.");
      update({
        name: d.name,
        strength: d.strength || m.strength,
        form: toForm(d.form),
        category: (CATEGORIES.some((c) => c.value === d.category) ? d.category : "general") as MedCategory,
        batch: d.batch || m.batch,
        expiry: normaliseExpiry(d.expiry) ?? m.expiry,
        source: m.source === "barcode" ? "barcode" : "photo",
        ...ingredientsFor(d.name, d.strength, d.ingredients),
      });
      setMsg({
        tone: "teal",
        text: `Read "${d.name}"${d.expiry ? `, expiry ${d.expiry}` : ""}. Check the details below before saving.`,
      });
    } catch (e) {
      setMsg({ tone: "red", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!m.name.trim()) return;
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
            <Sparkles size={16} className="text-teal-700" /> Or read a photo of the strip or box with AI:
          </div>
          <PhotoInput onPick={onPhoto} disabled={busy} label="Read pack photo" />
          {busy && (
            <p className="flex items-center gap-2 text-sm text-slate-600">
              <Loader2 size={16} className="animate-spin" /> Reading the pack…
            </p>
          )}
        </div>
      )}
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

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
        <Field label="Type">
          <Select value={m.category} onChange={(e) => update({ category: e.target.value as MedCategory })}>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Expiry date"
          hint='If the pack only says a month (e.g. "08/2027"), pick the last day of that month.'
        >
          <Input type="date" value={m.expiry ?? ""} onChange={(e) => update({ expiry: e.target.value || undefined })} />
        </Field>
        <Field label="Quantity left">
          <Input
            type="number"
            min={0}
            value={m.quantity ?? ""}
            onChange={(e) => update({ quantity: e.target.value === "" ? undefined : Number(e.target.value) })}
            placeholder="e.g. 10"
          />
        </Field>
        <Field label="Tablets per dose" hint="Used to add up your daily intake.">
          <Input
            type="number"
            min={0.5}
            step={0.5}
            value={m.unitsPerDose ?? 1}
            onChange={(e) => update({ unitsPerDose: Number(e.target.value) || 1 })}
          />
        </Field>
      </div>

      <div className="space-y-3 rounded-sm p-3 ring-1 ring-slate-200">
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
      </div>

      <div>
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
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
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
      </div>
      <Field label="Instructions">
        <Textarea
          rows={2}
          value={m.instructions ?? ""}
          onChange={(e) => update({ instructions: e.target.value })}
          placeholder="e.g. After food"
        />
      </Field>
      <Field label="Batch number">
        <Input value={m.batch ?? ""} onChange={(e) => update({ batch: e.target.value })} />
      </Field>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit">{isNew ? "Add medicine" : "Save changes"}</Button>
      </div>
    </form>
  );
}
