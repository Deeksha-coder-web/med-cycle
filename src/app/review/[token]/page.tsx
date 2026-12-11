"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { CertReviewForm, type Decision } from "@/components/CertReviewForm";
import type { CertRequest } from "@/lib/types";

type Loaded =
  | { state: "loading" }
  | { state: "error"; message: string }
  | {
      state: "ready";
      cert: CertRequest;
      doctor?: { name: string; reg: string; clinic: string; fromPrescription?: boolean };
      rxImage?: string;
    }
  | { state: "done"; cert: CertRequest };

/**
 * Opened by the doctor from the email/WhatsApp message: no app, no login. The one-time link is the
 * doctor's authorisation; it stops working once they decide or the student resends the request.
 */
export default function ReviewPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  const [data, setData] = useState<Loaded>({ state: "loading" });

  useEffect(() => {
    let live = true;
    fetch(`/api/certs?review=${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async (res) => {
        const json = await res.json();
        if (!live) return;
        setData(
          res.ok
            ? { state: "ready", cert: json.cert, doctor: json.doctor, rxImage: json.rxImage }
            : { state: "error", message: json.error ?? "This link is not valid." },
        );
      })
      .catch(() => live && setData({ state: "error", message: "Couldn't load the request. Check your connection." }));
    return () => {
      live = false;
    };
  }, [token]);

  async function decide(d: Decision) {
    const res = await fetch("/api/certs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...d, token }),
    });
    const json = await res.json();
    if (!res.ok) return (json.error as string) ?? "Something went wrong.";
    setData({ state: "done", cert: json.cert });
    return null;
  }

  if (data.state === "loading") {
    return (
      <p className="flex items-center gap-2 text-sm text-slate-600">
        <Loader2 size={16} className="animate-spin" /> Loading the request…
      </p>
    );
  }
  if (data.state === "error") {
    return (
      <div className="mx-auto max-w-lg border-2 border-slate-900 bg-white p-6">
        <p className="font-serif text-xl font-semibold">Link not available</p>
        <p className="mt-2 text-sm text-slate-700">{data.message}</p>
      </div>
    );
  }
  if (data.state === "done") {
    const ok = data.cert.status === "approved";
    return (
      <div className={`mx-auto max-w-lg border-2 bg-white p-6 ${ok ? "border-teal-700" : "border-slate-900"}`}>
        <p className={`flex items-center gap-2 font-serif text-2xl font-semibold ${ok ? "text-teal-800" : ""}`}>
          {ok ? <CheckCircle2 /> : <XCircle />} {ok ? "Certificate signed" : "Request declined"}
        </p>
        <p className="mt-2 text-sm text-slate-700">
          {(() => {
            const sent = (data.cert.deliveries ?? [])
              .filter((d) => d.kind === "to-student" && d.ok)
              .map((d) => (d.channel === "email" ? "email" : "WhatsApp"));
            const where = `It's in ${data.cert.student.name}'s MedCycle app${sent.length ? ` and was sent to them by ${sent.join(" and ")}` : ""}.`;
            return ok
              ? `${where} Their college can verify it with the QR code.`
              : `Your decision and reason are in ${data.cert.student.name}'s MedCycle app${sent.length ? ` and were sent to them by ${sent.join(" and ")}` : ""}.`;
          })()}{" "}
          You can close this page.
        </p>
        {ok && (
          <Link
            href={`/certificate/${data.cert.id}`}
            className="mt-4 inline-block font-mono text-xs uppercase underline"
          >
            View the certificate ({data.cert.code})
          </Link>
        )}
      </div>
    );
  }

  const { cert: c, doctor, rxImage } = data;
  return (
    <div className="mx-auto max-w-3xl">
      <p className="label-caption">Certificate request · {c.code}</p>
      <h1 className="font-serif text-3xl font-semibold">{c.student.name}</h1>
      <p className="mb-4 text-sm text-slate-600">
        {[c.student.usn, c.student.course, c.student.college].filter(Boolean).join(" · ")}
      </p>
      {c.route === "rx-doctor" && (
        <section className="mb-4 border-l-4 border-amber-600 bg-amber-50 p-3 text-sm text-amber-950">
          <p className="font-medium">You were contacted because your details are on this prescription.</p>
          <p>If you didn&apos;t write it, or haven&apos;t seen this student, please decline.</p>
          {rxImage && (
            <details className="mt-2" open>
              <summary className="cursor-pointer font-mono text-xs uppercase">The prescription</summary>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={rxImage}
                alt="The student's prescription"
                className="mt-2 max-h-[32rem] w-full bg-white object-contain ring-1 ring-amber-300"
              />
            </details>
          )}
        </section>
      )}
      <CertReviewForm
        c={c}
        signer={
          doctor ? `${doctor.name}, Reg. No. ${doctor.reg}${doctor.clinic ? `, ${doctor.clinic}` : ""}` : undefined
        }
        signerFields={
          doctor?.fromPrescription ? { name: doctor.name, reg: doctor.reg, clinic: doctor.clinic } : undefined
        }
        blocked={doctor ? undefined : "This link isn't linked to a doctor on the health centre's list."}
        decide={decide}
      />
      <p className="mt-6 text-xs text-slate-500">
        This link was sent only to you and works once. Please don&apos;t forward it.
      </p>
    </div>
  );
}
