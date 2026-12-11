"use client";

import { useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { Button, Field, Input, Notice, Textarea } from "./ui";
import type { CertRequest } from "@/lib/types";
import { formatDate } from "@/lib/utils";

export type Decision =
  | {
      action: "approve";
      attested: boolean;
      final: NonNullable<CertRequest["final"]>;
      doctor?: NonNullable<CertRequest["doctor"]>;
    }
  | { action: "reject"; reason: string };

const PLACEHOLDER = "[diagnosis to be confirmed by the doctor]";

/**
 * The doctor's review of one request: facts from the student, AI-drafted wording to edit,
 * diagnosis and dates, the assessment declaration, then approve or decline.
 * `decide` returns an error message, or null on success.
 */
export function CertReviewForm({
  c,
  signer,
  signerFields,
  blocked,
  decide,
}: {
  c: CertRequest;
  signer?: string;
  /** When the doctor was reached through their prescription: they confirm their own name and registration number. */
  signerFields?: { name: string; reg: string; clinic: string };
  blocked?: string;
  decide: (d: Decision) => Promise<string | null>;
}) {
  const [me, setMe] = useState(signerFields ?? { name: "", reg: "", clinic: "" });
  const [body, setBody] = useState(c.draft);
  const [diagnosis, setDiagnosis] = useState("");
  const [restFrom, setRestFrom] = useState(c.restFrom);
  const [restTo, setRestTo] = useState(c.restTo);
  const [remarks, setRemarks] = useState("");
  const [attested, setAttested] = useState(false);
  const [reason, setReason] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Put the diagnosis into the wording as the doctor types it.
  const bodyWithDx = diagnosis.trim() ? body.split(PLACEHOLDER).join(diagnosis.trim()) : body;

  async function send(d: Decision) {
    setBusy(true);
    setError(null);
    const err = await decide(d);
    setBusy(false);
    if (err) setError(err);
  }

  return (
    <div>
      <dl className="grid gap-2 border-y border-slate-300 py-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="font-mono text-[11px] uppercase text-slate-500">Student reports</dt>
          <dd>
            {c.complaint}
            {c.since && ` (since ${formatDate(c.since)})`}
          </dd>
        </div>
        <div>
          <dt className="font-mono text-[11px] uppercase text-slate-500">Consultation</dt>
          <dd>
            {c.consultation.mode === "teleconsultation" ? "Teleconsultation" : "In person"},{" "}
            {formatDate(c.consultation.date)}
          </dd>
        </div>
        <div>
          <dt className="font-mono text-[11px] uppercase text-slate-500">For</dt>
          <dd>
            {c.purpose} · to {c.addressedTo}
          </dd>
        </div>
        <div>
          <dt className="font-mono text-[11px] uppercase text-slate-500">Drafted by</dt>
          <dd>{c.draftedBy === "ai" ? "AI (check the wording)" : "Standard template"}</dd>
        </div>
      </dl>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <Field label="Diagnosis (your assessment)">
          <Input
            value={diagnosis}
            onChange={(e) => setDiagnosis(e.target.value)}
            placeholder="e.g. Acute viral fever"
          />
        </Field>
        <Field label="Rest from">
          <Input type="date" value={restFrom} onChange={(e) => setRestFrom(e.target.value)} />
        </Field>
        <Field label="Rest until">
          <Input type="date" value={restTo} onChange={(e) => setRestTo(e.target.value)} />
        </Field>
      </div>
      <div className="mt-3">
        <Field
          label="Certificate wording"
          hint="Edit freely. The diagnosis placeholder is filled in from the field above."
        >
          <Textarea
            rows={9}
            value={bodyWithDx}
            onChange={(e) => setBody(e.target.value)}
            className="font-serif text-[15px] leading-relaxed"
          />
        </Field>
      </div>
      <div className="mt-3">
        <Field label="Remarks (optional)">
          <Input
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="e.g. Fit to resume classes from 16 Dec"
          />
        </Field>
      </div>
      {(restFrom !== c.restFrom || restTo !== c.restTo) && (
        <p className="mt-2 text-xs text-amber-800">
          You changed the rest dates. Check the wording mentions the same dates.
        </p>
      )}

      {signerFields && (
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <Field label="Your name">
            <Input value={me.name} onChange={(e) => setMe({ ...me, name: e.target.value })} />
          </Field>
          <Field label="Registration no.">
            <Input
              value={me.reg}
              onChange={(e) => setMe({ ...me, reg: e.target.value })}
              placeholder="e.g. KMC 12345"
            />
          </Field>
          <Field label="Clinic">
            <Input value={me.clinic} onChange={(e) => setMe({ ...me, clinic: e.target.value })} />
          </Field>
        </div>
      )}

      <label className="mt-4 flex items-start gap-2 border-l-4 border-slate-900 bg-slate-50 p-3 text-sm">
        <input
          type="checkbox"
          checked={attested}
          onChange={(e) => setAttested(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-slate-900"
        />
        <span>
          I have assessed this student, and this certificate reflects my own medical opinion.
          {signerFields ? (
            <span className="block text-slate-600">
              It will be signed as {me.name || "…"}, Reg. No. {me.reg || "…"}
              {me.clinic && `, ${me.clinic}`}.
            </span>
          ) : (
            signer && <span className="block text-slate-600">It will be signed as {signer}.</span>
          )}
        </span>
      </label>
      {blocked && <p className="mt-2 text-sm text-red-700">{blocked}</p>}
      {error && (
        <div className="mt-3">
          <Notice tone="red">{error}</Notice>
        </div>
      )}

      {!rejecting ? (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button
            disabled={busy || !attested || Boolean(blocked) || (signerFields && (!me.name.trim() || !me.reg.trim()))}
            onClick={() =>
              send({
                action: "approve",
                attested,
                final: { body: bodyWithDx, diagnosis, restFrom, restTo, remarks },
                ...(signerFields && { doctor: me }),
              })
            }
          >
            <CheckCircle2 size={16} /> Approve and sign
          </Button>
          <Button variant="secondary" onClick={() => setRejecting(true)}>
            <XCircle size={16} /> Decline
          </Button>
        </div>
      ) : (
        <div className="mt-4 space-y-2 border-l-4 border-red-700 bg-red-50 p-3">
          <Field label="Reason (sent to the student)">
            <Input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Please visit the health centre for an examination first."
              autoFocus
            />
          </Field>
          <div className="flex gap-2">
            <Button
              variant="danger"
              disabled={busy || !reason.trim()}
              onClick={() => send({ action: "reject", reason })}
            >
              Decline request
            </Button>
            <Button variant="ghost" onClick={() => setRejecting(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
