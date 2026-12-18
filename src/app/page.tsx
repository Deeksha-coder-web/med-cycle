"use client";

import Link from "next/link";
import {
  ArrowRight,
  Bot,
  FileText,
  FlaskConical,
  Hospital,
  Phone,
  Pill,
  Recycle,
  ScrollText,
  type LucideIcon,
} from "lucide-react";
import { DoseList, useTodayDoses } from "@/components/DoseList";
import { PharmacyLabel } from "@/components/PharmacyLabel";
import { InstallCard } from "@/components/Pwa";
import { IntakeToday } from "@/components/Safety";
import { useHydrated, useStore } from "@/lib/store";
import { expiryState, formatDate, formatTime, isoDate } from "@/lib/utils";

const ACTIONS: { href: string; label: string; hint: string; icon: LucideIcon }[] = [
  { href: "/prescriptions", label: "Upload prescriptions", hint: "Read, schedule and remind", icon: ScrollText },
  { href: "/medicines?add=1", label: "Add a medicine", hint: "Scan a pack or type it in", icon: Pill },
  { href: "/assistant", label: "Ask a question", hint: "AI health assistant", icon: Bot },
  { href: "/hospitals", label: "Nearest hospital", hint: "Sorted by driving time", icon: Hospital },
  { href: "/records", label: "Certificates", hint: "Medical leave records", icon: FileText },
  { href: "/lab", label: "Reuse a medicine", hint: "Other uses before you throw it", icon: FlaskConical },
  { href: "/disposal?tab=return", label: "Return medicines", hint: "Safe take-back", icon: Recycle },
];

export default function Home() {
  const hydrated = useHydrated();
  const [profile] = useStore("profile");
  const hour = new Date().getHours();
  // The page is pre-built, so the time of day is only known once it's open in the browser.
  const greeting = !hydrated ? "Hello" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const first = profile.name.split(" ")[0];

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-900 pb-4">
        <div>
          <p className="label-caption" suppressHydrationWarning>
            {new Date().toLocaleDateString("en-IN", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </p>
          <h1 className="mt-1 text-3xl text-slate-900 sm:text-4xl">
            {greeting}
            {hydrated && first ? `, ${first}` : ""}
          </h1>
        </div>
        <a
          href="tel:112"
          className="flex min-h-11 items-center gap-2 rounded-sm border-2 border-red-700 px-4 py-2 font-mono text-sm uppercase tracking-wide text-red-700 hover:bg-emergency"
        >
          <Phone size={15} aria-hidden /> Emergency 112
        </a>
      </header>

      <InstallCard dismissible />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <section aria-labelledby="next-dose">
          <h2 id="next-dose" className="label-caption mb-2">
            Next dose
          </h2>
          {hydrated ? <NextDose /> : <div className="h-64 animate-pulse bg-slate-200" />}
        </section>

        <section aria-labelledby="schedule">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 id="schedule" className="label-caption">
              Today&apos;s schedule
            </h2>
            <Link
              href="/medicines"
              className="font-mono text-xs uppercase tracking-wide text-slate-900 underline underline-offset-4"
            >
              All medicines
            </Link>
          </div>
          {hydrated ? <DoseList /> : <p className="text-sm text-slate-500">Loading…</p>}
          {hydrated && <ExpiryList />}
          {hydrated && <IntakeSection />}
        </section>
      </div>

      <section aria-labelledby="services">
        <h2 id="services" className="label-caption mb-2">
          Services
        </h2>
        <ul className="grid border-l border-t border-slate-900 sm:grid-cols-2 lg:grid-cols-3">
          {ACTIONS.map(({ href, label, hint, icon: Icon }, i) => (
            <li key={href} className="border-b border-r border-slate-900">
              <Link
                href={href}
                className="group flex h-full items-center gap-4 bg-white p-4 hover:bg-slate-900 hover:text-white"
              >
                <span className="font-mono text-xs text-slate-400 group-hover:text-slate-400">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <Icon size={22} strokeWidth={1.5} aria-hidden className="shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{label}</span>
                  <span className="block text-xs text-slate-500 group-hover:text-slate-300">{hint}</span>
                </span>
                <ArrowRight size={16} aria-hidden className="text-slate-400 group-hover:text-white" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** The next dose due today, set as a dispensing label with a "mark taken" action. */
function NextDose() {
  const { slots, toggle } = useTodayDoses();
  const [medicines] = useStore("medicines");
  const today = new Date()
    .toLocaleDateString("en-IN", { day: "2-digit", month: "2-digit", year: "2-digit" })
    .replace(/\//g, ".");
  const next = slots.find((s) => !s.taken);

  if (!medicines.some((m) => m.status === "active")) {
    return (
      <PharmacyLabel
        reference="Rx · Not yet dispensed"
        date={today}
        name="No medicines yet"
        note="Upload your prescriptions and MedCycle will read them, build your schedule and remind you."
      >
        <Link
          href="/prescriptions"
          className="inline-flex min-h-11 items-center bg-slate-900 px-4 font-mono text-sm uppercase tracking-wide text-white hover:bg-slate-700"
        >
          Upload prescription
        </Link>
      </PharmacyLabel>
    );
  }
  if (!next) {
    return (
      <PharmacyLabel
        reference="Rx · Today"
        date={today}
        name={slots.length ? "All doses taken" : "Nothing scheduled"}
        direction={slots.length ? `${slots.length} of ${slots.length} doses recorded` : "No timed doses today"}
        note="Medicines marked “as needed” can be logged from the Medicines page."
      />
    );
  }

  const m = next.med;
  const units = m.unitsPerDose ?? 1;
  const unitWord = m.form === "tablet" || m.form === "capsule" ? `${m.form}${units > 1 ? "s" : ""}` : "dose";
  return (
    <PharmacyLabel
      reference={`Rx · ${m.id.slice(0, 6)}`}
      date={today}
      tone={next.overdue ? "red" : "ink"}
      name={m.name}
      detail={[m.strength, m.form].filter(Boolean).join(" · ")}
      direction={`Take ${units} ${unitWord} ${next.overdue ? `· was due ${formatTime(next.time)}` : `at ${formatTime(next.time)}`}`}
      note={m.instructions}
    >
      <button
        onClick={() => toggle(next)}
        className="inline-flex min-h-11 w-full items-center justify-center bg-slate-900 px-4 font-mono text-sm uppercase tracking-wide text-white hover:bg-slate-700 sm:w-auto"
      >
        Mark as taken
      </button>
    </PharmacyLabel>
  );
}

/** Expired and soon-to-expire medicines, linking to the return flow. */
function ExpiryList() {
  const [medicines] = useStore("medicines");
  const rows = medicines
    .filter((m) => m.status === "active" || m.status === "not-needed")
    .map((m) => ({ m, state: m.status === "not-needed" ? "return" : expiryState(m.expiry) }))
    .filter((r) => r.state === "expired" || r.state === "soon" || r.state === "return");
  if (!rows.length) return null;
  return (
    <div className="mt-6">
      <h3 className="label-caption mb-2">Needs attention</h3>
      <ul className="border-t border-slate-900">
        {rows.map(({ m, state }) => (
          <li key={m.id} className="border-b border-dashed border-slate-300">
            <Link href={`/disposal?med=${m.id}`} className="flex items-center gap-3 py-2.5 hover:bg-white">
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{m.name}</span>
              <span
                className={`font-mono text-xs uppercase tracking-wide ${state === "expired" ? "text-red-700" : state === "soon" ? "text-amber-700" : "text-slate-600"}`}
              >
                {state === "expired"
                  ? `Expired ${formatDate(m.expiry)}`
                  : state === "soon"
                    ? `Expires ${formatDate(m.expiry)}`
                    : "Ready to return"}
              </span>
              <ArrowRight size={14} aria-hidden className="text-slate-400" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function IntakeSection() {
  const [medicines] = useStore("medicines");
  const [doses] = useStore("doses");
  const has = Object.keys(doses).some(
    (k) => k.startsWith(isoDate() + "|") && medicines.find((m) => k.includes(m.id))?.ingredients,
  );
  if (!has) return null;
  return (
    <div className="mt-6">
      <h3 className="label-caption mb-2">Today&apos;s intake against daily limits</h3>
      <IntakeToday compact />
    </div>
  );
}
