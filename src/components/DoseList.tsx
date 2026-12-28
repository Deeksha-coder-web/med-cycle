"use client";

import { Check } from "lucide-react";
import { overLimitWarning } from "@/lib/drugs";
import { dosesFor, type DoseSlot } from "@/lib/doses";
import { useStore } from "@/lib/store";
import { cn, formatTime, isoDate } from "@/lib/utils";

/** Today's dose slots plus a toggle that warns before going over a daily limit. */
export function useTodayDoses() {
  const [medicines] = useStore("medicines");
  const [doses, setDoses] = useStore("doses");
  const slots = dosesFor(medicines, doses);

  function toggle(slot: DoseSlot) {
    if (!slot.taken) {
      const warning = overLimitWarning(slot.med, medicines, doses, isoDate());
      if (warning && !confirm(warning + "\n\nMark it as taken anyway?")) return;
    }
    setDoses((prev) => {
      const next = { ...prev };
      if (slot.taken) delete next[slot.key];
      else next[slot.key] = Date.now();
      return next;
    });
  }

  return { slots, toggle };
}

/** Today's schedule as a ruled table: time, medicine, taken box. */
export function DoseList() {
  const { slots, toggle } = useTodayDoses();

  if (!slots.length) {
    return <p className="rounded-2xl bg-slate-50 px-4 py-5 text-sm text-slate-500">No doses scheduled for today.</p>;
  }

  return (
    <ul className="space-y-2">
      {slots.map((s) => (
        <li key={s.key} className={cn("flex items-center gap-3 rounded-2xl bg-slate-50 px-3 py-3 transition", s.taken && "bg-[#E6F4EA]/70")}>
          <span className={cn("w-16 shrink-0 font-mono text-xs", s.overdue ? "text-red-700" : "text-slate-500")}>
            {formatTime(s.time)}
          </span>
          <div className="min-w-0 flex-1">
            <p
              className={cn("truncate text-sm", s.taken ? "text-slate-400 line-through" : "font-medium text-slate-900")}
            >
              {s.med.name} {s.med.strength && <span className="font-normal text-slate-500">{s.med.strength}</span>}
            </p>
            {(s.overdue || s.med.instructions) && (
              <p className={cn("truncate text-xs", s.overdue ? "text-red-700" : "text-slate-500")}>
                {s.overdue ? "Missed? Check before taking a late dose." : s.med.instructions}
              </p>
            )}
          </div>
          <button
            onClick={() => toggle(s)}
            aria-label={s.taken ? `Mark ${s.med.name} as not taken` : `Mark ${s.med.name} as taken`}
            aria-pressed={s.taken}
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors",
              s.taken
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-400 text-transparent hover:border-slate-900",
            )}
          >
            <Check size={16} strokeWidth={2.5} />
          </button>
        </li>
      ))}
    </ul>
  );
}
