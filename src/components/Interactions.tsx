"use client";

import { useEffect, useState } from "react";
import { AlertOctagon, ExternalLink } from "lucide-react";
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
const pair = (i: Interaction) => `${i.a.medName} + ${i.b.medName}`;

/**
 * Interactions between the given medicines, from DDInter. Deliberately quiet: only serious pairs are
 * shown; moderate ones and alcohol are folded into one line for the pharmacist. Nothing found → nothing shown.
 * `focus` limits it to pairs involving that medicine (used by "Before you buy").
 */
export function Interactions({ meds, focus, title }: { meds: Input[]; focus?: string; title?: string }) {
  const [r, setR] = useState<Reply | null>(null);
  const key = JSON.stringify(meds);
  useEffect(() => {
    let live = true;
    if (meds.length > 1) fetchInteractions(meds).then((x) => live && setR(x));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  if (!r || meds.length < 2) return null;

  const about = (i: Interaction) => !focus || i.a.medId === focus || i.b.medId === focus;
  const serious = r.interactions.filter((i) => i.level === "major" && about(i));
  const moderate = r.interactions.filter((i) => i.level === "moderate" && about(i));
  const alcohol = [
    ...new Set(r.alcohol.filter((a) => a.level === "major" && (!focus || a.medId === focus)).map((a) => a.medName)),
  ];
  if (!serious.length && !moderate.length && !alcohol.length) return null;

  return (
    <div className="space-y-1.5">
      {title && <h2 className="text-lg font-semibold">{title}</h2>}
      {serious.map((i) => (
        <p key={pair(i) + i.a.drug.id + i.b.drug.id} className="flex items-start gap-1.5 text-sm text-red-800">
          <AlertOctagon size={14} className="mt-0.5 shrink-0" />
          <span>
            <strong>{pair(i)}</strong> shouldn&apos;t be taken together unless your doctor knows.{" "}
            <a
              href={i.source?.url ?? ddinter(i.a.drug.id)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-0.5 text-xs underline opacity-80"
            >
              Why <ExternalLink size={10} />
            </a>
          </span>
        </p>
      ))}
      {(moderate.length > 0 || alcohol.length > 0) && (
        <details className="text-xs text-slate-600">
          <summary className="cursor-pointer">Worth mentioning to a pharmacist</summary>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {moderate.map((i) => (
              <li key={pair(i) + i.a.drug.id + i.b.drug.id}>{pair(i)}: may need spacing or a check</li>
            ))}
            {alcohol.length > 0 && <li>Avoid alcohol with {alcohol.join(", ")}</li>}
          </ul>
          <p className="mt-1">
            From{" "}
            <a href="https://ddinter.scbdd.com" target="_blank" rel="noreferrer" className="underline">
              DDInter
            </a>{" "}
            (CC BY-NC-SA 4.0).
          </p>
        </details>
      )}
    </div>
  );
}
