"use client";

import { useState } from "react";
import { Camera, Loader2, Search } from "lucide-react";
import { WarningList } from "@/components/Safety";
import { Button } from "@/components/ui";
import { readPack } from "@/lib/api";
import { suggestionsFor, type ReviewRow, type Suggestion } from "@/lib/rxreview";
import type { PackData } from "@/lib/types";
import { cn } from "@/lib/utils";

/** What MedCycle found out about one medicine: what it is, close matches to pick from, and things to check. */
export function RxMatch({
  row,
  checking,
  onPick,
  onPack,
  onRecheck,
}: {
  row: ReviewRow;
  checking?: boolean;
  onPick: (choice: Suggestion) => void;
  onPack: (pack: PackData) => void;
  onRecheck: () => void;
}) {
  const a = row.analysis;
  const settled = row.fieldStatus?.medicineName === "database-match";
  const suggestions = suggestionsFor(row);
  const use = settled ? a?.match.best?.use : undefined;
  return (
    <div className="mb-3 space-y-2">
      {settled && row.ingredients?.length ? (
        <p className="text-sm text-teal-900">
          Contains {row.ingredients.map((i) => `${i.name}${i.mg ? ` ${i.mg} mg` : ""}`).join(" + ")}
          {a?.match.best && row.ingredients.some((i) => i.mg) && (
            <span className="block text-slate-600">Matched to {a.match.best.name} in the medicine database</span>
          )}
          {use && <span className="block text-slate-600">{use}</span>}
        </p>
      ) : null}
      {!settled && a && (
        <div className="rounded-xl bg-amber-50 p-3 text-sm">
          <p className="text-amber-950">
            {a.match.consensus
              ? `Brand unclear, but every close match is ${a.match.consensus}.`
              : (a.name.why ?? a.match.why)}
          </p>
          {suggestions.length > 0 && (
            <>
              <p className="mt-2 text-xs text-slate-600">Pick the one on your strip, or ask the pharmacist:</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {suggestions.map((s) => (
                  <button
                    key={s.name}
                    type="button"
                    onClick={() => onPick(s)}
                    className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-left text-xs hover:border-slate-900"
                  >
                    <span className="font-semibold">{s.name}</span>
                    {s.composition && <span className="block text-slate-500">{s.composition}</span>}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
      {!settled && (
        <div className="flex flex-wrap gap-2">
          {!a && row.name.trim().length > 1 && (
            <Button type="button" size="sm" variant="secondary" onClick={onRecheck} disabled={checking}>
              {checking ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />} Check this name
            </Button>
          )}
          <StripReader onRead={onPack} />
        </div>
      )}
      {a && a.checks.length > 0 && (
        <WarningList
          warnings={a.checks.map((c) => ({
            level: c.level,
            title: c.level === "danger" ? "Check this" : c.level === "caution" ? "Double-check" : "Note",
            detail: c.text,
          }))}
        />
      )}
    </div>
  );
}

/** "Photograph the strip": the printed name settles what the handwriting couldn't. */
function StripReader({ onRead }: { onRead: (pack: PackData) => void }) {
  const [state, setState] = useState<"idle" | "reading" | "failed">("idle");
  return (
    <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ring-slate-300 focus-within:ring-2 focus-within:ring-teal-700 hover:bg-slate-50">
      {state === "reading" ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />}
      {state === "reading"
        ? "Reading the strip…"
        : state === "failed"
          ? "Couldn't read it. Try a sharper photo"
          : "Photograph the strip"}
      <input
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        disabled={state === "reading"}
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          setState("reading");
          try {
            const pack = await readPack(file);
            if (!pack.name && !pack.ingredients?.length) throw new Error("nothing read");
            onRead(pack);
            setState("idle");
          } catch {
            setState("failed");
          }
        }}
      />
    </label>
  );
}

export type Fit = { index: number; verdict: "treats" | "supports" | "unclear" | "unusual"; reason: string };

export async function checkFit(diagnosis: string, rows: ReviewRow[]): Promise<Fit[]> {
  const res = await fetch("/api/rx-fit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      diagnosis,
      medicines: rows.map((row) => ({
        name: row.name,
        ingredients: (row.ingredients ?? row.analysis?.ingredients)
          ?.map((i) => `${i.name}${i.mg ? ` ${i.mg}mg` : ""}`)
          .join(" + "),
        use: ["exact", "likely"].includes(row.analysis?.match.status ?? "") ? row.analysis?.match.best?.use : undefined,
        dosing: [row.frequency, row.durationAsWritten].filter(Boolean).join(" "),
      })),
    }),
  });
  if (!res.ok) throw new Error("Check failed.");
  return (await res.json()).medicines ?? [];
}

const FIT: Record<Fit["verdict"], { label: string; cls: string }> = {
  treats: { label: "Fits the diagnosis", cls: "border-teal-700 text-teal-800" },
  supports: { label: "Supports treatment", cls: "border-slate-400 text-slate-700" },
  unclear: { label: "Can't tell", cls: "border-amber-500 text-amber-800" },
  unusual: { label: "Worth asking about", cls: "border-red-600 text-red-800" },
};

/** How this medicine relates to the written diagnosis. Advice, not a verdict on the doctor. */
export function FitLine({ fit }: { fit: Fit }) {
  return (
    <p className={cn("mb-3 border-l-2 pl-2 text-sm", FIT[fit.verdict].cls)}>
      <strong>{FIT[fit.verdict].label}.</strong> <span className="text-slate-700">{fit.reason}</span>
    </p>
  );
}
