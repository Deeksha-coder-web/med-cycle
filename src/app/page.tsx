"use client";

import Link from "next/link";
import { ArrowRight, Bell, Bot, Building2, FileText, FlaskConical, Hospital, Phone, Pill, Recycle, ScrollText, Search, ScanLine, type LucideIcon } from "lucide-react";
import { Art } from "@/components/art/Art";
import { DoseList, useTodayDoses } from "@/components/DoseList";
import { PharmacyLabel } from "@/components/PharmacyLabel";
import { InstallCard } from "@/components/Pwa";
import { IntakeToday } from "@/components/Safety";
import { Button } from "@/components/ui";
import { adherence } from "@/lib/doses";
import { useHydrated, useStore } from "@/lib/store";
import { expiryState, formatDate, formatTime, isoDate } from "@/lib/utils";

const ACTIONS: { href: string; label: string; hint: string; icon: LucideIcon }[] = [
  { href: "/prescriptions", label: "Upload prescriptions", hint: "Read, schedule and remind", icon: ScrollText },
  { href: "/medicines?add=1&scan=pack", label: "Scan a medicine pack", hint: "Read visible pack details into your med kit", icon: Pill },
  { href: "/assistant", label: "Ask a question", hint: "AI health assistant", icon: Bot },
  { href: "/hospitals", label: "Nearest hospital", hint: "Sorted by driving time", icon: Hospital },
  { href: "/records", label: "Certificates", hint: "Medical leave records", icon: FileText },
  { href: "/lab", label: "Reuse & return", hint: "Check leftover medicine and packaging", icon: FlaskConical },
  { href: "/disposal?tab=return", label: "Return medicines", hint: "Safe take-back", icon: Recycle },
  { href: "/campus-simulation", label: "Campus Simulation", hint: "Interactive MedBox presentation", icon: Building2 },
];

export default function Home() {
  const hydrated = useHydrated();
  const [profile] = useStore("profile");
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const first = profile.name.split(" ")[0];

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-3 pb-1">
        <div>
          <p className="text-sm font-semibold text-slate-500" suppressHydrationWarning>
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
        <div className="flex items-center gap-3">
          <Link href="/profile" className="flex h-11 w-11 items-center justify-center rounded-full bg-[#F3E8FD] font-bold text-[#3C096C]" aria-label="Open your health profile" title="Open health profile">{first?.slice(0,1).toUpperCase() || "M"}</Link>
          <a href="tel:112" aria-label="Emergency 112" className="flex h-11 w-11 items-center justify-center rounded-full bg-red-50 text-red-700" title="Emergency 112"><Phone size={18} aria-hidden /></a>
        </div>
      </header>

      <p className="-mt-4 text-sm text-slate-500">Small steps toward safer medicine use and less waste.</p>

      <InstallCard dismissible />

      <form action="/medicines" className="soft-input flex items-center gap-3 px-4 py-3">
        <Search size={19} className="shrink-0 text-slate-500" aria-hidden />
        <input name="search" aria-label="Search medicines" placeholder="Search medicine name or strip..." className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-400" />
        <button className="rounded-full bg-slate-100 px-4 py-2 text-xs font-bold text-slate-700">Search</button>
      </form>

      <section aria-labelledby="scan-options">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <p className="mb-1 text-sm font-bold text-[#347650]">YOUR MEDICINE, UNDERSTOOD</p>
            <h2 id="scan-options" className="text-2xl font-bold tracking-tight text-[#2D3142] sm:text-3xl">What would you like to scan?</h2>
          </div>
          <Art name="shield" size={62} className="hidden sm:block" title="Medicine safety character" />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Link href="/prescriptions" className="soft-card soft-card--mint group flex min-h-48 items-center justify-between gap-4 p-6 transition hover:-translate-y-1" aria-label="Scan a prescription">
            <div>
              <span className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/80 text-[#1B4332]"><ScrollText size={22} /></span>
              <h3 className="text-xl font-bold text-[#1B4332]">Scan prescription</h3>
              <p className="mt-2 max-w-sm text-sm text-slate-600">Read dosage, frequency, timings and instructions, then add the schedule to your med kit.</p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-[#1B4332]">Open prescription scanner <ArrowRight size={16} /></span>
            </div>
            <Art name="shield" size={82} className="shrink-0" title="Prescription scanner" />
          </Link>
          <Link href="/medicines?add=1&scan=pack" className="soft-card soft-card--lavender group flex min-h-48 items-center justify-between gap-4 p-6 transition hover:-translate-y-1" aria-label="Scan a medicine pack">
            <div>
              <span className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/80 text-[#3C096C]"><ScanLine size={22} /></span>
              <h3 className="text-xl font-bold text-[#3C096C]">Scan medicine pack</h3>
              <p className="mt-2 max-w-sm text-sm text-slate-600">Read the name and visible pack details only, then save the medicine directly to your med kit.</p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-[#3C096C]">Open medicine scanner <ArrowRight size={16} /></span>
            </div>
            <Art name="pill" size={82} className="shrink-0" title="Medicine pack scanner" />
          </Link>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2" aria-label="Explore MedCycle">
        <Link href="/lab" className="soft-card soft-card--lavender group flex min-h-44 items-center justify-between gap-3 p-5 transition hover:-translate-y-0.5">
          <div><h2 className="text-xl font-bold text-[#3C096C]">Reuse &amp; return</h2><p className="mt-2 max-w-xs text-sm text-slate-600">Check the expiry and condition of leftover medicine.</p><span className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-[#3C096C]">Check a medicine <ArrowRight size={16} /></span></div>
          <Art name="sprout" size={76} className="shrink-0" title="Sprout research character" />
        </Link>
        <Link href="/disposal" className="soft-card soft-card--peach group flex min-h-44 items-center justify-between gap-3 p-5 transition hover:-translate-y-0.5">
          <div><h2 className="text-xl font-bold text-[#2D3142]">Disposal Guide</h2><p className="mt-2 max-w-xs text-sm text-slate-600">Check the guidance and find verified collection points.</p><span className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-[#1B4332]">Find a drop-off <ArrowRight size={16} /></span></div>
          <Art name="recycle" size={76} className="shrink-0" title="Medicine recycling character" />
        </Link>
      </section>

      <ReminderCard />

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
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ACTIONS.map(({ href, label, hint, icon: Icon }, i) => (
            <li key={href}>
              <Link
                href={href}
                className="soft-card group flex h-full items-center gap-4 bg-white p-4 transition hover:-translate-y-0.5 hover:shadow-md"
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

function ReminderCard() {
  const hydrated = useHydrated();
  const [settings, setSettings] = useStore("settings");
  const [medicines] = useStore("medicines");
  const [doses] = useStore("doses");
  const { slots } = useTodayDoses();
  const next = slots.find((slot) => !slot.taken);
  const rate = hydrated ? adherence(medicines, doses, 7) : null;

  async function toggle() {
    if (settings.remindersOn) {
      setSettings({ ...settings, remindersOn: false });
      return;
    }
    if (typeof Notification !== "undefined") {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") return;
    }
    setSettings({ ...settings, remindersOn: true });
  }

  return (
    <section className="soft-card soft-card--sky flex flex-wrap items-center justify-between gap-4 p-5" aria-labelledby="reminder-card-title">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#347650] shadow-sm"><Bell size={22} aria-hidden /></span>
        <div>
          <h2 id="reminder-card-title" className="text-lg font-bold">Medicine reminders</h2>
          <p className="text-sm text-slate-600">
            {next ? `Next: ${next.med.name} at ${formatTime(next.time)}` : slots.length ? "All today’s doses are recorded" : "Add exact times to start a schedule"}
            {rate !== null && ` · ${rate}% taken this week`}
          </p>
        </div>
      </div>
      <Button size="sm" variant={settings.remindersOn ? "secondary" : "primary"} onClick={toggle}>
        <Bell size={15} aria-hidden /> {settings.remindersOn ? "Reminders on" : "Turn on reminders"}
      </Button>
    </section>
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
        note="No timed doses are set. Check prescription instructions; as-needed medicines can be logged from the Medicines page."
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
