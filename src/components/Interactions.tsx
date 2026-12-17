"use client";

import { useEffect, useState } from "react";
import { AlertOctagon, AlertTriangle, ExternalLink, ShieldCheck, Wine } from "lucide-react";
import type { DdiResult, Interaction } from "@/lib/ddimatch";
import type { Medicine } from "@/lib/types";

type Reply = DdiResult & { noIngredients: string[] };
type Input = { id: string; name: string; form?: string; ingredients: string[] };

const cache = new Map<string, Promise<Reply | null>>();
function fetchInteractions(meds: Input[]) {
  const key = JSON.stringify(meds);
  if (!cache.has(key))
    cache.set(
      key,
      fetch("/api/interactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ medicines: meds }),
      })
        .then((r) => (r.ok ? (r.json() as Promise<Reply>) : null))
        .catch(() => null),
    );
  return cache.get(key)!;
}

export const toInput = (m: Pick<Medicine, "id" | "name" | "form" | "ingredients">): Input => ({
  id: m.id,
  name: m.name,
  form: m.form,
  ingredients: m.ingredients?.map((i) => i.name) ?? [],
});

const ddinter = (id: number) => `https://ddinter.scbdd.com/ddinter/drug-detail/DDInter${id}/`;

const ADVICE = {
  major: "Can be serious. Don't take these together unless the doctor who prescribed them knows you take both.",
  moderate: "Usually manageable, for example by spacing the doses or watching for side effects. Ask your pharmacist.",
} as const;

function Row({ i }: { i: Interaction }) {
  const major = i.level === "major";
  const same = (x: Interaction["a"]) => x.medName.toLowerCase().includes(x.drug.name.toLowerCase());
  const label = (x: Interaction["a"]) => (same(x) ? x.medName : `${x.medName} (${x.drug.name.toLowerCase()})`);
  return (
    <li
      className={
        major
          ? "rounded-md bg-red-50 px-3 py-2 text-sm text-red-900"
          : "rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-950"
      }
    >
      <p className="flex items-start gap-1.5 font-medium">
        {major ? (
          <AlertOctagon size={15} className="mt-0.5 shrink-0" />
        ) : (
          <AlertTriangle size={15} className="mt-0.5 shrink-0" />
        )}
        <span>
          {label(i.a)} + {label(i.b)}
          <span className="ml-1.5 font-mono text-[11px] uppercase tracking-wide opacity-80">
            {major ? "serious" : "moderate"}
          </span>
        </span>
      </p>
      <p className="mt-0.5 pl-5">{ADVICE[i.level as "major" | "moderate"]}</p>
      <a
        href={i.source?.url ?? ddinter(i.a.drug.id)}
        target="_blank"
        rel="noreferrer"
        className="mt-0.5 inline-flex items-center gap-1 pl-5 text-xs underline opacity-80"
      >
        {i.source ? i.source.label : `Why: ${i.a.drug.name} on DDInter`} <ExternalLink size={11} />
      </a>
    </li>
  );
}

/**
 * Interactions between the given medicines (and with alcohol), from DDInter.
 * `focus` limits warnings to pairs involving that medicine (used by "Before you buy").
 */
export function Interactions({ meds, focus, compact }: { meds: Input[]; focus?: string; compact?: boolean }) {
  const [r, setR] = useState<Reply | null>(null);
  const key = JSON.stringify(meds);
  useEffect(() => {
    let live = true;
    if (meds.length) fetchInteractions(meds).then((x) => live && setR(x));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (!r || !meds.length) return null;

  const about = (i: Interaction) => !focus || i.a.medId === focus || i.b.medId === focus;
  const shown = r.interactions.filter(about);
  const ungraded = r.ungraded.filter(about);
  // Worst alcohol level per medicine.
  const alcohol = new Map<string, "major" | "moderate">();
  for (const a of r.alcohol)
    if ((!focus || a.medId === focus) && alcohol.get(a.medName) !== "major") alcohol.set(a.medName, a.level);
  const unchecked = [
    ...new Set(
      r.unchecked
        .filter((u) => !focus || meds.find((m) => m.id === focus)?.name === u.medName)
        .map((u) => u.ingredient.toLowerCase()),
    ),
  ];

  return (
    <div className="space-y-2">
      {shown.length ? (
        <ul className="space-y-1.5">
          {shown.map((i) => (
            <Row key={`${i.a.medId}${i.b.medId}${i.a.drug.id}${i.b.drug.id}`} i={i} />
          ))}
        </ul>
      ) : (
        meds.length > 1 && (
          <p className="flex items-center gap-1.5 text-sm text-teal-800">
            <ShieldCheck size={15} /> No serious or moderate interactions found
            {focus ? " with what you have." : " between your medicines."}
          </p>
        )
      )}
      {alcohol.size > 0 && (
        <p className="flex items-start gap-1.5 text-sm text-slate-700">
          <Wine size={15} className="mt-0.5 shrink-0" />
          <span>
            <strong>Alcohol:</strong> avoid drinking while taking{" "}
            {[...alcohol]
              .sort((a, b) => (a[1] === b[1] ? 0 : a[1] === "major" ? -1 : 1))
              .map(([name, lv]) => `${name}${lv === "major" ? " (serious)" : ""}`)
              .join(", ")}
            .
          </span>
        </p>
      )}
      {!compact && ungraded.length > 0 && (
        <details className="text-xs text-slate-600">
          <summary className="cursor-pointer">
            {ungraded.length} more pair{ungraded.length > 1 ? "s" : ""} listed without a severity grade
          </summary>
          <p className="mt-1">
            DDInter lists these but doesn&apos;t grade them; most are minor. Mention them if you see a pharmacist:{" "}
            {ungraded.map((i) => `${i.a.medName} + ${i.b.medName}`).join("; ")}.
          </p>
        </details>
      )}
      <p className="text-xs text-slate-500">
        {(unchecked.length > 0 || r.noIngredients.length > 0) &&
          `Not checked (not in DDInter or ingredients unknown): ${[...unchecked, ...r.noIngredients].join(", ")}. `}
        From{" "}
        <a href="https://ddinter.scbdd.com" target="_blank" rel="noreferrer" className="underline">
          DDInter
        </a>{" "}
        (CC BY-NC-SA 4.0). No database is complete: tell your pharmacist everything you take.
      </p>
    </div>
  );
}
