"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { NAV_GROUPS } from "@/components/Nav";
import { PageHeader } from "@/components/ui";

export default function MorePage() {
  return (
    <div>
      <PageHeader eyebrow="Index" title="All services" />
      <div className="space-y-6">
        {NAV_GROUPS.map((g) => (
          <section key={g.title} aria-labelledby={`g-${g.title}`}>
            <h2 id={`g-${g.title}`} className="label-caption mb-2">
              {g.title}
            </h2>
            <ul className="border-t border-slate-900 bg-white">
              {g.items.map(({ href, label, icon: Icon }) => (
                <li key={href} className="border-b border-slate-300">
                  <Link
                    href={href}
                    className="flex min-h-14 items-center gap-3 px-4 py-2 font-medium hover:bg-slate-50"
                  >
                    <Icon size={20} strokeWidth={1.5} aria-hidden />
                    <span className="flex-1">{label}</span>
                    <ChevronRight size={18} className="text-slate-500" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="mt-6 text-xs text-slate-500">
        MedCycle gives health information, not medical advice. Your data is stored on this device. Photos you ask AI to
        read are sent to Google Gemini.
      </p>
    </div>
  );
}
