"use client";

import { Interactions, toInput } from "@/components/Interactions";
import { useState } from "react";
import Link from "next/link";
import { AlertOctagon, AlertTriangle, Info, Loader2, Plus, Search, ShieldCheck, Sparkles, X } from "lucide-react";
import { Badge, Button, Input, Notice } from "./ui";
import {
  allergyMatches,
  duplicateWarnings,
  formatMg,
  ingredientNotes,
  intakeFor,
  lookupIngredients,
  type SafetyWarning,
} from "@/lib/drugs";
import { useStore } from "@/lib/store";
import type { Ingredient, Medicine } from "@/lib/types";
import { cn, expiryState, formatDate, isoDate } from "@/lib/utils";

export async function catalogueIngredients(name: string, strength?: string): Promise<Ingredient[]> {
  const res = await fetch("/api/ingredients", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, strength }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? "Lookup failed.");
  if (!json.known || !json.ingredients?.length)
    throw new Error("No exact catalogue match with compatible strength was found. Check the pack and add ingredients only from its printed composition.");
  return json.ingredients;
}

/** Everything worth warning about for a set of ingredients, given the student's other medicines. */
export function useSafety(ingredients: Ingredient[] | undefined, excludeId?: string) {
  const [medicines] = useStore("medicines");
  const [profile] = useStore("profile");
  if (!ingredients?.length) return [];
  const others = medicines.filter((m) => m.status === "active" && m.id !== excludeId && m.ingredients?.length);
  return [
    ...allergyMatches(ingredients, profile.allergies),
    ...duplicateWarnings(ingredients, others),
    ...ingredientNotes(ingredients),
  ];
}

export function WarningList({ warnings }: { warnings: SafetyWarning[] }) {
  if (!warnings.length) return null;
  return (
    <ul className="space-y-2">
      {warnings.map((w, i) => {
        const Icon = w.level === "danger" ? AlertOctagon : w.level === "caution" ? AlertTriangle : Info;
        return (
          <li
            key={i}
            className={cn(
              "flex gap-2 rounded-sm p-3 text-sm ring-1",
              w.level === "danger" && "bg-red-50 text-red-900 ring-red-200",
              w.level === "caution" && "bg-amber-50 text-amber-900 ring-amber-200",
              w.level === "info" && "bg-slate-50 text-slate-700 ring-slate-200",
            )}
          >
            <Icon size={16} className="mt-0.5 shrink-0" />
            <span>
              <strong className="block">{w.title}</strong>
              {w.detail}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Ingredient chips with lookup (local references → exact local catalogue → manual). */
export function IngredientEditor({
  name,
  strength,
  ingredients,
  source,
  onChange,
}: {
  name: string;
  strength?: string;
  ingredients?: Ingredient[];
  source?: Medicine["ingredientsSource"];
  onChange: (ingredients: Ingredient[] | undefined, source?: Medicine["ingredientsSource"]) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState({ name: "", mg: "" });

  async function lookup() {
    setError(null);
    const local = lookupIngredients(name, strength);
    if (local) return onChange(local, "database");
    setBusy(true);
    try {
      onChange(await catalogueIngredients(name, strength), "local-catalogue");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function add() {
    if (!draft.name.trim()) return;
    onChange(
      [...(ingredients ?? []), { name: draft.name.trim().toLowerCase(), mg: draft.mg ? Number(draft.mg) : undefined }],
      "manual",
    );
    setDraft({ name: "", mg: "" });
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {ingredients?.map((ing, i) => (
          <span
            key={i}
            className="inline-flex items-center gap-1 rounded-sm bg-white py-0.5 pl-2.5 pr-1 font-mono text-xs uppercase tracking-wide text-slate-900 ring-1 ring-slate-900"
          >
            {ing.name}
            {ing.mg ? ` ${formatMg(ing.mg)}` : ""}
            <button
              type="button"
              onClick={() =>
                onChange(
                  ingredients.filter((_, j) => j !== i),
                  "manual",
                )
              }
              className="rounded-sm p-0.5 hover:bg-slate-100"
              aria-label={`Remove ${ing.name}`}
            >
              <X size={12} />
            </button>
          </span>
        ))}
        {source === "local-catalogue" && <Badge tone="amber">Local catalogue match: confirm pack</Badge>}
        {source === "database" && <Badge tone="teal">From MedCycle list</Badge>}
        {!ingredients?.length && <span className="text-sm text-slate-500">Not known yet.</span>}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="secondary" onClick={lookup} disabled={!name.trim() || busy}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />} Find ingredients
        </Button>
        <Input
          value={draft.name}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          placeholder="Add ingredient"
          className="w-36 py-1.5"
          aria-label="Ingredient name"
        />
        <Input
          value={draft.mg}
          onChange={(e) => setDraft({ ...draft, mg: e.target.value })}
          placeholder="mg"
          type="number"
          className="w-20 py-1.5"
          aria-label="Milligrams per unit"
        />
        <Button type="button" size="sm" variant="ghost" onClick={add} disabled={!draft.name.trim()}>
          <Plus size={14} /> Add
        </Button>
      </div>
      {error && <p className="text-sm text-amber-700">{error}</p>}
    </div>
  );
}

/** Running total of today's ingredients against daily limits. */
export function IntakeToday({ compact }: { compact?: boolean }) {
  const [medicines] = useStore("medicines");
  const [doses] = useStore("doses");
  const rows = intakeFor(medicines, doses, isoDate()).filter((r) => r.maxMg);
  if (!rows.length)
    return compact ? null : <p className="text-sm text-slate-500">Nothing with a daily limit taken today.</p>;
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => {
        const pct = Math.min(100, (r.mg / r.maxMg!) * 100);
        const over = r.mg > r.maxMg!;
        const near = !over && r.mg >= (r.cautionMg ?? r.maxMg! * 0.75);
        return (
          <li key={r.ingredient}>
            <div className="flex justify-between text-sm">
              <span className="font-medium capitalize">{r.ingredient}</span>
              <span
                className={cn(
                  "tabular-nums",
                  over ? "font-bold text-red-600" : near ? "text-amber-700" : "text-slate-600",
                )}
              >
                {formatMg(r.mg)} / {formatMg(r.maxMg!)}
              </span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-200">
              <div
                className={cn("h-full rounded-full", over ? "bg-red-600" : near ? "bg-amber-500" : "bg-teal-600")}
                style={{ width: `${pct}%` }}
              />
            </div>
            {over && (
              <p className="mt-1 text-xs text-red-700">
                Over the usual daily limit. If you feel unwell, call 112 or go to a hospital.
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** "Thinking of buying X?" — checks the cabinet first. */
export function BeforeYouBuy() {
  const [medicines] = useStore("medicines");
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<{ ingredients: Ingredient[] | null; source?: "database" | "local-catalogue" } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const q = query.trim();
  const warnings = useSafety(result?.ingredients ?? undefined);

  async function check(e: React.FormEvent) {
    e.preventDefault();
    if (!q) return;
    setError(null);
    const local = lookupIngredients(q);
    if (local) return setResult({ ingredients: local, source: "database" });
    setBusy(true);
    try {
      setResult({ ingredients: await catalogueIngredients(q), source: "local-catalogue" });
    } catch (err) {
      setResult({ ingredients: null });
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // "Already have it" means a medicine with the same name, or one containing everything this one does.
  // A partial overlap (e.g. both contain paracetamol) is a double-dose warning instead, shown below.
  const names = (result?.ingredients ?? []).map((i) => i.name.toLowerCase());
  const matches =
    q && result
      ? medicines.filter((m) => {
          if (m.status === "disposed") return false;
          if (m.name.toLowerCase().includes(q.toLowerCase())) return true;
          const has = new Set(m.ingredients?.map((i) => i.name.toLowerCase()) ?? []);
          return names.length > 0 && names.every((n) => has.has(n));
        })
      : [];
  const usable = matches.filter((m) => expiryState(m.expiry) !== "expired");

  return (
    <div>
      <form onSubmit={check} className="flex gap-2">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setResult(null);
            }}
            placeholder="e.g. Crocin, Combiflam, cough syrup…"
            className="pl-9"
            aria-label="Medicine you plan to buy"
          />
        </div>
        <Button type="submit" disabled={!q || busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : "Check"}
        </Button>
      </form>
      {error && <p className="mt-2 text-sm text-amber-700">{error}</p>}
      {result && (
        <div className="mt-3 space-y-3">
          {result.ingredients && (
            <p className="text-sm text-slate-600">
              Contains <strong>{result.ingredients.map((i) => i.name).join(", ")}</strong>
              {result.source === "local-catalogue" && " (from the local catalogue; confirm it against the pack)"}.
            </p>
          )}
          {usable.length > 0 ? (
            <Notice tone="amber">
              <strong>You may not need to buy it.</strong> You already have:
              <ul className="mt-1 list-disc pl-5">
                {usable.map((m) => (
                  <li key={m.id}>
                    {m.name}
                    {m.quantity != null && ` · ${m.quantity} left`}
                    {m.expiry && ` · expires ${formatDate(m.expiry)}`}
                  </li>
                ))}
              </ul>
            </Notice>
          ) : (
            <Notice tone="teal">
              <span className="flex items-center gap-2">
                <ShieldCheck size={16} /> You don&apos;t already have this medicine.
              </span>
            </Notice>
          )}
          {matches.length > usable.length && (
            <p className="text-sm text-slate-600">
              You also have an expired one.{" "}
              <Link href="/disposal" className="font-medium text-teal-700 underline">
                Return it
              </Link>{" "}
              instead of keeping it.
            </p>
          )}
          <WarningList warnings={warnings.filter((w) => w.level !== "info")} />
          {result.ingredients && (
            <Interactions
              focus="__new"
              meds={[
                ...medicines.filter((m) => m.status === "active").map(toInput),
                { id: "__new", name: q, ingredients: result.ingredients.map((i) => i.name) },
              ]}
            />
          )}
        </div>
      )}
    </div>
  );
}
