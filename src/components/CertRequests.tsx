"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Clock, FileCheck2, FileText, Loader2, RotateCw, Send, Stethoscope } from "lucide-react";
import { Badge, Button, Field, Input, Modal, Notice, Select, Textarea } from "./ui";
import { blobToDataUrl, compressImage, loadFile } from "@/lib/files";
import { blocking, rxChecks } from "@/lib/rxchecks";
import { useStore, who } from "@/lib/store";
import type { CertRequest, CertRoute, RxReading } from "@/lib/types";
import { cn, formatDate, isoDate } from "@/lib/utils";

const STATUS: Record<CertRequest["status"], { label: string; tone: "amber" | "green" | "red" | "slate" }> = {
  // (a leave application is "approved" the moment it is issued; shown as "Issued")
  pending: { label: "With the doctor", tone: "amber" },
  approved: { label: "Signed", tone: "green" },
  rejected: { label: "Not approved", tone: "red" },
  withdrawn: { label: "Withdrawn", tone: "slate" },
};

/** Student side of the certificate workflow: request → AI draft → doctor approves → submit. */
export function CertRequests() {
  const [certs, setCerts] = useState<CertRequest[]>([]);
  const [asking, setAsking] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/certs?userId=${encodeURIComponent(who().userId)}`);
    if (res.ok) setCerts((await res.json()).certs);
  }, []);
  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(load, 15_000); // picks up the doctor's decision
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  const [note, setNote] = useState<{ id: string; tone: "teal" | "red"; text: string } | null>(null);

  async function resend(id: string) {
    const res = await fetch("/api/certs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "resend", id, userId: who().userId }),
    });
    const json = await res.json();
    if (!res.ok) setNote({ id, tone: "red", text: json.error });
    else
      setNote({
        id,
        tone: json.sent ? "teal" : "red",
        text: json.sent
          ? "Sent again. The earlier link no longer works."
          : `Couldn't reach the doctor: ${json.sendError}`,
      });
    load();
  }

  async function withdraw(id: string) {
    if (!confirm("Withdraw this request? The doctor will no longer see it.")) return;
    await fetch("/api/certs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "withdraw", id, userId: who().userId }),
    });
    load();
  }

  const active = certs.filter((c) => c.status !== "withdrawn");

  return (
    <section className="mb-8 border-2 border-slate-900 bg-white">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-slate-900 px-4 py-3">
        <div>
          <p className="label-caption">Sick leave</p>
          <h2 className="font-serif text-xl font-semibold">Medical certificate or leave application</h2>
        </div>
        <Button onClick={() => setAsking(true)}>
          <Stethoscope size={16} /> New request
        </Button>
      </header>
      <ol className="grid gap-px bg-slate-300 text-sm sm:grid-cols-4">
        {[
          ["01", "Attach", "Your prescription, or pick a health-centre doctor."],
          ["02", "Checked", "Your name and dates are checked against the prescription."],
          [
            "03",
            "Issued or signed",
            "A leave application is issued at once; a certificate goes to the doctor to sign.",
          ],
          ["04", "You submit", "Share it. The college scans the QR to verify."],
        ].map(([n, t, d]) => (
          <li key={n} className="bg-white p-3">
            <p className="label-caption">{n}</p>
            <p className="font-semibold">{t}</p>
            <p className="text-slate-600">{d}</p>
          </li>
        ))}
      </ol>
      {active.length > 0 && (
        <ul className="divide-y divide-slate-200 border-t-2 border-slate-900">
          {active.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="font-medium">
                  {formatDate(c.final?.restFrom ?? c.restFrom)} – {formatDate(c.final?.restTo ?? c.restTo)}
                  <span className="ml-2 font-normal text-slate-500">· {c.complaint.slice(0, 60)}</span>
                </p>
                <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <Badge tone={STATUS[c.status].tone}>
                    {c.route === "leave" && c.status === "approved" ? "Issued" : STATUS[c.status].label}
                  </Badge>
                  {c.status === "pending" && <Delivered c={c} />}
                  {c.route === "leave" && (
                    <span>leave application · backed by {c.rx?.reading.doctorName ?? "a"} prescription</span>
                  )}
                  {c.status === "approved" && c.doctor && <span>by {c.doctor.name}</span>}
                  {c.submittedAt && <span>· submitted to {c.addressedTo}</span>}
                  {c.status === "rejected" && <span className="text-red-800">{c.rejectReason}</span>}
                </p>
              </div>
              <div className="flex gap-2">
                <Link
                  href={`/certificate/${c.id}`}
                  className="inline-flex min-h-9 items-center gap-1.5 border border-slate-900 px-3 text-sm font-medium hover:bg-slate-100"
                >
                  <FileCheck2 size={14} />{" "}
                  {c.route === "leave"
                    ? "Open application"
                    : c.status === "approved"
                      ? "Open certificate"
                      : "View draft"}
                </Link>
                {c.status === "pending" && (
                  <>
                    <Button size="sm" variant="secondary" onClick={() => resend(c.id)}>
                      <RotateCw size={14} /> Resend
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => withdraw(c.id)}>
                      Withdraw
                    </Button>
                  </>
                )}
              </div>
              {note?.id === c.id && (
                <p className={`w-full text-xs ${note.tone === "red" ? "text-red-700" : "text-teal-700"}`}>
                  {note.text}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
      <Modal open={asking} onClose={() => setAsking(false)} title="Sick leave">
        <RequestForm
          onDone={(n) => {
            setAsking(false);
            setNote(n);
            load();
          }}
        />
      </Modal>
    </section>
  );
}

/** Whether the doctor was actually reached, and how. */
function Delivered({ c }: { c: CertRequest }) {
  const toDoctor = (c.deliveries ?? []).filter((d) => d.kind === "to-doctor");
  const last = toDoctor.length ? Math.max(...toDoctor.map((d) => d.at)) : c.createdAt;
  const latest = toDoctor.filter((d) => d.at >= last - 60_000);
  const ok = latest.filter((d) => d.ok);
  return (
    <span className={`flex items-center gap-1 ${ok.length ? "" : "text-red-700"}`}>
      <Clock size={12} />
      {ok.length
        ? `sent to ${c.doctorName ?? "the doctor"} by ${ok.map((d) => (d.channel === "email" ? `email (${d.to})` : `WhatsApp (${d.to})`)).join(" and ")}, ${new Date(last).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}`
        : `not delivered to ${c.doctorName ?? "the doctor"} yet${latest[0]?.error ? `: ${latest[0].error}` : ""}`}
    </span>
  );
}

type DoctorOption = { id: string; name: string; clinic: string; via: string[] };
type Photo = { dataUrl: string; label: string };

const ROUTES: { id: CertRoute; title: string; text: string }[] = [
  {
    id: "leave",
    title: "Leave application",
    text: "Issued now from your prescription. No doctor signs it, so it is not a medical certificate.",
  },
  {
    id: "rx-doctor",
    title: "Certificate from the doctor on your prescription",
    text: "Sent to the email/phone printed on the prescription. The doctor signs it.",
  },
  {
    id: "health-centre",
    title: "Certificate from a health-centre doctor",
    text: "Sent to a doctor on the health centre's list. The doctor signs it.",
  },
];

function RequestForm({ onDone }: { onDone: (note: { id: string; tone: "teal" | "red"; text: string }) => void }) {
  const [profile] = useStore("profile");
  const [records] = useStore("records");
  const saved = records.filter((r) => r.type === "prescription" && r.fileKey);
  const [route, setRoute] = useState<CertRoute>("leave");
  const [doctors, setDoctors] = useState<DoctorOption[] | null>(null);
  const [doctorId, setDoctorId] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState(profile.phone || "");
  useEffect(() => {
    let live = true;
    fetch("/api/certs?doctors=1")
      .then((r) => r.json())
      .then((j) => {
        if (!live) return;
        setDoctors(j.doctors);
        if (j.doctors.length === 1) setDoctorId(j.doctors[0].id);
      });
    return () => {
      live = false;
    };
  }, []);
  const today = isoDate();
  const [complaint, setComplaint] = useState("");
  const [since, setSince] = useState("");
  const [mode, setMode] = useState<"in-person" | "teleconsultation">("in-person");
  const [seenOn, setSeenOn] = useState(today);
  const [restFrom, setRestFrom] = useState(today);
  const [restTo, setRestTo] = useState(today);
  const [addressedTo, setAddressedTo] = useState("The Proctor");
  const [purpose, setPurpose] = useState("Leave from classes");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The prescription (for the leave and rx-doctor routes) and what MedCycle read from it.
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [reading, setReading] = useState<{ r: RxReading; reused?: string; model?: string } | null>(null);
  const [reading_busy, setReadingBusy] = useState(false);
  const usesRx = route !== "health-centre";

  async function attach(p: Photo) {
    setPhoto(p);
    setReading(null);
    setError(null);
    setReadingBusy(true);
    const res = await fetch("/api/certs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "rx-read", userId: who().userId, image: p.dataUrl, restFrom, restTo }),
    });
    const json = await res.json();
    setReadingBusy(false);
    if (!res.ok) return setError(json.error ?? "Couldn't read the prescription.");
    setReading({ r: json.reading, reused: json.reused, model: json.model });
    if (json.reading.diagnosis) setComplaint((c) => c || json.reading.diagnosis);
    if (json.reading.date && /^\d{4}-\d{2}-\d{2}$/.test(json.reading.date)) {
      setSeenOn(json.reading.date);
      if (json.reading.date <= today) setRestFrom((f) => (f === today ? json.reading.date : f));
    }
  }

  async function pickSaved(id: string) {
    const rec = saved.find((r) => r.id === id);
    const blob = rec?.fileKey && (await loadFile(rec.fileKey));
    if (!rec || !blob) return setError("That prescription photo isn't on this device any more.");
    attach({ dataUrl: await blobToDataUrl(blob), label: rec.title });
  }

  async function pickFile(file?: File) {
    if (!file) return;
    attach({ dataUrl: await blobToDataUrl(await compressImage(file, 2000, 0.9)), label: file.name });
  }

  const checks =
    reading && profile.name
      ? rxChecks(reading.r, {
          route,
          studentName: profile.name,
          restFrom,
          restTo: restTo < restFrom ? restFrom : restTo,
          today,
          reused: reading.reused,
        })
      : [];
  const failed = blocking(checks);
  const ready = Boolean(profile.name) && (usesRx ? Boolean(reading) && failed.length === 0 : Boolean(doctorId));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/certs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "request",
        route,
        userId: who().userId,
        doctorId: route === "health-centre" ? doctorId : undefined,
        image: usesRx ? photo?.dataUrl : undefined,
        studentContact: { email, whatsapp: whatsapp || profile.phone },
        student: { name: profile.name, usn: profile.studentId, course: profile.course, college: profile.college },
        complaint,
        since: since || undefined,
        consultation: { mode, date: seenOn },
        restFrom,
        restTo,
        addressedTo,
        purpose,
      }),
    });
    const json = await res.json();
    setBusy(false);
    if (!res.ok) return setError(json.error ?? "Couldn't send the request.");
    onDone({
      id: json.cert.id,
      tone: json.issued || json.sent ? "teal" : "red",
      text: json.issued
        ? "Leave application issued. Open it to share or print."
        : json.sent
          ? "Sent to the doctor. You'll see their decision here."
          : `Saved, but the doctor couldn't be reached: ${json.sendError} Try Resend later.`,
    });
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {!profile.name ? (
        <Notice tone="amber">
          Add your name (and USN) in your{" "}
          <Link href="/profile" className="font-medium underline">
            Health profile
          </Link>{" "}
          first. It is checked against the prescription and printed on the document.
        </Notice>
      ) : (
        <p className="text-sm text-slate-600">
          For <strong>{profile.name}</strong>
          {profile.studentId && ` · ${profile.studentId}`}
          {profile.course && ` · ${profile.course}`}
        </p>
      )}

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">What do you need?</legend>
        {ROUTES.map((r) => (
          <label
            key={r.id}
            className={cn(
              "flex cursor-pointer items-start gap-2 border p-2.5 text-sm",
              route === r.id ? "border-slate-900 bg-slate-50" : "border-slate-300",
            )}
          >
            <input
              type="radio"
              name="route"
              checked={route === r.id}
              onChange={() => setRoute(r.id)}
              className="mt-1 accent-slate-900"
            />
            <span>
              <span className="font-medium">{r.title}</span>
              <span className="block text-slate-600">{r.text}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {usesRx ? (
        <Field label="Prescription">
          <div className="space-y-2">
            {saved.length > 0 && (
              <Select value="" onChange={(e) => e.target.value && pickSaved(e.target.value)}>
                <option value="">{photo ? `Using: ${photo.label}` : "Choose a saved prescription"}</option>
                {saved.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                    {r.issueDate && ` · ${formatDate(r.issueDate)}`}
                  </option>
                ))}
              </Select>
            )}
            <label className="inline-flex cursor-pointer items-center gap-1.5 border border-slate-900 px-3 py-1.5 text-sm font-medium hover:bg-slate-100">
              <FileText size={14} /> {saved.length ? "…or upload a photo" : "Upload a photo of it"}
              <input type="file" accept="image/*" className="sr-only" onChange={(e) => pickFile(e.target.files?.[0])} />
            </label>
            {reading_busy && (
              <p className="flex items-center gap-2 text-sm text-slate-600">
                <Loader2 size={14} className="animate-spin" /> Reading the prescription…
              </p>
            )}
            {reading && (
              <ul className="space-y-0.5 border-l-4 border-slate-300 pl-3 text-sm">
                {checks.map((k) => (
                  <li key={k.id} className={k.ok ? "text-teal-800" : k.required ? "text-red-700" : "text-amber-800"}>
                    {k.ok ? "✓" : k.required ? "✗" : "–"} {k.text}
                    {k.id === "contact" &&
                      k.ok &&
                      ` (${[reading.r.email, reading.r.phone].filter(Boolean).join(", ")})`}
                  </li>
                ))}
                {reading.model && /lite/i.test(reading.model) && (
                  <li className="text-xs text-slate-500">
                    Read by a backup AI model; if something is misread, try a clearer photo.
                  </li>
                )}
              </ul>
            )}
          </div>
        </Field>
      ) : (
        <Field label="Doctor">
          {doctors === null ? (
            <p className="text-sm text-slate-500">Loading the health centre&apos;s doctors…</p>
          ) : doctors.length === 0 ? (
            <Notice tone="amber">
              The health centre hasn&apos;t added its doctors yet. Use one of the prescription options above.
            </Notice>
          ) : (
            <Select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} required>
              <option value="">Choose the doctor who saw you</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                  {d.clinic && ` · ${d.clinic}`} (gets it by {d.via.join(" & ")})
                </option>
              ))}
            </Select>
          )}
        </Field>
      )}

      <Field
        label="What were you unwell with?"
        hint={
          route === "leave" ? "Written into your application." : "In your own words. The doctor decides the diagnosis."
        }
      >
        <Textarea
          rows={2}
          value={complaint}
          onChange={(e) => setComplaint(e.target.value)}
          placeholder="e.g. High fever, body ache and sore throat"
          required
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        {route !== "leave" && (
          <>
            <Field label="Unwell since (optional)">
              <Input type="date" value={since} max={today} onChange={(e) => setSince(e.target.value)} />
            </Field>
            <Field label="How did the doctor see you?">
              <Select value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
                <option value="in-person">In person</option>
                <option value="teleconsultation">Teleconsultation (call/video)</option>
              </Select>
            </Field>
            <Field label="Seen on">
              <Input type="date" value={seenOn} max={today} onChange={(e) => setSeenOn(e.target.value)} required />
            </Field>
          </>
        )}
        <Field label="Purpose">
          <Select value={purpose} onChange={(e) => setPurpose(e.target.value)}>
            <option>Leave from classes</option>
            <option>Missed internal assessment</option>
            <option>Missed examination</option>
            <option>Hostel leave</option>
          </Select>
        </Field>
        <Field label={route === "leave" ? "Leave from" : "Rest from"}>
          <Input type="date" value={restFrom} onChange={(e) => setRestFrom(e.target.value)} required />
        </Field>
        <Field label={route === "leave" ? "Leave until" : "Rest until"}>
          <Input type="date" value={restTo} min={restFrom} onChange={(e) => setRestTo(e.target.value)} required />
        </Field>
      </div>
      <Field label="Submit to">
        <Select value={addressedTo} onChange={(e) => setAddressedTo(e.target.value)}>
          <option>The Proctor</option>
          <option>The Head of Department</option>
          <option>The Class Teacher</option>
          <option>The Examination Section</option>
          <option>The Hostel Warden</option>
        </Select>
      </Field>
      {route !== "leave" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Send the signed copy to my email (optional)">
            <Input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </Field>
          <Field label="…or WhatsApp (optional)">
            <Input
              type="tel"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="+91 98xxxxxxxx"
            />
          </Field>
        </div>
      )}
      <p className="text-xs text-slate-500">
        {route === "leave"
          ? "Only use your own, genuine prescription. The application shows the prescription and the checks, and says clearly that no doctor signed it."
          : "The doctor must have actually assessed you. AI only drafts the wording; the doctor checks it, sets the diagnosis and decides whether to sign."}
      </p>
      {error && <Notice tone="red">{error}</Notice>}
      <Button type="submit" className="w-full" disabled={busy || !ready}>
        {busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
        {busy
          ? route === "leave"
            ? "Issuing…"
            : "Drafting and sending…"
          : route === "leave"
            ? "Issue leave application"
            : "Send to the doctor"}
      </Button>
    </form>
  );
}
