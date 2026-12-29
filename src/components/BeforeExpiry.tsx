"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { FlaskConical, Loader2, MapPin, Package, Pill, Recycle } from "lucide-react";
import { Badge, Button, Card, Field, Input, Notice, Select, Textarea } from "./ui";
import { FORMS } from "./MedicineForm";
import { DISPOSAL_SOURCES } from "@/lib/disposal";
import type { ReuseAssessment } from "@/lib/reuseAssessment";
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
          <span className="rounded-full bg-violet-100 p-2 text-violet-800">
            <Pill size={20} aria-hidden />
          </span>
          <h2 className="text-xl font-semibold">Which medicine?</h2>
        </div>
        <Field label="Choose from your Med Kit or enter a name">
          <Select value={choice} onChange={(event) => setChoice(event.target.value)}>
            <option value="">Select a medicine</option>
            {medicines.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {[entry.name, entry.strength, entry.form].filter(Boolean).join(" · ")}
              </option>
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
  const formId = useId();
  const [result, setResult] = useState<Check>();
  const [error, setError] = useState("");
  const [expiryWarning, setExpiryWarning] = useState("");

  const [assessment, setAssessment] = useState<ReuseAssessment>();
  const [researchError, setResearchError] = useState("");
  const [loading, setLoading] = useState(false);
  const request = useRef<AbortController | null>(null);
  const results = useRef<HTMLElement>(null);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!result || !results.current) return;
    results.current.focus({ preventScroll: true });
    results.current.scrollIntoView({ block: "start" });
  }, [result]);

  function clearResults() {
    request.current?.abort();
    request.current = null;
    setResult(undefined);
    setAssessment(undefined);
    setResearchError("");
    setError("");
    setExpiryWarning("");
    setLoading(false);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearResults();
    const fields = new FormData(event.currentTarget);
    const name = medicine?.name ?? String(fields.get("name") ?? "").trim();
    const printedExpiry = String(fields.get("expiry") ?? "").trim();
    const expiry = normaliseExpiry(printedExpiry);
    if (!name) {
      setError("Enter the medicine name as printed.");
      return;
    }
    if (printedExpiry && !expiry)
      setExpiryWarning("The expiry format was unclear, so this check used an unknown expiry.");
    const check: Check = {
      name,
      form: medicine?.form ?? (fields.get("form") as MedForm),
      expiry,
      storage: fields.get("storage") as Storage,
      condition: fields.get("condition") as Condition,
      cleanCarton: fields.has("carton"),
    };
    setResult(check);
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    const deadline = window.setTimeout(() => {
      if (request.current !== controller) return;
      controller.abort();
      request.current = null;
      setResearchError("Gemini took too long to answer. You can retry below.");
      setLoading(false);
    }, 35_000);
    try {
      const response = await fetch("/api/reuse-research", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: check.name,
          form: check.form,
          strength: medicine?.strength,
          labelIngredients: String(fields.get("labelIngredients") ?? "").trim(),
          expiry: check.expiry,
          storage: check.storage,
          condition: check.condition,
        }),
        signal: controller.signal,
      });
      const data = await response.json().catch(() => null);
      if (controller.signal.aborted) return;
      if (!response.ok || !data?.assessment) {
        setResearchError(data?.error || "Gemini could not complete the reuse check. Try again.");
        return;
      }
      setAssessment(data.assessment);
    } catch {
      if (!controller.signal.aborted)
        setResearchError("The Gemini request did not finish. Check your connection and try again.");
    } finally {
      window.clearTimeout(deadline);
      if (!controller.signal.aborted) {
        request.current = null;
        setLoading(false);
      }
    }
  }

  return (
    <>
      <Card>
        <form id={formId} className="space-y-4" onSubmit={submit} onChange={clearResults}>
          <h2 className="text-xl font-semibold">{medicine ? `Check ${medicine.name}` : "Check a medicine"}</h2>
          <p className="text-sm text-slate-600">Gemini can start with the name. Add the pack details you know.</p>
          {!medicine && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Medicine name">
                <Input name="name" required placeholder="e.g. Dexorange syrup" />
              </Field>
              <Field label="Form">
                <Select name="form" defaultValue="other">
                  <option value="other">Other / unsure</option>
                  {FORMS.filter((form) => form !== "other").map((form) => (
                    <option key={form} value={form}>
                      {form}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          )}
          {error && <Notice tone="red">{error}</Notice>}
          <Button type="submit" disabled={loading} aria-controls={result ? `${formId}-results` : undefined}>
            {loading ? (
              <Loader2 size={16} className="animate-spin" aria-hidden />
            ) : (
              <FlaskConical size={16} aria-hidden />
            )}
            {loading ? "Asking Gemini…" : "Check reuse with Gemini"}
          </Button>
          <p className="text-xs text-slate-600">This sends the medicine name and pack details you enter to Gemini.</p>
          <details className="space-y-4 rounded-xl border border-slate-200 p-3">
            <summary className="cursor-pointer text-sm font-medium text-slate-800">
              Add expiry, storage or printed ingredients
            </summary>
            <Field
              label="Printed expiry (optional)"
              hint="A month and year (MM/YYYY) are enough. Leave blank if unreadable."
            >
              <Input name="expiry" defaultValue={medicine?.expiry} placeholder="MM/YYYY" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="How was it stored?">
                <Select name="storage" defaultValue="unknown">
                  <option value="unknown">Storage unknown</option>
                  <option value="as-directed">As directed on the label</option>
                  <option value="heat-or-cold">Exposed to heat, sunlight or wrong temperature</option>
                  <option value="damp">Exposed to moisture</option>
                </Select>
              </Field>
              <Field label="Pack condition">
                <Select name="condition" defaultValue="unknown">
                  <option value="unknown">Condition unknown</option>
                  <option value="sealed">Sealed and intact</option>
                  <option value="opened">Opened and intact</option>
                  <option value="damaged">Damaged, leaking or visibly changed</option>
                </Select>
              </Field>
            </div>
            <Field
              label="Ingredients printed on the pack (optional)"
              hint="Enter the composition from the label if you have it. Gemini will flag estimates when the label is missing."
            >
              <Textarea
                name="labelIngredients"
                rows={2}
                maxLength={700}
                defaultValue={medicine?.packScan?.compositionAsPrinted}
              />
            </Field>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="carton" className="mt-1" />
              <span>I have a separate, clean and dry outer cardboard box that never touched the medicine.</span>
            </label>
          </details>
        </form>
      </Card>
      {result && (
        <section
          ref={results}
          id={`${formId}-results`}
          tabIndex={-1}
          aria-label="Gemini results"
          className="scroll-mt-24 space-y-3 focus:outline-none"
        >
          {loading && (
            <Card>
              <p role="status" className="flex items-center gap-2 text-sm text-slate-700">
                <Loader2 size={17} className="animate-spin" aria-hidden /> Checking {result.name} with Gemini…
              </p>
            </Card>
          )}
          {expiryWarning && <Notice tone="amber">{expiryWarning}</Notice>}
          {researchError && (
            <Card className="space-y-3">
              <Notice tone="red">{researchError}</Notice>
              <Button type="submit" form={formId} variant="secondary">
                Retry Gemini
              </Button>
            </Card>
          )}
          {assessment && <ChemistryResults name={result.name} assessment={assessment} />}
        </section>
      )}
      {result && <Options check={result} medicineId={medicine?.id} />}
    </>
  );
}

function ChemistryResults({ name, assessment }: { name: string; assessment: ReuseAssessment }) {
  return (
    <section aria-label="Gemini household reuse results" aria-live="polite" className="space-y-4">
      <Card className="soft-card--lavender">
        <h2 className="flex items-center gap-2 text-xl font-semibold">
          <FlaskConical size={19} aria-hidden /> Gemini results for {name}
        </h2>
        <p className="mt-2 text-sm text-slate-700">
          Household reuse ideas based on the medicine&apos;s ingredients. Check the pack return guidance below before reusing.
        </p>
        {assessment.applications.length ? (
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {assessment.applications.map(({ title, ingredient, context, limitation }) => (
              <li key={`${ingredient}:${title}`} className="rounded-xl border border-slate-200 bg-white p-3 text-sm">
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-1 text-slate-600">{ingredient}</p>
                <p className="mt-2">{context}</p>
                <p className="mt-2 text-slate-600">{limitation}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm">
            Gemini did not find a safe household reuse idea for this entry. Adding the printed composition can help
            distinguish similar products.
          </p>
        )}
      </Card>
      <Card>
        <h3 className="font-semibold">Ingredients &amp; everyday properties</h3>
        <p className="mt-2 text-sm text-slate-700">
          {assessment.compositionBasis === "printed-label"
            ? "Gemini interpreted the label text you entered."
            : "Gemini estimated the composition from the product name. Confirm it against your pack."}
        </p>
        {assessment.ingredients.length ? (
          <dl className="mt-3 space-y-2 text-sm">
            {assessment.ingredients.map(({ ingredient, chemistry }) => (
              <div key={ingredient}>
                <dt className="font-semibold">{ingredient}</dt>
                <dd>{chemistry}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="mt-3 text-sm">
            Gemini could not identify the composition. Enter the ingredients exactly as printed and try again.
          </p>
        )}
        {assessment.packAssessment && <p className="mt-3 text-sm text-slate-700">{assessment.packAssessment}</p>}
      </Card>
    </section>
  );
}

function Options({ check, medicineId }: { check: Check; medicineId?: string }) {
  const expiry = expiryState(check.expiry);
  const expired = expiry === "expired";
  const unsuitable = check.storage !== "as-directed" || check.condition === "damaged" || check.condition === "unknown";
  const needsStaff =
    check.condition === "damaged" || ["syrup", "drops", "injection", "inhaler", "other"].includes(check.form);
  const returnUrl = medicineId ? `/disposal?tab=return&med=${encodeURIComponent(medicineId)}` : "/disposal?tab=points";

  return (
    <section aria-label="Reuse and return results" aria-live="polite" className="space-y-4">
      <Card className="soft-card--mint">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-semibold">{check.name}</h2>
          <Badge tone={expired || unsuitable || expiry === "unknown" ? "amber" : "green"}>
            {expired
              ? `Expired ${formatDate(check.expiry)}`
              : expiry === "unknown"
                ? "Expiry unknown"
                : `In date until ${formatDate(check.expiry)}`}
          </Badge>
        </div>
        <p className="mt-3 font-semibold">Recommended handling for this pack</p>
        <p className="mt-1 text-sm text-slate-700">
          {expired
            ? "Return the expired medicine. Keep it out of compost, soil and water."
            : unsuitable || expiry === "unknown" || check.condition === "opened"
              ? "Storage, expiry or the opened pack may affect its suitability. Ask a pharmacist before using it and return it if unwanted."
              : "If this medicine is unused and you no longer need it, take it to an authorized collection point."}
        </p>
      </Card>
      <Card>
        <h3 className="flex items-center gap-2 font-semibold">
          <MapPin size={18} aria-hidden /> Return the medicine
        </h3>
        <p className="my-2 text-sm text-slate-600">
          {needsStaff
            ? "Check with a staffed collection point or pharmacist about acceptance and handling before dropping this off."
            : "Keep it in the original pack. Use a MedBox or collection point that accepts this medicine."}
        </p>
        <Link href={needsStaff ? "/disposal?tab=points" : returnUrl} className="font-semibold text-teal-800 underline">
          {needsStaff ? "Find a collection point" : "Find a MedBox or start a return"}
        </Link>
      </Card>
      {check.cleanCarton && (
        <Card className="soft-card--lavender">
          <h3 className="flex items-center gap-2 font-semibold">
            <Package size={18} aria-hidden /> Separate cardboard box
          </h3>
          <ul className="mt-2 space-y-2 text-sm text-slate-700">
            {expired && (
              <li>Reuse the clean outer box as a divider for stationery. Remove any personal labels first.</li>
            )}
            <li className="flex items-start gap-2">
              <Recycle size={16} className="shrink-0" aria-hidden /> Recycle the clean outer box if your local collector
              accepts cardboard.
            </li>
          </ul>
        </Card>
      )}
      <a href={DISPOSAL_SOURCES[0].url} target="_blank" rel="noreferrer" className="text-sm text-teal-800 underline">
        {DISPOSAL_SOURCES[0].label}
      </a>
    </section>
  );
}
