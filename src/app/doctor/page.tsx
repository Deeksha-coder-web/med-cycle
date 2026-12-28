"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Lock, RefreshCw, Stethoscope } from "lucide-react";
import { CertReviewForm, type Decision } from "@/components/CertReviewForm";
import { MessageSetup } from "@/components/MessageSetup";
import { Badge, Button, Card, Empty, Field, Input, Notice, PageHeader } from "@/components/ui";
import type { CertRequest } from "@/lib/types";
import { formatDate } from "@/lib/utils";

const PIN_KEY = "medcycle:doctor-pin";
const DOCTOR_KEY = "medcycle:doctor-profile";
type Doctor = NonNullable<CertRequest["doctor"]>;

const api = (init?: RequestInit) =>
  fetch("/api/certs" + (init ? "" : "?role=doctor"), {
    ...init,
    headers: { "Content-Type": "application/json", "x-doctor-pin": sessionStorage.getItem(PIN_KEY) ?? "" },
  });

/** Doctor console: review AI-drafted certificate requests, edit, approve with name and registration number, or reject. */
export default function DoctorPage() {
  const [certs, setCerts] = useState<CertRequest[] | null>(null);
  const [pinRequired, setPinRequired] = useState(false);
  const [locked, setLocked] = useState(false);
  const [pin, setPin] = useState("");
  const [doctor, setDoctor] = useState<Doctor>({ name: "", reg: "", clinic: "" });
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await api();
    if (res.status === 401) return setLocked(true);
    const json = await res.json();
    setLocked(false);
    setCerts(json.certs);
    setPinRequired(json.pinRequired);
  }, []);

  useEffect(() => {
    const first = setTimeout(() => {
      const saved = localStorage.getItem(DOCTOR_KEY);
      if (saved) setDoctor(JSON.parse(saved));
      load();
    }, 0);
    const t = setInterval(load, 15_000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  const saveDoctor = (d: Doctor) => {
    setDoctor(d);
    localStorage.setItem(DOCTOR_KEY, JSON.stringify(d));
  };

  if (locked) {
    return (
      <div className="mx-auto max-w-sm">
        <PageHeader eyebrow="Health centre" title="Doctor console" />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sessionStorage.setItem(PIN_KEY, pin);
            load();
          }}
          className="space-y-3"
        >
          <Field label="Doctor PIN">
            <Input type="password" value={pin} onChange={(e) => setPin(e.target.value)} autoFocus />
          </Field>
          <Button type="submit" className="w-full">
            <Lock size={14} /> Open console
          </Button>
        </form>
      </div>
    );
  }

  const pending = certs?.filter((c) => c.status === "pending") ?? [];
  const decided = certs?.filter((c) => c.status !== "pending") ?? [];
  const open = certs?.find((c) => c.id === openId);

  return (
    <div>
      <PageHeader
        eyebrow="Health centre"
        title="Doctor console"
        subtitle="For health-centre staff. Doctors normally approve from the link sent to their email or WhatsApp; this console shows every request in one place."
        action={
          <Button variant="secondary" size="sm" onClick={load}>
            <RefreshCw size={14} /> Refresh
          </Button>
        }
      />
      {!pinRequired && certs && (
        <div className="mb-4">
          <Notice tone="amber">
            This console is not locked. Set DOCTOR_PIN in .env.local so only the doctor can approve certificates.
          </Notice>
        </div>
      )}

      {certs && <MessageSetup pin={typeof window === "undefined" ? "" : (sessionStorage.getItem(PIN_KEY) ?? "")} />}

      <Card className="mb-6">
        <h2 className="mb-3 font-semibold">Your details (printed on every certificate you approve)</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Name">
            <Input
              value={doctor.name}
              onChange={(e) => saveDoctor({ ...doctor, name: e.target.value })}
              placeholder="Dr. A. Rao"
            />
          </Field>
          <Field label="Registration no.">
            <Input
              value={doctor.reg}
              onChange={(e) => saveDoctor({ ...doctor, reg: e.target.value })}
              placeholder="KMC 12345"
            />
          </Field>
          <Field label="Clinic">
            <Input
              value={doctor.clinic}
              onChange={(e) => saveDoctor({ ...doctor, clinic: e.target.value })}
              placeholder="RVCE Health Centre"
            />
          </Field>
        </div>
      </Card>

      <h2 className="mb-3 border-b border-slate-900 pb-2 font-serif text-2xl font-semibold">
        Waiting for you <span className="font-mono text-base text-slate-500">({pending.length})</span>
      </h2>
      {certs && pending.length === 0 && <Empty icon={<Stethoscope size={32} />} title="No requests waiting" />}
      <div className="space-y-3">
        {pending.map((c) => (
          <RequestRow key={c.id} c={c} onOpen={() => setOpenId(c.id)} />
        ))}
      </div>

      {open && (
        <Review
          key={open.id}
          c={open}
          doctor={doctor}
          onClose={() => setOpenId(null)}
          onDone={() => (setOpenId(null), load())}
        />
      )}

      {decided.length > 0 && (
        <>
          <h2 className="mb-3 mt-10 border-b border-slate-900 pb-2 font-serif text-xl font-semibold">
            Recent decisions
          </h2>
          <ul className="divide-y divide-slate-200 border-y border-slate-200 text-sm">
            {decided.slice(0, 20).map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  {c.student.name} · {formatDate(c.final?.restFrom ?? c.restFrom)} –{" "}
                  {formatDate(c.final?.restTo ?? c.restTo)}
                </span>
                <span className="flex items-center gap-2">
                  <Badge tone={c.status === "approved" ? "green" : c.status === "rejected" ? "red" : "slate"}>
                    {c.status}
                  </Badge>
                  {c.status === "approved" && (
                    <Link href={`/certificate/${c.id}`} className="font-mono text-xs uppercase underline">
                      {c.code}
                    </Link>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function RequestRow({ c, onOpen }: { c: CertRequest; onOpen: () => void }) {
  return (
    <button
      onClick={onOpen}
      className="block w-full border-2 border-slate-900 bg-white p-4 text-left hover:bg-slate-50"
    >
      <span className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-serif text-lg font-semibold">
          {c.student.name}{" "}
          {c.student.usn && <span className="font-mono text-sm font-normal text-slate-500">{c.student.usn}</span>}
        </span>
        <span className="font-mono text-xs uppercase text-slate-500">
          {new Date(c.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
        </span>
      </span>
      <span className="mt-1 block text-sm text-slate-700">&ldquo;{c.complaint}&rdquo;</span>
      <span className="mt-1 block font-mono text-xs uppercase text-slate-600">
        Rest {formatDate(c.restFrom)} – {formatDate(c.restTo)} · seen{" "}
        {c.consultation.mode === "teleconsultation" ? "by teleconsult" : "in person"} {formatDate(c.consultation.date)}
      </span>
    </button>
  );
}

function Review({
  c,
  doctor,
  onClose,
  onDone,
}: {
  c: CertRequest;
  doctor: Doctor;
  onClose: () => void;
  onDone: () => void;
}) {
  async function decide(d: Decision) {
    const res = await api({ method: "POST", body: JSON.stringify({ ...d, id: c.id, doctor }) });
    const json = await res.json();
    if (!res.ok) return (json.error as string) ?? "Something went wrong.";
    onDone();
    return null;
  }

  return (
    <section
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/40 p-3 sm:p-8"
      role="dialog"
      aria-modal
      aria-label={`Review request from ${c.student.name}`}
    >
      <div className="mx-auto max-w-3xl border-t-4 border-slate-900 bg-white p-5 sm:border-2 sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="label-caption">Certificate request · {c.code}</p>
            <h2 className="font-serif text-2xl font-semibold">{c.student.name}</h2>
            <p className="text-sm text-slate-600">
              {[c.student.usn, c.student.course, c.student.college].filter(Boolean).join(" · ")}
            </p>
          </div>
          <Button size="sm" variant="ghost" onClick={onClose}>
            Close
          </Button>
        </div>
        <CertReviewForm
          c={c}
          signer={doctor.name && doctor.reg ? `${doctor.name}, Reg. No. ${doctor.reg}` : undefined}
          blocked={
            !doctor.name || !doctor.reg
              ? "Add your name and registration number at the top of the console first."
              : undefined
          }
          decide={decide}
        />
      </div>
    </section>
  );
}
