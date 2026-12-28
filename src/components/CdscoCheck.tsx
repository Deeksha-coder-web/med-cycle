"use client";

import { useEffect, useState } from "react";
import { AlertOctagon } from "lucide-react";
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

  // Only definite problems are shown: a batch named in an alert, or a combination banned in every form.
  // Clean results, narrow (form/strength-specific) bans and bans under court review stay quiet.
  const lines: string[] = r.batch.map((a) =>
    a.k === "spurious"
      ? `Batch ${a.batch} was reported as possibly fake (CDSCO, ${month(a.mon)}). Return it to the pharmacy.`
      : `Batch ${a.batch} failed a government quality test (CDSCO, ${month(a.mon)}). Swap it for another batch.`,
  );
  if (r.banned?.status === "banned" && !r.banned.qualified)
    lines.push("This combination is banned in India (CDSCO). Ask your doctor for an alternative.");
  if (!lines.length) return null;
  return (
    <div className="mt-2 space-y-1">
      {lines.map((l) => (
        <p key={l} className="flex items-start gap-1.5 text-xs text-red-800">
          <AlertOctagon size={13} className="mt-px shrink-0" /> {l}
        </p>
      ))}
    </div>
  );
}
