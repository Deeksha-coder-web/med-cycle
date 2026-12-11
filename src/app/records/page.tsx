"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Copy, Download, FileText, Plus, Printer, Share2, Trash2 } from "lucide-react";
import { CertRequests } from "@/components/CertRequests";
import { PhotoInput } from "@/components/PhotoInput";
import { Badge, Button, Card, Empty, Field, Input, Modal, Notice, PageHeader, Select, Textarea } from "@/components/ui";
import { compressImage, deleteFile, loadFile, saveFile } from "@/lib/files";
import { useHydrated, useStore } from "@/lib/store";
import type { HealthRecord, RecordType } from "@/lib/types";
import { cn, daysUntil, downloadText, formatDate, isoDate, uid } from "@/lib/utils";

const TYPES: { value: RecordType; label: string }[] = [
  { value: "certificate", label: "Medical certificate" },
  { value: "prescription", label: "Prescription" },
  { value: "report", label: "Lab / test report" },
  { value: "vaccination", label: "Vaccination record" },
  { value: "other", label: "Other" },
];

export default function RecordsPage() {
  return (
    <Suspense>
      <Records />
    </Suspense>
  );
}

function Records() {
  const hydrated = useHydrated();
  const params = useSearchParams();
  const [records, setRecords] = useStore("records");
  const [filter, setFilter] = useState<RecordType | "all">("all");
  const [adding, setAdding] = useState(false);
  const [viewing, setViewing] = useState<string | null>(params.get("open"));
  const [letterFor, setLetterFor] = useState<HealthRecord | null | undefined>(undefined);

  const list = records.filter((r) => filter === "all" || r.type === filter);
  const open = records.find((r) => r.id === viewing);

  async function remove(r: HealthRecord) {
    if (!confirm(`Delete "${r.title}"? This removes it from this device.`)) return;
    if (r.fileKey) await deleteFile(r.fileKey);
    setRecords((prev) => prev.filter((x) => x.id !== r.id));
    setViewing(null);
  }

  return (
    <div>
      <PageHeader
        art="doc"
        title="Certificates & records"
        subtitle="Request a signed certificate from the health centre, and keep prescriptions and reports in one place."
        action={
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setLetterFor(null)}>
              <FileText size={16} /> Leave letter
            </Button>
            <Button onClick={() => setAdding(true)}>
              <Plus size={16} /> Add
            </Button>
          </div>
        }
      />

      <CertRequests />

      <div className="mb-4 flex flex-wrap gap-1.5">
        {[{ value: "all" as const, label: "All" }, ...TYPES].map((t) => (
          <button
            key={t.value}
            onClick={() => setFilter(t.value)}
            className={cn(
              "rounded-full px-3 py-1 text-sm font-medium ring-1",
              filter === t.value
                ? "bg-teal-700 text-white ring-teal-700"
                : "bg-white text-slate-600 ring-slate-300 hover:bg-slate-50",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {hydrated && list.length === 0 ? (
        <Empty icon={<FileText size={36} />} title="Nothing saved yet">
          Add a photo or PDF of a certificate from your doctor or campus health centre.
        </Empty>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((r) => (
            <RecordCard key={r.id} record={r} onOpen={() => setViewing(r.id)} />
          ))}
        </div>
      )}

      <Card className="mt-8">
        <h2 className="text-lg font-semibold">Getting a medical certificate</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-700">
          <li>
            See a registered doctor: your campus health centre, a government hospital OPD, or your own doctor. A
            certificate can only be issued after a real consultation.
          </li>
          <li>
            Ask for the dates you were unwell and whether you&apos;re fit to resume classes. Some colleges want both a
            sickness certificate and a fitness certificate.
          </li>
          <li>
            Check that it has the doctor&apos;s name, <strong>registration number</strong>, signature and stamp, your
            name, the diagnosis or reason, and the dates.
          </li>
          <li>
            Photograph it and save it here. Then use the <strong>Leave letter</strong> button to write your application
            to the college.
          </li>
        </ol>
        <p className="mt-2 text-xs text-slate-500">
          MedCycle doesn&apos;t issue certificates. Only a doctor can: use the request above, or save one you were given
          on paper.
        </p>
      </Card>

      <Modal open={adding} onClose={() => setAdding(false)} title="Add record">
        {adding && (
          <AddRecord
            onSave={(r) => {
              setRecords((prev) => [r, ...prev]);
              setAdding(false);
            }}
          />
        )}
      </Modal>

      <Modal open={!!open} onClose={() => setViewing(null)} title={open?.title ?? ""}>
        {open && (
          <Viewer
            record={open}
            onDelete={() => remove(open)}
            onLetter={() => {
              setViewing(null);
              setLetterFor(open);
            }}
          />
        )}
      </Modal>

      <Modal open={letterFor !== undefined} onClose={() => setLetterFor(undefined)} title="Leave application">
        {letterFor !== undefined && (
          <LeaveLetter record={letterFor} certificates={records.filter((r) => r.type === "certificate")} />
        )}
      </Modal>
    </div>
  );
}

function RecordCard({ record: r, onOpen }: { record: HealthRecord; onOpen: () => void }) {
  const [thumb, setThumb] = useState<string | null>(null);
  useEffect(() => {
    if (!r.fileKey || !r.mime?.startsWith("image/")) return;
    let url: string | null = null;
    loadFile(r.fileKey).then((b) => {
      if (b) setThumb((url = URL.createObjectURL(b)));
    });
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [r.fileKey, r.mime]);

  const validDays = r.validTo ? daysUntil(r.validTo) : null;
  return (
    <button
      onClick={onOpen}
      className="overflow-hidden rounded-sm bg-white text-left ring-1 ring-slate-200 hover:ring-teal-400"
    >
      <div className="flex h-32 items-center justify-center bg-slate-100">
        {thumb ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumb} alt="" className="h-full w-full object-cover" />
        ) : (
          <FileText size={32} className="text-slate-500" />
        )}
      </div>
      <div className="p-3">
        <p className="truncate font-medium">{r.title}</p>
        <p className="truncate text-xs text-slate-500">
          {TYPES.find((t) => t.value === r.type)?.label} · {formatDate(r.issueDate)}
        </p>
        {validDays !== null && (
          <div className="mt-1.5">
            {validDays < 0 ? (
              <Badge>Period ended</Badge>
            ) : (
              <Badge tone="teal">Covers until {formatDate(r.validTo)}</Badge>
            )}
          </div>
        )}
      </div>
    </button>
  );
}

function AddRecord({ onSave }: { onSave: (r: HealthRecord) => void }) {
  const [file, setFile] = useState<File | Blob | null>(null);
  const [fileName, setFileName] = useState("");
  const [r, setR] = useState<HealthRecord>(() => ({
    id: uid(),
    title: "",
    type: "certificate",
    issueDate: isoDate(),
    createdAt: Date.now(),
  }));
  const [saving, setSaving] = useState(false);

  async function pick(f: File) {
    setFileName(f.name);
    setFile(f.type.startsWith("image/") ? await compressImage(f, 2200, 0.9) : f);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    let fileKey: string | undefined;
    if (file) {
      fileKey = "rec-" + uid();
      await saveFile(fileKey, file);
    }
    onSave({
      ...r,
      title: r.title.trim() || TYPES.find((t) => t.value === r.type)!.label,
      fileKey,
      fileName,
      mime: file?.type,
    });
  }

  const up = (patch: Partial<HealthRecord>) => setR((p) => ({ ...p, ...patch }));

  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        <p className="mb-2 text-sm font-medium text-slate-700">Photo or PDF</p>
        <PhotoInput onPick={pick} accept="image/*,application/pdf" />
        {fileName && <p className="mt-2 text-sm text-teal-700">Attached: {fileName}</p>}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Type">
          <Select value={r.type} onChange={(e) => up({ type: e.target.value as RecordType })}>
            {TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Title">
          <Input
            value={r.title}
            onChange={(e) => up({ title: e.target.value })}
            placeholder="e.g. Viral fever – sick leave"
          />
        </Field>
        <Field label="Doctor / hospital">
          <Input value={r.issuer ?? ""} onChange={(e) => up({ issuer: e.target.value })} />
        </Field>
        <Field label="Issued on">
          <Input type="date" value={r.issueDate ?? ""} onChange={(e) => up({ issueDate: e.target.value })} />
        </Field>
        {r.type === "certificate" && (
          <>
            <Field label="Rest from">
              <Input
                type="date"
                value={r.validFrom ?? ""}
                onChange={(e) => up({ validFrom: e.target.value || undefined })}
              />
            </Field>
            <Field label="Rest until">
              <Input
                type="date"
                value={r.validTo ?? ""}
                onChange={(e) => up({ validTo: e.target.value || undefined })}
              />
            </Field>
          </>
        )}
      </div>
      <Field label="Notes">
        <Textarea
          rows={2}
          value={r.notes ?? ""}
          onChange={(e) => up({ notes: e.target.value })}
          placeholder="e.g. Diagnosis, which classes were missed"
        />
      </Field>
      <div className="flex justify-end">
        <Button type="submit" disabled={saving}>
          Save
        </Button>
      </div>
    </form>
  );
}

function Viewer({
  record: r,
  onDelete,
  onLetter,
}: {
  record: HealthRecord;
  onDelete: () => void;
  onLetter: () => void;
}) {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!r.fileKey) return;
    let u: string | null = null;
    loadFile(r.fileKey).then((b) => {
      if (!b) return;
      setBlob(b);
      setUrl((u = URL.createObjectURL(b)));
    });
    return () => {
      if (u) URL.revokeObjectURL(u);
    };
  }, [r.fileKey]);

  async function share() {
    if (!blob) return;
    const file = new File([blob], r.fileName || `${r.title}.${blob.type.includes("pdf") ? "pdf" : "jpg"}`, {
      type: blob.type,
    });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: r.title });
      } catch {
        // User cancelled.
      }
    } else {
      setMsg("Sharing files isn't supported in this browser. Download it and attach it instead.");
    }
  }

  function download() {
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = r.fileName || r.title;
    a.click();
  }

  return (
    <div className="space-y-3">
      {url && blob?.type.startsWith("image/") && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={r.title} className="max-h-[50vh] w-full rounded-sm object-contain ring-1 ring-slate-200" />
      )}
      {url && blob?.type === "application/pdf" && (
        <iframe src={url} title={r.title} className="h-[50vh] w-full rounded-sm ring-1 ring-slate-200" />
      )}
      {!r.fileKey && <Notice>No file attached.</Notice>}
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <div>
          <dt className="text-xs text-slate-500">Issued by</dt>
          <dd>{r.issuer || "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500">Issued on</dt>
          <dd>{formatDate(r.issueDate)}</dd>
        </div>
        {r.validFrom && (
          <div>
            <dt className="text-xs text-slate-500">Rest period</dt>
            <dd>
              {formatDate(r.validFrom)} – {formatDate(r.validTo)}
            </dd>
          </div>
        )}
        {r.notes && (
          <div className="col-span-2">
            <dt className="text-xs text-slate-500">Notes</dt>
            <dd>{r.notes}</dd>
          </div>
        )}
      </dl>
      {r.extracted?.medicines.length ? (
        <div className="text-sm">
          <p className="text-xs text-slate-500">Medicines read from this prescription</p>
          <ul className="list-disc pl-5">
            {r.extracted.medicines.map((m, i) => (
              <li key={i}>
                {[m.name, m.strength, m.frequency, m.durationDays && `${m.durationDays} days`]
                  .filter(Boolean)
                  .join(" · ")}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {msg && <Notice tone="amber">{msg}</Notice>}
      <div className="flex flex-wrap gap-2 pt-2">
        <Button size="sm" onClick={share} disabled={!blob}>
          <Share2 size={14} /> Share
        </Button>
        <Button size="sm" variant="secondary" onClick={download} disabled={!url}>
          <Download size={14} /> Download
        </Button>
        {r.type === "certificate" && (
          <Button size="sm" variant="secondary" onClick={onLetter}>
            <FileText size={14} /> Write leave letter
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={onDelete} className="ml-auto text-red-600">
          <Trash2 size={14} /> Delete
        </Button>
      </div>
    </div>
  );
}

function LeaveLetter({ record, certificates }: { record: HealthRecord | null; certificates: HealthRecord[] }) {
  const [profile] = useStore("profile");
  const [certId, setCertId] = useState(record?.id ?? certificates[0]?.id ?? "");
  const cert = certificates.find((c) => c.id === certId);
  const [to, setTo] = useState("The Head of Department");
  const [from, setFrom] = useState(cert?.validFrom ?? isoDate());
  const [until, setUntil] = useState(cert?.validTo ?? isoDate());
  const [reason, setReason] = useState(cert?.notes ?? "");
  const [copied, setCopied] = useState(false);

  function chooseCert(id: string) {
    setCertId(id);
    const c = certificates.find((x) => x.id === id);
    if (c?.validFrom) setFrom(c.validFrom);
    if (c?.validTo) setUntil(c.validTo);
    if (c?.notes) setReason(c.notes);
  }

  const days = Math.max(1, Math.round((new Date(until).getTime() - new Date(from).getTime()) / 86_400_000) + 1);
  const letter = `To,
${to},
${profile.course ? profile.course + ",\n" : ""}${profile.college || "[College name]"}

Date: ${formatDate(isoDate())}

Subject: Application for medical leave from ${formatDate(from)} to ${formatDate(until)}

Respected Sir/Madam,

I, ${profile.name || "[Your name]"}${profile.studentId ? ` (USN/Roll No. ${profile.studentId})` : ""}, a student of ${profile.course || "[course / semester]"}, was unable to attend classes from ${formatDate(from)} to ${formatDate(until)} (${days} day${days > 1 ? "s" : ""}) because ${reason.trim() || "I was unwell"}${cert?.issuer ? `, and was under the care of ${cert.issuer}` : ""}.

${cert ? "I have attached the medical certificate issued by the doctor for your reference." : "I will submit the medical certificate issued by my doctor."} I kindly request you to grant me leave for this period and to consider my attendance accordingly. I will catch up on the classes, assignments and assessments I missed.

Thanking you,

Yours sincerely,
${profile.name || "[Your name]"}
${profile.studentId}`.trimEnd();

  return (
    <div className="space-y-3">
      {!profile.name && (
        <Notice tone="amber">
          Fill in your{" "}
          <a href="/profile" className="underline">
            Health profile
          </a>{" "}
          (name, college, USN) to complete the letter automatically.
        </Notice>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Certificate">
          <Select value={certId} onChange={(e) => chooseCert(e.target.value)}>
            <option value="">None yet</option>
            {certificates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Addressed to">
          <Input value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
        <Field label="From">
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="Until">
          <Input type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
        </Field>
      </div>
      <Field label="Reason" hint='Keep it short, e.g. "I was suffering from viral fever".'>
        <Input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="I was suffering from viral fever"
        />
      </Field>
      <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-sm bg-slate-50 p-3 font-sans text-sm ring-1 ring-slate-200">
        {letter}
      </pre>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          onClick={async () => {
            await navigator.clipboard.writeText(letter);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
        >
          <Copy size={14} /> {copied ? "Copied!" : "Copy"}
        </Button>
        <Button size="sm" variant="secondary" onClick={() => downloadText("leave-application.txt", letter)}>
          <Download size={14} /> Download
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            const w = window.open("", "_blank");
            if (!w) return;
            w.document.write(
              `<pre style="font:14px/1.6 Georgia,serif;white-space:pre-wrap;max-width:680px;margin:48px auto">${letter.replace(/</g, "&lt;")}</pre>`,
            );
            w.document.close();
            w.print();
          }}
        >
          <Printer size={14} /> Print
        </Button>
      </div>
    </div>
  );
}
