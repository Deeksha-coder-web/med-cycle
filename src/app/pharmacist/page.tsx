"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Printer } from "lucide-react";
import { Interactions, toInput } from "@/components/Interactions";
import { formatMg } from "@/lib/drugs";
import { useHydrated, useStore } from "@/lib/store";
import { formatDate, formatTime } from "@/lib/utils";

/**
 * A plain, large-text summary to hand a pharmacist (or doctor) on the phone screen or on paper:
 * what you take, what's in it, allergies, and the question you want answered.
 */
export default function PharmacistPage() {
  const hydrated = useHydrated();
  const [medicines] = useStore("medicines");
  const [profile] = useStore("profile");
  const [question, setQuestion] = useState("");
  if (!hydrated) return null;
  const current = medicines.filter((m) => m.status === "active");
  const today = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex items-center justify-between gap-2 print:hidden">
        <Link href="/medicines" className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900">
          <ArrowLeft size={16} /> Medicines
        </Link>
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-sm border border-slate-900 px-3 py-1.5 text-sm"
        >
          <Printer size={16} /> Print or save as PDF
        </button>
      </div>

      <div className="rounded-sm border-2 border-slate-900 bg-white p-5 text-slate-900 print:border-0 print:p-0">
        <p className="label-caption">For the pharmacist · {today}</p>
        <h1 className="mt-1 text-3xl">{profile.name || "Student"}</h1>
        <p className="mt-1 text-base">
          {[profile.studentId && `USN ${profile.studentId}`, profile.college, profile.bloodGroup && `Blood group ${profile.bloodGroup}`].filter(Boolean).join(" · ")}
        </p>
        {profile.phone && <p className="mt-1 text-sm text-slate-700">Phone: {profile.phone}</p>}
        {profile.conditions && <p className="mt-2 rounded-sm bg-amber-50 px-3 py-2 text-base text-amber-950">Chronic conditions: {profile.conditions}</p>}
        <p className="mt-3 rounded-sm bg-red-50 px-3 py-2 text-lg font-semibold text-red-900">
          Allergies: {profile.allergies?.trim() || "not recorded in the app (please ask me)"}
        </p>

        <h2 className="mt-5 border-b-2 border-slate-900 pb-1 text-xl">Medicines I take now</h2>
        {current.length === 0 ? (
          <p className="mt-2 text-lg">None.</p>
        ) : (
          <ul className="divide-y divide-slate-300">
            {current.map((m) => (
              <li key={m.id} className="py-3">
                <p className="text-xl font-semibold">
                  {m.name}
                  {m.strength ? ` ${m.strength}` : ""} <span className="text-base font-normal">({m.form})</span>
                </p>
                {m.ingredients?.length ? (
                  <p className="text-base">
                    {m.ingredients.map((i) => (i.mg ? `${i.name} ${formatMg(i.mg)}` : i.name)).join(" + ")}
                  </p>
                ) : null}
                <p className="text-base text-slate-700">
                  {m.times.length ? m.times.map(formatTime).join(", ") : "As needed"}
                  {m.unitsPerDose && m.unitsPerDose > 1 ? ` · ${m.unitsPerDose} at a time` : ""}
                  {m.endDate ? ` · until ${formatDate(m.endDate)}` : ""}
                  {m.batch ? ` · batch ${m.batch}` : ""}
                </p>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-5 empty:hidden">
          <Interactions meds={current.map(toInput)} title="Interactions to check" />
        </div>

        <h2 className="mt-5 border-b-2 border-slate-900 pb-1 text-xl">My question</h2>
        <textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="e.g. Can I take a cold tablet with these? Is there a cheaper generic?"
          rows={3}
          className="mt-2 w-full rounded-sm border border-slate-400 p-2 text-lg print:hidden"
        />
        {question && <p className="mt-2 hidden whitespace-pre-wrap text-lg print:block">{question}</p>}
        <p className="mt-4 text-xs text-slate-500">Made with MedCycle from the student&apos;s own records.</p>
      </div>
    </div>
  );
}
