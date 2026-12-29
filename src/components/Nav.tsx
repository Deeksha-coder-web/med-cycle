"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bot,
  Building2,
  FileText,
  FlaskConical,
  Home,
  Hospital,
  MapPin,
  Pill,
  Recycle,
  ScrollText,
  Settings,
  ShieldCheck,
  Siren,
  Stethoscope,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { type ArtName } from "./art/Art";
import { cn } from "@/lib/utils";

export const NAV_GROUPS: { title: string; items: { href: string; label: string; icon: LucideIcon; art: ArtName }[] }[] =
  [
    {
      title: "Daily",
      items: [
        { href: "/", label: "Home", icon: Home, art: "home" },
        { href: "/prescriptions", label: "Prescriptions", icon: ScrollText, art: "note" },
        { href: "/medicines", label: "Medicines", icon: Pill, art: "pill" },
      ],
    },
    {
      title: "Get help",
      items: [
        { href: "/hospitals", label: "Hospitals & SOS", icon: Hospital, art: "ambulance" },
        { href: "/assistant", label: "AI assistant", icon: Bot, art: "robot" },
        { href: "/records", label: "Certificates", icon: FileText, art: "doc" },
      ],
    },
    {
      title: "MedCycle",
      items: [
        { href: "/disposal", label: "Dispose & return", icon: Recycle, art: "recycle" },
        { href: "/lab", label: "Reuse & return", icon: FlaskConical, art: "flask" },
        { href: "/campus-simulation", label: "Campus Simulation", icon: Building2, art: "recycle" },
      ],
    },
    {
      title: "You",
      items: [
        { href: "/profile", label: "Health profile", icon: UserRound, art: "idcard" },
        { href: "/settings", label: "Settings & accessibility", icon: Settings, art: "gear" },
        { href: "/staff", label: "Staff console", icon: ShieldCheck, art: "clipboard" },
        { href: "/doctor", label: "Doctor console", icon: Stethoscope, art: "clipboard" },
      ],
    },
  ];

export const NAV = NAV_GROUPS.flatMap((g) => g.items);

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-slate-900 bg-slate-50 px-3 py-6 md:flex">
      <Link href="/" className="mb-6 px-3">
        <Wordmark />
      </Link>
      <nav aria-label="Main" className="-mx-1 flex-1 overflow-y-auto px-1">
        {NAV_GROUPS.map((g) => (
          <div key={g.title} className="mb-4">
            <p className="label-caption mb-1 px-3">{g.title}</p>
            <ul className="space-y-0.5">
              {g.items.map(({ href, label, icon: Icon }) => {
                const active = isActive(pathname, href);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex min-h-10 items-center gap-3 border-l-2 px-3 py-2 text-sm",
                        active
                          ? "border-slate-900 bg-white font-medium text-slate-900"
                          : "border-transparent text-slate-600 hover:bg-white hover:text-slate-900",
                      )}
                    >
                      <Icon size={17} strokeWidth={1.75} aria-hidden />
                      {label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <a
        href="tel:112"
        className="mt-3 flex items-center justify-center gap-2 rounded-sm bg-emergency px-3 py-2.5 font-mono text-sm uppercase tracking-wide"
      >
        <Siren size={16} aria-hidden /> Emergency 112
      </a>
    </aside>
  );
}

/** Shared top bar: brand, service index and accessibility settings. */
export function TopBar() {
  return (
    <header className="sticky top-0 z-[800] flex items-center justify-between border-b border-slate-200/70 bg-slate-50/95 px-4 py-3 backdrop-blur sm:px-6 lg:px-10">
      <Link href="/">
        <Wordmark small />
      </Link>
      <div className="flex items-center gap-1">
        <Link href="/more" className="rounded-full px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-white">Services</Link>
        <Link
          href="/profile"
          className="flex h-10 w-10 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100"
          aria-label="Health profile"
        >
          <UserRound size={20} aria-hidden />
        </Link>
        <Link
          href="/settings"
          className="flex h-10 w-10 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100"
          aria-label="Settings and accessibility"
        >
          <Settings size={20} aria-hidden />
        </Link>
      </div>
    </header>
  );
}

function BottomItem({
  href,
  label,
  icon: Icon,
  pathname,
}: {
  href: string;
  label: string;
  icon: typeof Home;
  pathname: string;
}) {
  const active = isActive(pathname, href);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex min-h-14 flex-col items-center justify-center gap-1 rounded-full px-2 text-[11px] font-semibold transition-all",
        active ? "bg-[#E6F4EA] text-[#1B4332] shadow-sm" : "text-slate-500 hover:bg-white/70 hover:text-slate-900",
      )}
    >
      <Icon size={20} strokeWidth={1.75} aria-hidden />
      {label}
    </Link>
  );
}

export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Primary navigation"
      className="fixed inset-x-0 bottom-0 z-[900] flex justify-center px-3 pb-[max(env(safe-area-inset-bottom),12px)] pt-2"
    >
      <div className="grid w-full max-w-xl grid-cols-4 gap-1 rounded-full border border-white/80 bg-white/90 p-1.5 shadow-[0_8px_24px_rgba(149,157,165,0.22)] backdrop-blur-md">
        <BottomItem href="/" label="Home" icon={Home} pathname={pathname} />
        <BottomItem href="/prescriptions" label="Scan" icon={ScrollText} pathname={pathname} />
        <BottomItem href="/disposal?tab=points" label="Drop-Off Map" icon={MapPin} pathname={pathname} />
        <BottomItem href="/medicines" label="My Med Kit" icon={Pill} pathname={pathname} />
      </div>
    </nav>
  );
}

/** "Rx" mark plus the name, set like the header of a dispensing label. */
export function Wordmark({ small }: { small?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <span
        aria-hidden
        className={cn(
          "flex items-center justify-center border-[1.5px] border-slate-900 font-serif font-semibold italic text-slate-900",
          small ? "h-8 w-8 text-sm" : "h-9 w-9 text-base",
        )}
      >
        Rx
      </span>
      <span className="leading-none">
        <span
          className={cn("block font-serif font-semibold tracking-tight text-slate-900", small ? "text-lg" : "text-xl")}
        >
          MedCycle
        </span>
        {!small && <span className="label-caption mt-1 block text-[10px]">Student dispensary</span>}
      </span>
    </span>
  );
}
