import { CheckCircle2, XCircle } from "lucide-react";
import { fingerprint } from "@/lib/certs";
import { readDb } from "@/lib/db";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

/**
 * Public check for colleges: is this certificate genuine? Shows who it was issued to, the rest
 * period and the doctor, but not the diagnosis (that stays between the student and the doctor).
 */
export default async function VerifyPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const c = (await readDb()).certs.find((x) => x.code.toUpperCase() === decodeURIComponent(code).toUpperCase());
  const leave = c?.route === "leave";
  const valid = c && c.status === "approved" && c.final && (c.doctor || leave) && c.fingerprint === fingerprint(c);

  return (
    <div className="mx-auto max-w-lg">
      <p className="label-caption">Certificate check · {decodeURIComponent(code).toUpperCase()}</p>
      {valid && leave ? (
        <section className="mt-3 border-2 border-teal-700 bg-white p-6">
          <p className="flex items-center gap-2 font-serif text-2xl font-semibold text-teal-800">
            <CheckCircle2 /> Genuine leave application
          </p>
          <p className="mt-1 text-sm text-slate-700">
            Issued through MedCycle and unchanged since. <strong>This is not a medical certificate:</strong> no doctor
            signed it. It is backed by a prescription that MedCycle checked.
          </p>
          <dl className="mt-5 space-y-3 text-sm">
            <Row label="Student" value={`${c.student.name}${c.student.usn ? ` · ${c.student.usn}` : ""}`} />
            <Row label="Leave" value={`${formatDate(c.final!.restFrom)} – ${formatDate(c.final!.restTo)}`} />
            <Row
              label="Prescribed by"
              value={
                [c.rx?.reading.doctorName, c.rx?.reading.reg && `Reg. No. ${c.rx.reading.reg}`, c.rx?.reading.clinic]
                  .filter(Boolean)
                  .join(" · ") || "Not readable"
              }
            />
            {c.rx?.reading.date && <Row label="Prescription" value={`Dated ${formatDate(c.rx.reading.date)}`} />}
            <Row label="Checks" value={(c.rx?.checks ?? []).map((k) => `${k.ok ? "✓" : "–"} ${k.text}`).join("\n")} />
            <Row label="Fingerprint" value={c.fingerprint!.slice(0, 16)} mono />
          </dl>
          <p className="mt-5 text-xs text-slate-500">
            To confirm the prescription, contact the clinic named on it. Its contents are not shown here for the
            student&apos;s privacy.
          </p>
        </section>
      ) : valid ? (
        <section className="mt-3 border-2 border-teal-700 bg-white p-6">
          <p className="flex items-center gap-2 font-serif text-2xl font-semibold text-teal-800">
            <CheckCircle2 /> Genuine certificate
          </p>
          <p className="mt-1 text-sm text-slate-600">
            Issued through MedCycle and unchanged since the doctor approved it.
          </p>
          <dl className="mt-5 space-y-3 text-sm">
            <Row label="Student" value={`${c.student.name}${c.student.usn ? ` · ${c.student.usn}` : ""}`} />
            <Row label="Rest advised" value={`${formatDate(c.final!.restFrom)} – ${formatDate(c.final!.restTo)}`} />
            <Row label="Doctor" value={`${c.doctor!.name} · Reg. No. ${c.doctor!.reg}`} />
            {c.route === "rx-doctor" && (
              <Row
                label="Reached via"
                value="Contact printed on the student's prescription. If in doubt, check the registration number with the State Medical Council."
              />
            )}
            {c.doctor!.clinic && <Row label="Clinic" value={c.doctor!.clinic} />}
            <Row
              label="Approved"
              value={new Date(c.decidedAt!).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
            />
            <Row label="Fingerprint" value={c.fingerprint!.slice(0, 16)} mono />
          </dl>
          <p className="mt-5 text-xs text-slate-500">
            Compare these details with the certificate you were given. The diagnosis is not shown here for the
            student&apos;s privacy.
          </p>
        </section>
      ) : (
        <section className="mt-3 border-2 border-red-700 bg-white p-6">
          <p className="flex items-center gap-2 font-serif text-2xl font-semibold text-red-800">
            <XCircle /> Not a valid certificate
          </p>
          <p className="mt-2 text-sm text-slate-700">
            {!c
              ? "No certificate with this code was issued through MedCycle."
              : c.status === "pending"
                ? "This is only a draft. The doctor has not approved it."
                : c.status === "rejected"
                  ? "The doctor did not approve this request."
                  : c.status === "withdrawn"
                    ? "This request was withdrawn by the student."
                    : "The certificate's details have changed since the doctor approved it."}
          </p>
        </section>
      )}
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="grid grid-cols-[7rem_1fr] gap-2 border-b border-dashed border-slate-300 pb-2">
      <dt className="font-mono text-[11px] uppercase text-slate-500">{label}</dt>
      <dd className={`whitespace-pre-line ${mono ? "font-mono" : ""}`}>{value}</dd>
    </div>
  );
}
