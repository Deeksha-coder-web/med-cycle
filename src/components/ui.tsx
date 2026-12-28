"use client";

import {
  useEffect,
  useRef,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Art, type ArtName } from "@/components/art/Art";

type Variant = "primary" | "secondary" | "danger" | "ghost";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-[#B7E4C7] text-[#1B4332] hover:bg-[#a5d9b7] disabled:opacity-40",
  secondary: "bg-white text-slate-900 ring-1 ring-slate-200 hover:bg-slate-100 disabled:opacity-40",
  danger: "bg-emergency disabled:opacity-40",
  ghost: "text-slate-700 hover:bg-slate-100 disabled:opacity-40",
};

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: React.ComponentProps<"button"> & { variant?: Variant; size?: "sm" | "md" | "lg" }) {
  return (
    <button
      {...props}
      className={cn(
        "inline-flex select-none items-center justify-center gap-2 rounded-full font-semibold transition-all hover:-translate-y-px disabled:cursor-not-allowed",
        size === "sm" && "min-h-9 px-3 py-1.5 text-sm",
        size === "md" && "min-h-11 px-4 py-2.5 text-sm",
        size === "lg" && "min-h-14 px-6 py-3 text-base",
        VARIANTS[variant],
        className,
      )}
    />
  );
}

export function LinkButton({
  variant = "primary",
  className,
  ...props
}: React.AnchorHTMLAttributes<HTMLAnchorElement> & { variant?: Variant }) {
  return (
    <a
      {...props}
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold",
        VARIANTS[variant],
        className,
      )}
    />
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("soft-card bg-white p-4 sm:p-5", className)}>{children}</div>;
}

export function PageHeader({
  title,
  subtitle,
  action,
  eyebrow,
  art,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  /** Small monospace caption above the title. */
  eyebrow?: string;
  art?: ArtName;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3 pb-1">
      <div className="flex items-center gap-3">
        {art && <Art name={art} size={58} className="hidden shrink-0 sm:block" title={`${title} illustration`} />}
        <div>
        {eyebrow && <p className="label-caption mb-1">{eyebrow}</p>}
        <h1 className="text-3xl text-slate-900 sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-600 sm:text-base">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-800">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

const inputClass =
  "w-full min-h-11 rounded-xl border border-slate-200 bg-white px-3 py-2 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none sm:text-sm";

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(inputClass, props.className)} />;
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cn(inputClass, props.className)} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cn(inputClass, props.className)} />;
}

const BADGE: Record<string, string> = {
  red: "text-red-700 ring-red-700",
  amber: "text-amber-800 ring-amber-700",
  green: "text-teal-700 ring-teal-700",
  slate: "text-slate-600 ring-slate-400",
  teal: "text-teal-700 ring-teal-700",
};

export function Badge({ tone = "slate", children }: { tone?: keyof typeof BADGE; children: ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-white/70 px-2.5 py-1 text-[11px] font-semibold ring-1",
        BADGE[tone],
      )}
    >
      {children}
    </span>
  );
}

export function Notice({
  tone = "slate",
  children,
}: {
  tone?: "red" | "amber" | "teal" | "slate";
  children: ReactNode;
}) {
  const tones = {
    red: "border-red-700 bg-red-50 text-red-900",
    amber: "border-amber-600 bg-amber-50 text-amber-950",
    teal: "border-teal-700 bg-teal-50 text-teal-950",
    slate: "border-slate-500 bg-slate-100 text-slate-800",
  };
  return (
    <div role={tone === "red" ? "alert" : undefined} className={cn("rounded-2xl border-l-4 p-3 text-sm shadow-sm", tones[tone])}>
      {children}
    </div>
  );
}

export function Empty({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="soft-card flex flex-col items-center border border-dashed border-slate-300 px-6 py-10 text-center">
      <div className="mb-3 text-slate-500">{icon}</div>
      <p className="font-serif text-lg font-semibold text-slate-900">{title}</p>
      {children && <div className="mt-1 text-sm text-slate-600">{children}</div>}
    </div>
  );
}

export function ProgressBar({
  value,
  className,
  tone = "teal",
  label,
}: {
  value: number;
  className?: string;
  tone?: "teal" | "amber" | "violet";
  label?: string;
}) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  const fill = { teal: "bg-teal-700", amber: "bg-amber-500", violet: "bg-slate-700" }[tone];
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn("h-2 overflow-hidden bg-slate-200", className)}
    >
      <div className={cn("h-full transition-[width] duration-500 ease-out", fill)} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  // Only re-run when opening/closing, so typing inside never loses focus.
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      previous?.focus?.();
    };
  }, [open]);
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[1000] flex items-end justify-center bg-slate-950/50 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="animate-rise max-h-[92vh] w-full overflow-y-auto rounded-t-sm border-t-4 border-slate-900 bg-white p-5 focus:outline-none sm:max-w-xl sm:rounded-sm sm:border-2"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-serif text-2xl font-semibold text-slate-900">{title}</h2>
          <button
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100"
            aria-label="Close"
          >
            <X size={20} aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
