"use client";

import { useEffect, useState } from "react";
import { AlertOctagon, AlertTriangle, ShieldCheck } from "lucide-react";
import type { CdscoResult } from "@/lib/cdscomatch";
import type { Medicine } from "@/lib/types";

type Reply = CdscoResult & {
  batchChecked: boolean;
  ingredients: string[];
  coverage: { bannedCount: number; alertCount: number; alertsFrom: string; alertsTo: string; bannedAsOf?: string };
};

// One request per medicine version for the whole session (cards re-render often).
const cache = new Map<string, Promise<Reply | null>>();
function check(med: Medicine) {
  const ingredients = med.ingredients?.map((i) => i.name) ?? [];
  const key = [med.name, med.batch ?? "", med.form, ...(med.ingredients ?? []).map((i) => `${i.name}:${i.mg ?? ""}`)]
    .join("|")
    .toLowerCase();
  if (!cache.has(key))
    cache.set(
      key,
      fetch("/api/cdsco", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: med.name,
          batch: med.batch,
          form: med.form,
          ingredients,
          mg: med.ingredients?.every((i) => i.mg) ? med.ingredients.map((i) => i.mg) : undefined,
        }),
      })
        .then((r) => (r.ok ? (r.json() as Promise<Reply>) : null))
        .catch(() => null),
    );
  return cache.get(key)!;
}

const month = (m: string) => m.charAt(0) + m.slice(1, 3).toLowerCase() + " " + m.split("-")[1];

/** CDSCO checks for one medicine: banned combinations and failed/fake batches. */
export function CdscoCheck({ med }: { med: Medicine }) {
  const [r, setR] = useState<Reply | null>(null);
  useEffect(() => {
    let live = true;
    check(med).then((x) => live && setR(x));
    return () => {
      live = false;
    };
  }, [med]);
  if (!r) return null;

  const lines: { tone: "red" | "amber"; text: string }[] = [];
  for (const a of r.batch) {
    lines.push({
      tone: "red",
      text:
        a.k === "spurious"
          ? `Batch ${a.batch} was reported as possibly fake (spurious) by ${a.by}, ${month(a.mon)}. Don't take it: return it and tell the pharmacy.`
          : `Batch ${a.batch} failed a government quality test (${a.by}, ${month(a.mon)}): ${a.why.replace(/\s*\.$/, "")}. Don't take it: return it and get a different batch.`,
    });
  }
  const b = r.banned;
  if (b) {
    const notice = `${b.notice}${b.date ? `, ${b.date.split("-").reverse().join(".")}` : ""}`;
    if (b.status === "banned" && !b.qualified)
      lines.push({
        tone: "red",
        text: `This combination is banned in India (${notice}). Ask your doctor for an alternative and return this one.`,
      });
    else if (b.status === "banned")
      lines.push({
        tone: "amber",
        text: `This combination is banned only as "${b.qualified}" (${notice}). Check your pack; other forms and strengths are allowed.`,
      });
    else if (b.status === "review")
      lines.push({
        tone: "amber",
        text: `This combination was banned in 2016, then sent back for expert review by the Supreme Court. It's still sold; ask your doctor if a single-ingredient medicine would do.`,
      });
    else
      lines.push({
        tone: "amber",
        text: `This combination was banned (${notice}), but a court has paused the ban.`,
      });
  }

  if (lines.length)
    return (
      <div className="mt-2 space-y-1">
        {lines.map((l) => (
          <p
            key={l.text}
            className={
              l.tone === "red"
                ? "flex items-start gap-1.5 rounded-md bg-red-50 px-2 py-1.5 text-xs text-red-800"
                : "flex items-start gap-1.5 rounded-md bg-amber-50 px-2 py-1.5 text-xs text-amber-900"
            }
          >
            {l.tone === "red" ? (
              <AlertOctagon size={14} className="mt-px shrink-0" />
            ) : (
              <AlertTriangle size={14} className="mt-px shrink-0" />
            )}
            <span>
              {l.text} <span className="opacity-70">Source: CDSCO.</span>
            </span>
          </p>
        ))}
      </div>
    );

  const c = r.coverage;
  return (
    <p className="mt-1 flex items-start gap-1.5 text-xs text-slate-500">
      <ShieldCheck size={13} className="mt-px shrink-0" />
      <span>
        {r.ingredients.length
          ? "CDSCO: not a banned combination"
          : "CDSCO: ingredients unknown, so bans weren't checked"}
        {r.batchChecked
          ? `; batch ${med.batch} isn't in ${c.alertCount.toLocaleString("en-IN")} quality alerts (${month(c.alertsFrom)} to ${month(c.alertsTo)}).`
          : ". Add the batch number (Edit) to check it against quality alerts."}
      </span>
    </p>
  );
}
