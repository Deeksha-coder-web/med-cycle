"use client";

import Link from "next/link";
import { useState } from "react";
import { MapPin, Package, Pill, Recycle } from "lucide-react";
import { Badge, Button, Card, Field, Input, Notice, Select } from "./ui";
import { FORMS } from "./MedicineForm";
import { DISPOSAL_SOURCES } from "@/lib/disposal";
import { useHydrated, useStore } from "@/lib/store";
import type { MedForm, Medicine } from "@/lib/types";
import { expiryState, formatDate, normaliseExpiry } from "@/lib/utils";

type Storage = "as-directed" | "heat-or-cold" | "damp" | "unknown";
type Condition = "sealed" | "opened" | "damaged" | "unknown";
type Check = {
  name: string;
  form: MedForm;
  expiry?: string;
  storage: Storage;
  condition: Condition;
  cleanCarton: boolean;
};

export function BeforeExpiry({ focus }: { focus?: string }) {
  const hydrated = useHydrated();
  const [medicines] = useStore("medicines");
  if (!hydrated) return null;
  const available = medicines.filter((medicine) => medicine.status !== "disposed");
  const focused = available.find((medicine) => medicine.id === focus);
  return <ReuseForm medicines={available} initial={focused} />;
}

function ReuseForm({ medicines, initial }: { medicines: Medicine[]; initial?: Medicine }) {
  const [choice, setChoice] = useState(initial?.id ?? (medicines.length ? "" : "manual"));
  const medicine = medicines.find((entry) => entry.id === choice);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Card>
        <div className="mb-4 flex items-center gap-3">
          <span className="rounded-full bg-violet-100 p-2 text-violet-800"><Pill size={20} aria-hidden /></span>
          <h2 className="text-xl font-semibold">Which medicine?</h2>
        </div>
        <Field label="Choose from your Med Kit or enter a name">
          <Select value={choice} onChange={(event) => setChoice(event.target.value)}>
            <option value="">Select a medicine</option>
            {medicines.map((entry) => (
              <option key={entry.id} value={entry.id}>{[entry.name, entry.strength, entry.form].filter(Boolean).join(" · ")}</option>
            ))}
            <option value="manual">Enter medicine manually</option>
          </Select>
        </Field>
      </Card>
      {(medicine || choice === "manual") && <PackCheck key={choice} medicine={medicine} />}
    </div>
  );
}

function PackCheck({ medicine }: { medicine?: Medicine }) {
  const [expiryUnknown, setExpiryUnknown] = useState(false);
  const [result, setResult] = useState<Check>();
  const [error, setError] = useState("");

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const fields = new FormData(event.currentTarget);
    const name = medicine?.name ?? String(fields.get("name") ?? "").trim();
    const expiry = expiryUnknown ? undefined : normaliseExpiry(String(fields.get("expiry") ?? ""));
    if (!name || (!expiryUnknown && !expiry)) {
      setError(!name ? "Enter the medicine name as printed." : "Enter a valid expiry, such as 08/2027, or choose Expiry unreadable.");
      return;
    }
    setResult({
      name,
      form: medicine?.form ?? fields.get("form") as MedForm,
      expiry,
      storage: fields.get("storage") as Storage,
      condition: fields.get("condition") as Condition,
      cleanCarton: fields.has("carton"),
    });
  }

  return (
    <>
      <Card>
        <form className="space-y-4" onSubmit={submit} onChange={() => { setResult(undefined); setError(""); }}>
          <h2 className="text-xl font-semibold">Check the pack</h2>
          {!medicine && <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Medicine name"><Input name="name" required placeholder="e.g. Dexorange syrup" /></Field>
            <Field label="Form">
              <Select name="form" defaultValue="other">
                <option value="other">Other / unsure</option>
                {FORMS.filter((form) => form !== "other").map((form) => <option key={form} value={form}>{form}</option>)}
              </Select>
            </Field>
          </div>}
          <Field label="Printed expiry" hint="A month and year (MM/YYYY) are enough. Check the original pack.">
            <Input name="expiry" defaultValue={medicine?.expiry} placeholder="MM/YYYY" disabled={expiryUnknown} required={!expiryUnknown} />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={expiryUnknown} onChange={(event) => setExpiryUnknown(event.target.checked)} />
            Expiry unreadable or unknown
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="How was it stored?">
              <Select name="storage" defaultValue="" required>
                <option value="" disabled>Choose storage conditions</option>
                <option value="as-directed">As directed on the label</option>
                <option value="heat-or-cold">Exposed to heat, sunlight or wrong temperature</option>
                <option value="damp">Exposed to moisture</option>
                <option value="unknown">Storage unknown</option>
              </Select>
            </Field>
            <Field label="Pack condition">
              <Select name="condition" defaultValue="" required>
                <option value="" disabled>Choose pack condition</option>
                <option value="sealed">Sealed and intact</option>
                <option value="opened">Opened and intact</option>
                <option value="damaged">Damaged, leaking or visibly changed</option>
                <option value="unknown">Condition unknown</option>
              </Select>
            </Field>
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="carton" className="mt-1" />
            <span>I have a separate, clean and dry outer cardboard box that never touched the medicine.</span>
          </label>
          {error && <Notice tone="red">{error}</Notice>}
          <Button type="submit">Check reuse and return options</Button>
        </form>
      </Card>
      {result && <Options check={result} medicineId={medicine?.id} />}
    </>
  );
}

function Options({ check, medicineId }: { check: Check; medicineId?: string }) {
  const expiry = expiryState(check.expiry);
  const expired = expiry === "expired";
  const unsuitable = check.storage !== "as-directed" || check.condition === "damaged" || check.condition === "unknown";
  const needsStaff = check.condition === "damaged" || ["syrup", "drops", "injection", "inhaler", "other"].includes(check.form);
  const returnUrl = medicineId
    ? `/disposal?tab=return&med=${encodeURIComponent(medicineId)}`
    : "/disposal?tab=points";

  return (
    <section aria-label="Reuse and return results" aria-live="polite" className="space-y-4">
      <Card className="soft-card--mint">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-semibold">{check.name}</h2>
          <Badge tone={expired || unsuitable || expiry === "unknown" ? "amber" : "green"}>
            {expired ? `Expired ${formatDate(check.expiry)}` : expiry === "unknown" ? "Expiry unknown" : `In date until ${formatDate(check.expiry)}`}
          </Badge>
        </div>
        <p className="mt-3 font-semibold">No verified household reuse for the medicine</p>
        <p className="mt-1 text-sm text-slate-700">
          {expired
            ? "Return the expired medicine. Keep it out of compost, soil and water."
            : unsuitable || expiry === "unknown" || check.condition === "opened"
              ? "Storage, expiry or the opened pack may affect its suitability. Ask a pharmacist before using it and return it if unwanted."
              : "If this medicine is unused and you no longer need it, take it to an authorized collection point."}
        </p>
        {/\bdexorange\b/i.test(check.name) && (
          <p className="mt-2 text-sm text-slate-700">Dexorange syrup has no verified plant spray or compost use. Keep the syrup in its bottle for return.</p>
        )}
      </Card>
      <Card>
        <h3 className="flex items-center gap-2 font-semibold"><MapPin size={18} aria-hidden /> Return the medicine</h3>
        <p className="my-2 text-sm text-slate-600">
          {needsStaff
            ? "Check with a staffed collection point or pharmacist about acceptance and handling before dropping this off."
            : "Keep it in the original pack. Use a MedBox or collection point that accepts this medicine."}
        </p>
        <Link href={needsStaff ? "/disposal?tab=points" : returnUrl} className="font-semibold text-teal-800 underline">
          {needsStaff ? "Find a collection point" : "Find a MedBox or start a return"}
        </Link>
      </Card>
      {check.cleanCarton && <Card className="soft-card--lavender">
        <h3 className="flex items-center gap-2 font-semibold"><Package size={18} aria-hidden /> Separate cardboard box</h3>
        <ul className="mt-2 space-y-2 text-sm text-slate-700">
          {expired && <li>Reuse the clean outer box as a divider for stationery. Remove any personal labels first.</li>}
          <li className="flex items-start gap-2"><Recycle size={16} className="shrink-0" aria-hidden /> Recycle the clean outer box if your local collector accepts cardboard.</li>
        </ul>
      </Card>}
      <a href={DISPOSAL_SOURCES[0].url} target="_blank" rel="noreferrer" className="text-sm text-teal-800 underline">
        {DISPOSAL_SOURCES[0].label}
      </a>
    </section>
  );
}
