import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A card drawn like a chemist's dispensing label: reference line, drug name,
 * strength and form, a rule, then the directions in capitals.
 */
export function PharmacyLabel({
  reference,
  date,
  name,
  detail,
  direction,
  note,
  tone = "ink",
  children,
  className,
}: {
  reference: string;
  date?: string;
  name: ReactNode;
  detail?: string;
  direction?: string;
  note?: string;
  tone?: "ink" | "red";
  children?: ReactNode;
  className?: string;
}) {
  const red = tone === "red";
  return (
    <div className={cn("bg-white p-1", className)}>
      <div className={cn("border-2 p-4 sm:p-5", red ? "border-red-700" : "border-slate-900")}>
        <div
          className={cn(
            "flex justify-between gap-3 font-mono text-[11px] uppercase tracking-wide",
            red ? "text-red-700" : "text-slate-600",
          )}
        >
          <span>{reference}</span>
          {date && <span suppressHydrationWarning>{date}</span>}
        </div>
        <p className="mt-2 font-serif text-3xl font-semibold leading-tight text-slate-900 sm:text-4xl">{name}</p>
        {detail && <p className="mt-1 font-mono text-xs uppercase tracking-wide text-slate-600">{detail}</p>}
        {(direction || note) && <div className={cn("my-3 border-t-2", red ? "border-red-700" : "border-slate-900")} />}
        {direction && (
          <p
            className={cn(
              "font-mono text-sm font-medium uppercase tracking-wide",
              red ? "text-red-700" : "text-slate-900",
            )}
          >
            {direction}
          </p>
        )}
        {note && <p className="mt-0.5 text-sm text-slate-600">{note}</p>}
        {children && <div className="mt-4">{children}</div>}
      </div>
    </div>
  );
}
