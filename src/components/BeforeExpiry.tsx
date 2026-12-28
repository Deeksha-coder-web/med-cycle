"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, ExternalLink, Loader2, PackageCheck, Search, Siren, Sparkles } from "lucide-react";
import { Pictogram } from "./Pictogram";
import { Badge, Button } from "./ui";
import { researchMedicine, withResearch } from "@/lib/research";
import { planFor, type AiUse, type Source, type Step, type Use } from "@/lib/reuse";
import { useHydrated, useStore } from "@/lib/store";
import type { Medicine } from "@/lib/types";
import { cn, daysUntil, formatDate } from "@/lib/utils";

const SOON_DAYS = 60;

/** Treatment lab: for each medicine the student has logged, what else it can be used for. */
/** `focus`: a medicine id to open and scroll to (from "Other uses" on a medicine card). */
export function BeforeExpiry({ focus }: { focus?: string }) {
  const hydrated = useHydrated();
  const [medicines, setMedicines] = useStore("medicines");
  const [running, setRunning] = useState<Set<string>>(new Set());
  const started = useRef(new Set<string>());

  const list = medicines
    .filter((m) => m.status !== "disposed")
    .map((m) => ({ m, days: m.expiry ? daysUntil(m.expiry) : null }))
    .sort(
      (a, b) =>
        Number(b.m.status === "not-needed") - Number(a.m.status === "not-needed") ||
        (a.days ?? 9999) - (b.days ?? 9999),
    );

  async function research(m: Medicine) {
    started.current.add(m.id);
    setRunning((s) => new Set(s).add(m.id));
    const result = await researchMedicine(m);
    setMedicines((prev) => prev.map((x) => (x.id === m.id ? withResearch(x, result) : x)));
    setRunning((s) => {
      const n = new Set(s);
      n.delete(m.id);
      return n;
    });
  }

  // Medicines marked "not needed" get researched automatically, one at a time.
  useEffect(() => {
    if (!hydrated || running.size) return;
    const next = medicines.find(
      (m) => m.status === "not-needed" && !m.research && !started.current.has(m.id) && planFor(m).autoResearch,
    );
    if (!next) return;
    const t = setTimeout(() => research(next), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, medicines, running.size]);

  if (hydrated && list.length === 0) {
    return (
      <p className="soft-card border border-dashed border-slate-300 p-5 text-sm text-slate-600">
        Log a medicine{" "}
        <Link href="/medicines?add=1" className="font-medium underline">
          by hand
        </Link>{" "}
        or from a{" "}
        <Link href="/prescriptions" className="font-medium underline">
          prescription
        </Link>{" "}
        to see what else it can be used for.
      </p>
    );
  }

  return (
    <ul className="space-y-3">
      {list.map(({ m, days }) => (
        <MedCard
          key={m.id}
          m={m}
          days={days}
          focused={m.id === focus}
          running={running.has(m.id)}
          onResearch={() => research(m)}
        />
      ))}
    </ul>
  );
}

function MedCard({
  m,
  days,
  running,
  focused,
  onResearch,
}: {
  m: Medicine;
  days: number | null;
  running: boolean;
  focused?: boolean;
  onResearch: () => void;
}) {
  const expired = days !== null && days < 0;
  const [open, setOpen] = useState(focused || m.status === "not-needed" || (days !== null && days <= SOON_DAYS));
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (focused) ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [focused]);
  const plan = planFor(m);
  const usable = plan.uses.filter((u) => !expired || u.afterExpiry.ok);
  const blockedByExpiry = plan.uses.filter((u) => expired && !u.afterExpiry.ok);
  const everyday = usable.filter((u) => u.case === "everyday");
  const emergency = usable.filter((u) => u.case === "emergency");
  // Model-generated reuse suggestions are intentionally never displayed; only reviewed profiles are shown.
  const ai: AiUse[] = [];
  const hasAny = usable.length + ai.length > 0;

  return (
    <li ref={ref} className={cn("soft-card scroll-mt-4 bg-white", focused && "ring-4 ring-teal-600")}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex w-full flex-wrap items-center justify-between gap-2 p-3 text-left"
        aria-expanded={open}
      >
        <span>
          <span className="font-serif text-lg font-semibold">{m.name}</span>
          {m.strength && <span className="ml-2 font-mono text-xs text-slate-500">{m.strength}</span>}
        </span>
        <span className="flex flex-wrap items-center gap-2">
          {m.status === "not-needed" && <Badge>Not needed</Badge>}
          {days === null ? null : expired ? (
            <Badge tone="red">Expired {formatDate(m.expiry)}</Badge>
          ) : days <= SOON_DAYS ? (
            <Badge tone="amber">{days} days left</Badge>
          ) : null}
          {emergency.length > 0 && <Badge tone="red">Emergency use</Badge>}
          {everyday.length + ai.length > 0 && <Badge tone="green">Everyday use</Badge>}
          {!hasAny && !running && (plan.researchable.length === 0 || m.research) && <Badge>Return</Badge>}
          <ChevronDown size={16} className={cn("transition-transform", open && "rotate-180")} />
        </span>
      </button>

      {open && (
        <div className="space-y-4 border-t border-slate-200 p-4">
          {emergency.length > 0 && <Group title="In an emergency" uses={emergency} emergency />}
          {everyday.length > 0 && <Group title="Everyday" uses={everyday} />}
          {blockedByExpiry.map((u) => (
            <p key={u.title} className="text-sm text-slate-600">
              <span className="font-medium">{u.title}:</span> {u.afterExpiry.note}
            </p>
          ))}

          {hasAny && plan.hazards.length > 0 && (
            <p className="text-sm text-slate-600">Keep in mind: {plan.hazards.join(" ")}</p>
          )}

          {plan.researchable.length > 0 && (
            <div>
              {ai.length > 0 && (
                <div className="space-y-3">
                  {ai.map((u) => (
                    <AiCard key={u.title} u={u} />
                  ))}
                </div>
              )}
              {running ? (
                <p className="flex items-center gap-2 text-sm text-slate-600">
                  <Loader2 size={14} className="animate-spin" /> Researching its ingredients in PubChem…
                </p>
              ) : m.research?.status === "error" ? (
                <p className="text-sm text-red-700">
                  Research failed: {m.research.error}{" "}
                  <button onClick={onResearch} className="underline">
                    Try again
                  </button>
                </p>
              ) : m.research ? (
                <p className="text-xs text-slate-500">
                  {ai.length
                    ? "Researched from PubChem"
                    : plan.uses.length
                      ? "Researched for more uses: nothing else found"
                      : "Researched: nothing practical and safe found"}
                  {m.research.model && /lite/i.test(m.research.model) ? " (quick check by a backup model)" : ""}.{" "}
                  <button onClick={onResearch} className="underline">
                    Research again
                  </button>
                </p>
              ) : (
                <Button size="sm" variant="secondary" onClick={onResearch}>
                  <Search size={14} /> Research {plan.profile ? "more" : "other"} uses ({plan.researchable.join(", ")})
                </Button>
              )}
            </div>
          )}

          {!hasAny && (plan.researchable.length === 0 || m.research?.status === "done") && (
            <p className="flex flex-wrap items-center gap-x-2 text-sm">
              <span className="font-medium">No verified non-medical application is currently available for this formulation.</span>
              <span className="text-slate-600">Follow local medicine-return guidance. Do not use it on household surfaces, utensils, plants, animals or people.</span>
              <Link
                href={`/disposal?med=${m.id}`}
                className="inline-flex items-center gap-1 font-mono text-xs uppercase underline"
              >
                <PackageCheck size={14} /> Return
              </Link>
            </p>
          )}
          {hasAny && (
            <p className="text-xs text-slate-600">
              {plan.limits
                .filter((l) => l.blocks !== "all")
                .map((l) => `Not for ${(l.blocks as string[]).join(" or ")} use: ${l.reason} `)
                .join("")}
              If you won&apos;t use it, return it.
            </p>
          )}
        </div>
      )}
    </li>
  );
}

const EVIDENCE = {
  strong: { label: "Strong evidence", tone: "border-teal-700 text-teal-800" },
  some: { label: "Some evidence", tone: "border-amber-700 text-amber-800" },
  anecdotal: { label: "Anecdotal: not formally tested", tone: "border-slate-500 text-slate-600" },
} as const;

function Group({ title, uses, emergency }: { title: string; uses: Use[]; emergency?: boolean }) {
  return (
    <section>
      <h3
        className={cn(
          "mb-2 flex items-center gap-1.5 font-mono text-xs uppercase tracking-wide",
          emergency ? "text-red-700" : "text-slate-600",
        )}
      >
        {emergency && <Siren size={14} />} {title}
      </h3>
      <div className="space-y-3">
        {uses.map((u) => (
          <div key={u.title} className={cn("border-l-4 pl-3", emergency ? "border-red-700" : "border-teal-700")}>
            <p className="flex flex-wrap items-center gap-2 font-semibold">
              {u.title}
              <span
                className={cn("border px-1.5 font-mono text-[10px] font-normal uppercase", EVIDENCE[u.evidence].tone)}
              >
                {EVIDENCE[u.evidence].label}
              </span>
            </p>
            <p className="text-sm text-slate-600">{u.when}</p>
            <Steps steps={u.steps} />
            <Cautions list={u.cautions} />
            <Sources list={u.sources} />
          </div>
        ))}
      </div>
    </section>
  );
}

function AiCard({ u }: { u: AiUse }) {
  return (
    <div className="border-l-4 border-sky-700 pl-3">
      <p className="flex flex-wrap items-center gap-2 font-semibold">
        {u.title}
        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-normal uppercase text-sky-800">
          <Sparkles size={12} /> AI-researched · check before trying
        </span>
      </p>
      <Steps steps={u.steps} />
      <Cautions list={u.cautions} />
      <ul className="mt-2 space-y-1 text-xs text-slate-600">
        {u.evidence.map((e) => (
          <li key={e.quote}>
            &ldquo;{e.quote.slice(0, 160)}
            {e.quote.length > 160 ? "…" : ""}&rdquo; —{" "}
            <a href={e.url} target="_blank" rel="noreferrer" className="underline">
              PubChem: {e.ingredient}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Steps({ steps }: { steps: Step[] }) {
  return (
    <ol className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
      {steps.map((s, i) => (
        <li key={i} className="flex flex-col items-center border border-slate-300 bg-slate-50 p-2 text-center">
          <span className="self-start font-mono text-[11px] text-slate-500">{i + 1}</span>
          <Pictogram name={s.pict} className="h-16 w-16 text-slate-900" />
          <span className="mt-1 text-sm">{s.text}</span>
        </li>
      ))}
    </ol>
  );
}

function Cautions({ list }: { list: string[] }) {
  if (!list.length) return null;
  return <p className="mt-2 text-sm text-slate-600">Note: {list.join(" ")}</p>;
}

function Sources({ list }: { list: Source[] }) {
  if (!list.length) return null;
  return (
    <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-500">
      {list.map((s) => (
        <a
          key={s.url}
          href={s.url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-0.5 underline"
        >
          {s.label} <ExternalLink size={10} />
        </a>
      ))}
    </p>
  );
}
