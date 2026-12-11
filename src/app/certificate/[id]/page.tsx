import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { CertActions } from "@/components/CertActions";
import { readDb } from "@/lib/db";
import { rxImageUrl } from "@/lib/rxcert";
import type { CertRequest } from "@/lib/types";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

/** The certificate itself: a watermarked draft until the doctor approves it, then the signed version with a verification QR code. */
export default async function CertificatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = (await readDb()).certs.find((x) => x.id === id);
  if (!c) notFound();

  if (c.route === "leave") return <LeaveApplication c={c} verifyUrl={await verifyUrlFor(c.code)} />;

  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const verifyUrl = `${origin}/verify/${c.code}`;
  const approved = c.status === "approved" && c.final && c.doctor;
  const qr = approved ? await QRCode.toDataURL(verifyUrl, { width: 220, margin: 1 }) : null;
  const body = approved ? c.final!.body : c.draft;
  const restFrom = approved ? c.final!.restFrom : c.restFrom;
  const restTo = approved ? c.final!.restTo : c.restTo;

  return (
    <div>
      <style>{`@media print {
        body * { visibility: hidden !important; }
        #certificate, #certificate * { visibility: visible !important; }
        #certificate { position: absolute; inset: 0 auto auto 0; width: 100%; margin: 0; border: 0; box-shadow: none; background: #fff !important; color: #111 !important; }
      }`}</style>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href="/records" className="font-mono text-xs uppercase tracking-wide text-slate-600 hover:text-slate-900">
          ← Certificates
        </Link>
        {approved && (
          <CertActions
            id={c.id}
            userId={c.userId}
            code={c.code}
            verifyUrl={verifyUrl}
            addressedTo={c.addressedTo}
            submitted={Boolean(c.submittedAt)}
          />
        )}
      </div>

      {c.status === "pending" && (
        <Banner tone="amber">Waiting for the doctor. This draft is not a certificate and cannot be submitted.</Banner>
      )}
      {c.status === "rejected" && <Banner tone="red">The doctor did not approve this request: {c.rejectReason}</Banner>}
      {c.status === "withdrawn" && <Banner tone="slate">You withdrew this request.</Banner>}

      <article
        id="certificate"
        className="relative mx-auto max-w-2xl overflow-hidden border-2 border-slate-900 bg-white p-8 text-slate-900 sm:p-10"
      >
        {!approved && (
          <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="-rotate-[24deg] select-none font-serif text-6xl font-bold uppercase tracking-widest text-red-700/15 sm:text-7xl">
              Draft · not valid
            </span>
          </div>
        )}
        <header className="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
          <div>
            <p className="font-serif text-2xl font-semibold">{c.doctor?.clinic || "Campus Health Centre"}</p>
            {approved && (
              <p className="text-sm">
                {c.doctor!.name} · Reg. No. {c.doctor!.reg}
              </p>
            )}
          </div>
          <div className="text-right font-mono text-xs uppercase">
            <p>No. {c.code}</p>
            <p>{approved ? formatDate(new Date(c.decidedAt!).toISOString().slice(0, 10)) : "Draft"}</p>
          </div>
        </header>

        <h1 className="mt-6 text-center font-serif text-2xl font-semibold uppercase tracking-[0.2em]">
          Medical certificate
        </h1>

        <div className="mt-6 space-y-4 whitespace-pre-line text-[15px] leading-relaxed">{body}</div>

        <dl className="mt-6 grid grid-cols-2 gap-3 border-t border-slate-300 pt-4 text-sm">
          <div>
            <dt className="font-mono text-[11px] uppercase text-slate-500">Student</dt>
            <dd>
              {c.student.name}
              {c.student.usn && ` · ${c.student.usn}`}
            </dd>
          </div>
          <div>
            <dt className="font-mono text-[11px] uppercase text-slate-500">Rest advised</dt>
            <dd>
              {formatDate(restFrom)} – {formatDate(restTo)}
            </dd>
          </div>
          {approved && (
            <div className="col-span-2">
              <dt className="font-mono text-[11px] uppercase text-slate-500">Diagnosis</dt>
              <dd>{c.final!.diagnosis}</dd>
            </div>
          )}
          {approved && c.final!.remarks && (
            <div className="col-span-2">
              <dt className="font-mono text-[11px] uppercase text-slate-500">Remarks</dt>
              <dd>{c.final!.remarks}</dd>
            </div>
          )}
        </dl>

        {approved ? (
          <footer className="mt-8 flex items-end justify-between gap-6">
            <div className="text-sm">
              <p className="font-serif text-lg italic">{c.doctor!.name}</p>
              <p>Registered Medical Practitioner · Reg. No. {c.doctor!.reg}</p>
              <p className="mt-1 text-xs text-slate-600">
                Approved electronically on{" "}
                {new Date(c.decidedAt!).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} via
                MedCycle.
              </p>
              <p className="mt-2 break-all font-mono text-[10px] text-slate-500">
                Fingerprint {c.fingerprint?.slice(0, 16)}
              </p>
            </div>
            <div className="shrink-0 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qr!} alt={`Verification QR code for certificate ${c.code}`} className="h-28 w-28" />
              <p className="mt-1 font-mono text-[10px] uppercase">Scan to verify</p>
            </div>
          </footer>
        ) : (
          <footer className="mt-8 text-sm text-slate-600">
            Signature, registration number and verification code are added only when the doctor approves.
          </footer>
        )}
      </article>

      <p className="mx-auto mt-3 max-w-2xl text-xs text-slate-500">
        {c.draftedBy === "ai" ? "Wording drafted by AI from the student's details" : "Standard wording"}; reviewed
        {approved ? ", edited and approved" : ""} by the doctor
        {c.route === "rx-doctor"
          ? ", who was contacted at the email or phone number printed on the student's prescription"
          : ""}
        . Anyone can check this certificate at {verifyUrl}
      </p>
    </div>
  );
}

async function verifyUrlFor(code: string) {
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}/verify/${code}`;
}

/** The "leave" route: the student's own application, with the prescription and MedCycle's checks attached. No doctor signed it. */
async function LeaveApplication({ c, verifyUrl }: { c: CertRequest; verifyUrl: string }) {
  const qr = await QRCode.toDataURL(verifyUrl, { width: 220, margin: 1 });
  const photo = await rxImageUrl(c.rx?.imageFile);
  const r = c.rx?.reading;
  return (
    <div>
      <style>{`@media print {
        body * { visibility: hidden !important; }
        #certificate, #certificate * { visibility: visible !important; }
        #certificate { position: absolute; inset: 0 auto auto 0; width: 100%; margin: 0; border: 0; box-shadow: none; background: #fff !important; color: #111 !important; }
      }`}</style>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href="/records" className="font-mono text-xs uppercase tracking-wide text-slate-600 hover:text-slate-900">
          ← Certificates
        </Link>
        <CertActions
          id={c.id}
          userId={c.userId}
          code={c.code}
          verifyUrl={verifyUrl}
          addressedTo={c.addressedTo}
          submitted={Boolean(c.submittedAt)}
        />
      </div>

      <article
        id="certificate"
        className="mx-auto max-w-2xl border-2 border-slate-900 bg-white p-8 text-slate-900 sm:p-10"
      >
        <header className="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
          <div>
            <p className="font-serif text-2xl font-semibold">Leave application</p>
            <p className="text-sm">Supported by a doctor&apos;s prescription · not a medical certificate</p>
          </div>
          <div className="text-right font-mono text-xs uppercase">
            <p>No. {c.code}</p>
            <p>{formatDate(new Date(c.createdAt).toISOString().slice(0, 10))}</p>
          </div>
        </header>

        <div className="mt-6 whitespace-pre-line text-[15px] leading-relaxed">{c.final?.body ?? c.draft}</div>

        <section className="mt-8 border-t border-slate-300 pt-4">
          <h2 className="font-mono text-[11px] uppercase text-slate-500">Attached prescription</h2>
          <p className="mt-1 text-sm">
            {r?.doctorName ?? "Doctor"}
            {r?.reg && ` · Reg. No. ${r.reg}`}
            {r?.clinic && ` · ${r.clinic}`}
            {r?.date && ` · ${formatDate(r.date)}`}
          </p>
          <ul className="mt-2 space-y-0.5 text-sm">
            {c.rx?.checks.map((k) => (
              <li key={k.id} className={k.ok ? "text-teal-800" : "text-amber-800"}>
                {k.ok ? "✓" : "–"} {k.text}
              </li>
            ))}
          </ul>
          {photo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={photo}
              alt="Prescription"
              className="mt-3 max-h-[30rem] w-full object-contain ring-1 ring-slate-300"
            />
          )}
        </section>

        <footer className="mt-8 flex items-end justify-between gap-6">
          <p className="text-xs text-slate-600">
            No doctor has signed this. MedCycle read the prescription and checked it against the student&apos;s name and
            the leave dates when it was issued. For a signed medical certificate, the student must ask a doctor.
            <span className="mt-2 block break-all font-mono text-[10px] text-slate-500">
              Fingerprint {c.fingerprint?.slice(0, 16)}
            </span>
          </p>
          <div className="shrink-0 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt={`Verification QR code for ${c.code}`} className="h-28 w-28" />
            <p className="mt-1 font-mono text-[10px] uppercase">Scan to verify</p>
          </div>
        </footer>
      </article>
    </div>
  );
}

function Banner({ tone, children }: { tone: "amber" | "red" | "slate"; children: React.ReactNode }) {
  const cls = {
    amber: "border-amber-600 bg-amber-50 text-amber-950",
    red: "border-red-700 bg-red-50 text-red-900",
    slate: "border-slate-500 bg-slate-50 text-slate-800",
  }[tone];
  return <p className={`mx-auto mb-4 max-w-2xl border-l-4 px-4 py-3 text-sm ${cls}`}>{children}</p>;
}
