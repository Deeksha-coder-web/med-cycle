"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, ScrollText, Sparkles, Trash2, X } from "lucide-react";
import { PhotoInput } from "@/components/PhotoInput";
import { Badge, Button, Card, Empty, Input, Notice, PageHeader } from "@/components/ui";
import { analysePrescription } from "@/lib/api";
import type { AnalysedItem } from "@/lib/rxanalyse";
import { loadFile, saveFile } from "@/lib/files";
import { courseProgress } from "@/lib/prescriptions";
import { runLocalOcr, type LocalOcrResult } from "@/lib/prescriptionOcr";
import { medicinesFromPatientConfirmedPrescription } from "@/lib/medicationScheduling";
import { durationDaysFromWritten } from "@/lib/prescriptionValidation";
import { canCreatePatientSchedule, canSavePrescriptionRecord, prescriptionFieldConflicts, requiresVisionFallback, userEnteredFieldStatus, withExplicitVisionConsent } from "@/lib/prescriptionFlow";
import { useHydrated, useStore } from "@/lib/store";
import type { HealthRecord, Ingredient, PrescriptionData, PrescriptionItem, PrescriptionPipelineEvidence, PrescriptionReview } from "@/lib/types";
import { cn, formatDate, formatTime, uid } from "@/lib/utils";

type Row = PrescriptionItem & {
  selected: boolean;
  times: string[];
  units?: number;
  unread?: boolean;
  ingredients?: Ingredient[];
  analysis?: AnalysedItem;
  reminderTimeText?: string;
};
type Item = {
  id: string;
  photo: Blob;
  preview: string;
  status: "waiting" | "reading" | "review" | "failed";
  data?: PrescriptionData;
  rows: Row[];
  error?: string;
  ocr?: LocalOcrResult;
  ocrData?: PrescriptionData;
  ocrConflict?: string;
  stage?: string;
  stageProgress?: number;
  geminiConsent?: boolean;
  externalAiUsed?: boolean;
  externalAiAttempted?: boolean;
  visionComplete?: boolean;
  provider?: "gemini" | "openai";
  aiTranscription?: string;
  databaseMatches?: PrescriptionPipelineEvidence["databaseMatches"];
  conflictingFields?: string[];
  saved?: boolean;
  scheduleConfirmed?: boolean;
  scheduleStartDate?: string;
  scheduleCreated?: boolean;
  review?: PrescriptionReview;
  patientAccepted?: boolean;
  existingRecordId?: string;
  existingFileKey?: string;
  /** Which Gemini model read the photo. */
  model?: string;
};

function toRows(data: PrescriptionData, analysis: AnalysedItem[]): Row[] {
  return (data.medicines ?? []).map((m, i) => {
    const a = analysis[i];
    const name = m.nameAsWritten || m.name || "";
    const dosage = m.dosageAsWritten || m.dosage;
    const frequency = m.frequencyAsWritten || m.frequency;
    const durationDays = m.durationAsWritten ? m.durationDays : undefined;
    return {
      ...m,
      name,
      strength: m.strengthAsWritten || m.strength,
      dosage,
      frequency,
      durationDays,
      instructions: [m.foodInstructionsAsWritten, m.otherInstructionsAsWritten, m.instructions].filter(Boolean).join(" Â· ") || undefined,
      selected: true,
      times: [],
      units: undefined,
      unread: !name || !dosage || !frequency || Boolean(m.unreadableFields?.length),
      ingredients: undefined,
      analysis: a,
    };
  });
}

function toItem(row: Row): PrescriptionItem {
  const item: Partial<Row> = { ...row };
  delete item.selected;
  delete item.times;
  delete item.units;
  delete item.unread;
  delete item.ingredients;
  delete item.analysis;
  delete item.reminderTimeText;
  return item as PrescriptionItem;
}

export default function PrescriptionsPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [storedRecords] = useStore("records");
  const hydrated = useHydrated();
  const openedReviewId = useRef<string | null>(null);

  useEffect(() => () => items.forEach((i) => URL.revokeObjectURL(i.preview)), []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!hydrated) return;
    const reviewId = new URLSearchParams(window.location.search).get("review");
    if (!reviewId || openedReviewId.current === reviewId) return;
    const record = storedRecords.find((candidate) => candidate.id === reviewId && candidate.type === "prescription");
    if (!record?.fileKey || !record.extracted) return;
    openedReviewId.current = reviewId;
    void loadFile(record.fileKey).then((photo) => {
      if (!photo) return;
      const reading = record.prescriptionReview?.reviewedData ?? record.extracted!;
      setItems((current) => current.some((entry) => entry.existingRecordId === reviewId) ? current : [
        ...current,
        {
          id: uid(),
          photo,
          preview: URL.createObjectURL(photo),
          status: "review",
          saved: true,
          data: record.extracted,
          rows: toRows(reading, []),
          review: record.prescriptionReview,
          existingRecordId: record.id,
          existingFileKey: record.fileKey,
          ocr: record.prescriptionPipeline?.ocrTranscription || record.prescriptionReview?.localOcrText
            ? { text: record.prescriptionPipeline?.ocrTranscription || record.prescriptionReview?.localOcrText || "", meanEngineScore: 0, engine: "tesseract-local" }
            : undefined,
          ocrConflict: record.prescriptionPipeline?.conflictingFields.join(" ") || record.prescriptionReview?.ocrConflict,
          aiTranscription: record.prescriptionPipeline?.aiTranscription,
          provider: record.prescriptionPipeline?.aiProvider,
          model: record.prescriptionPipeline?.aiModel,
          externalAiUsed: record.prescriptionPipeline?.externalAiUsed,
          externalAiAttempted: record.prescriptionPipeline?.externalAiAttempted,
          visionComplete: Boolean(record.prescriptionPipeline?.aiTranscription),
          databaseMatches: record.prescriptionPipeline?.databaseMatches,
          conflictingFields: record.prescriptionPipeline?.conflictingFields,
        },
      ]);
    });
  }, [hydrated, storedRecords]);

  const update = (id: string, patch: Partial<Item>) =>
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  function add(file: File) {
    const id = uid();
    const preview = URL.createObjectURL(file);
    setDone(null);
    setItems((prev) => [...prev, { id, photo: file, preview, status: "waiting", rows: [] }]);
  }

  async function readAll() {
    setBusy(true);
    for (const item of items.filter((i) => i.status === "waiting" || i.status === "failed")) {
      update(item.id, { status: "reading", stage: "Preparing prescription photo", stageProgress: 0, error: undefined });
      let localOcr: LocalOcrResult | undefined;
      try {
        if (!item.photo.type.startsWith("image/")) throw new Error("Choose an image file for the prescription.");
        if (!["image/jpeg", "image/png", "image/webp"].includes(item.photo.type)) throw new Error("Use a JPEG, PNG, or WebP prescription photo.");
        update(item.id, { stage: "Running local OCR" });
        const ocr = await runLocalOcr(item.photo, (progress) => update(item.id, { stageProgress: Math.round(progress * 100) }), false);
        localOcr = ocr;
        update(item.id, { ocr, stage: "Checking medicine database", stageProgress: undefined });
        const response = await fetch("/api/prescriptions/ocr", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: ocr.text }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "The local medicine database check failed.");
        const data = result.data as PrescriptionData;
        const rows = toRows(data, []);
        if (!rows.length) rows.push({
          name: "", selected: true, times: [], unread: true, raw: "",
          unreadableFields: ["name", "strength", "dosage", "frequency", "duration"],
          fieldStatus: { medicineName: "unreadable", strength: "unreadable", dosage: "unreadable", frequency: "unreadable", duration: "unreadable" },
        });
        const databaseMatches = (result.databaseMatches ?? []) as PrescriptionPipelineEvidence["databaseMatches"];
        update(item.id, {
          status: "review", stage: result.reliable ? "Reliable catalogue match found" : "Medicine match uncertain",
          data, ocrData: data, rows, ocr, databaseMatches,
        });
      } catch (e) {
        if (localOcr) {
          const data: PrescriptionData = { originalTranscription: localOcr.text, medicines: [] };
          update(item.id, {
            status: "review", stage: "Medicine catalogue unavailable", ocr: localOcr, ocrData: data, data, databaseMatches: [],
            rows: [{ name: "", selected: true, times: [], unread: true, raw: "", unreadableFields: ["name"] }],
            error: `Local OCR finished, but catalogue matching failed: ${(e as Error).message}. You can still inspect and save the transcription or choose AI vision.`,
          });
        } else update(item.id, { status: "failed", stage: "Reading failed", error: (e as Error).message });
      }
    }
    setBusy(false);
  }

  async function retryWithGemini(id: string) {
    const item = items.find((candidate) => candidate.id === id);
    if (!item?.geminiConsent) {
      update(id, { error: "Enable Gemini consent for this photo before retrying AI analysis." });
      return;
    }
    setBusy(true);
    update(id, { status: "reading", stage: "Sending this photo for AI analysis", error: undefined, geminiConsent: false, externalAiAttempted: true, visionComplete: false });
    try {
      const { data: aiData, provider, model } = await withExplicitVisionConsent(item.geminiConsent, () => analysePrescription(item.photo, true));
      update(id, { stage: "Comparing OCR, AI and catalogue matches" });
      const matchResponse = await fetch("/api/prescriptions/ocr", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ medicines: aiData.medicines, text: aiData.originalTranscription ?? "" }),
      });
      const matchResult = await matchResponse.json();
      if (!matchResponse.ok) throw new Error(matchResult.error || "The medicine database could not compare the AI reading.");
      const aiParsed = matchResult.data as PrescriptionData;
      // Keep the vision model's field-by-field reading, adding only database match evidence.
      aiData.medicines = aiData.medicines.map((medicine, index) => ({
        ...medicine, databaseMatch: aiParsed.medicines[index]?.databaseMatch,
        normalizedName: aiParsed.medicines[index]?.normalizedName || medicine.normalizedName,
        fieldStatus: { ...medicine.fieldStatus, medicineName: aiParsed.medicines[index]?.fieldStatus?.medicineName || "uncertain" },
      }));
      const conflicts = prescriptionFieldConflicts(item.ocrData ?? item.data, aiData);
      const rows = toRows(aiData, []);
      if (!rows.length) rows.push({ name: "", selected: true, times: [], unread: true, raw: "", unreadableFields: ["name"] });
      update(id, {
        status: "review", stage: "Result ready to inspect", data: aiData, rows, provider, model,
        externalAiUsed: true, externalAiAttempted: true, visionComplete: true, aiTranscription: aiData.originalTranscription, databaseMatches: aiParsed.medicines.map((medicine) => ({
          medicineName: medicine.name, status: medicine.databaseMatch?.status ?? "not-found",
          candidate: medicine.databaseMatch?.candidate, candidates: medicine.databaseMatch?.candidates,
          reason: medicine.databaseMatch?.reason ?? "No catalogue result.",
        })),
        conflictingFields: conflicts, ocrConflict: conflicts.join(" "),
      });
    } catch (e) {
      update(id, { status: "review", stage: "Gemini analysis failed", error: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  function remove(id: string) {
    setItems((prev) => {
      const gone = prev.find((i) => i.id === id);
      if (gone) URL.revokeObjectURL(gone.preview);
      return prev.filter((i) => i.id !== id);
    });
  }

  const pending = items.filter((i) => i.status === "waiting" || i.status === "failed").length;

  return (
    <div>
      <PageHeader
        eyebrow="Prescription manager"
        title="Prescriptions"
        subtitle="Upload a prescription to read it on this device, inspect or correct the transcription, then save it. Medication tracking is a separate step."
      />

      <ol className="mb-6 grid border-l border-t border-slate-900 sm:grid-cols-3">
        {[
          ["01", "Upload", "Photograph or upload one or more prescriptions."],
          ["02", "Read", "OCR runs first; vision is optional for unclear text."],
          ["03", "Save or track", "Save the transcription, then separately confirm any tracking."],
        ].map(([n, t, d]) => (
          <li key={n} className="border-b border-r border-slate-900 bg-white p-4">
            <p className="label-caption">{n}</p>
            <p className="mt-1 font-serif text-xl font-semibold">{t}</p>
            <p className="text-sm text-slate-600">{d}</p>
          </li>
        ))}
      </ol>

      {done && (
        <div className="mb-4">
          <Notice tone="teal">
            <span className="flex flex-wrap items-center gap-2">
              <CheckCircle2 size={16} /> {done}
            </span>
          </Notice>
        </div>
      )}

      <Card className="mb-6">
        <h2 className="text-lg font-semibold">Add prescriptions</h2>
        <p className="mb-3 text-sm text-slate-600">
          Lay each one flat in good light. You can pick several files at once.
        </p>
        <PhotoInput onPick={add} disabled={busy} multiple />
        <p className="mt-4 text-sm text-slate-600">OCR runs in this browser. Extracted text is checked against the app&apos;s local medicine catalogue; the photo stays on this device unless you separately authorize vision analysis for that photo.</p>
        {items.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-300 pt-4">
            <div className="flex flex-wrap gap-2">
              {items.map((i) => (
                <div key={i.id} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={i.preview} alt="Prescription" className="h-16 w-12 object-cover ring-1 ring-slate-400" />
                  <span className="absolute inset-x-0 bottom-0 bg-slate-900/80 text-center font-mono text-[9px] uppercase text-white">
                    {i.status === "reading"
                      ? "reading"
                      : i.status === "review"
                        ? "read"
                        : i.status === "failed"
                          ? "retry"
                          : "new"}
                  </span>
                </div>
              ))}
            </div>
            {pending > 0 && (
              <Button onClick={readAll} disabled={busy}>
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                {busy ? "Readingâ€¦" : `Read ${pending} prescription${pending > 1 ? "s" : ""}`}
              </Button>
            )}
          </div>
        )}
        <p className="mt-2 text-xs text-slate-500">The original photo stays on this device unless you explicitly authorize AI analysis for that photo. OCR confidence is an engine score, not a measure that the transcription is correct.</p>
      </Card>

      <div className="space-y-6">
        {items.map((item) => (
          <ReviewItem
            key={item.id}
            item={item}
            busy={busy}
            onChange={(patch) => update(item.id, patch)}
            onRemove={() => remove(item.id)}
            onGeminiFallback={() => retryWithGemini(item.id)}
            onSaved={(msg) => {
              setDone(msg);
              remove(item.id);
            }}
          />
        ))}
      </div>

      <Courses />
    </div>
  );
}

function ReviewItem({
  item,
  busy,
  onChange,
  onRemove,
  onSaved,
  onGeminiFallback,
}: {
  item: Item;
  busy: boolean;
  onChange: (patch: Partial<Item>) => void;
  onRemove: () => void;
  onSaved: (msg: string) => void;
  onGeminiFallback: () => void;
}) {
  const [, setMedicines] = useStore("medicines");
  const [records, setRecords] = useStore("records");
  const { data, rows } = item;
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveError, setSaveError] = useState("");
  if (item.status === "waiting") return null;
  if (item.status === "reading") return (
    <section className="soft-card bg-white p-4 sm:p-6" role="status" aria-live="polite">
      <div className="mx-auto max-w-xl">
        <div className="scan-frame mx-auto flex max-h-[65vh] min-h-64 items-center justify-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={item.preview} alt="Your prescription being read" className="block max-h-[65vh] w-full object-contain" />
          <span className="scan-beam" aria-hidden="true" />
        </div>
        <p className="mt-4 flex items-center justify-center gap-2 text-center font-semibold text-slate-800">
          <Loader2 size={18} className="animate-spin text-teal-700" aria-hidden />
          <span>{item.stage || "Reading prescription"}{item.stageProgress !== undefined ? ` · ${item.stageProgress}%` : ""}</span>
        </p>
        <p className="mt-1 text-center text-sm text-slate-500">The moving line shows the photo currently being processed; it does not confirm that the reading is correct.</p>
      </div>
    </section>
  );

  const updateRows = (next: Row[]) => onChange({ rows: next });
  function editRow(index: number, key: "name" | "strength" | "form" | "dosage" | "frequency" | "durationAsWritten" | "instructions", value: string) {
    const field = ({ name: "medicineName", strength: "strength", form: "form", dosage: "dosage", frequency: "frequency", durationAsWritten: "duration", instructions: "foodInstructions" } as const)[key];
    const identityChanged = key === "name" || key === "strength" || key === "form";
    const rowsNext = rows.map((row, rowIndex) => rowIndex === index ? {
      ...row,
      [key]: value,
      ...(key === "durationAsWritten" ? { durationDays: durationDaysFromWritten(value) } : {}),
      fieldStatus: { ...row.fieldStatus, [field]: userEnteredFieldStatus(value), ...(key === "strength" || key === "form" ? { medicineName: "uncertain" as const } : {}) },
      ...(identityChanged ? { databaseMatch: { status: "ambiguous" as const, reason: "Medicine name or strength changed after matching; no updated catalogue match has been selected." } } : {}),
    } : row);
    updateRows(rowsNext);
    if (identityChanged && item.databaseMatches?.[index]) {
      const databaseMatches = item.databaseMatches.map((match, matchIndex) => matchIndex === index
        ? { medicineName: rowsNext[index].name, status: "ambiguous" as const, reason: "User changed the medicine identity, strength, or form; recheck before relying on the previous match." }
        : match);
      onChange({ databaseMatches });
    }
  }

  function correctedData(): PrescriptionData | undefined {
    if (!data) return undefined;
    const missing = (value?: string) => !value?.trim() || /^(unknown|unreadable|n\/a)$/i.test(value.trim());
    return {
      ...data,
      medicines: rows.map((row) => ({
        ...toItem(row),
        name: row.name.trim(), nameAsWritten: row.name.trim(),
        normalizedName: row.fieldStatus?.medicineName === "database-match" ? row.normalizedName : row.name.trim(),
        strength: row.strength?.trim() || undefined, strengthAsWritten: row.strength?.trim() || undefined,
        dosage: row.dosage?.trim() || undefined, dosageAsWritten: row.dosage?.trim() || undefined,
        frequency: row.frequency?.trim() || undefined, frequencyAsWritten: row.frequency?.trim() || undefined,
        durationAsWritten: row.durationAsWritten?.trim() || undefined,
        durationDays: durationDaysFromWritten(row.durationAsWritten),
        foodInstructionsAsWritten: row.instructions?.trim() || undefined,
        instructions: row.instructions?.trim() || undefined,
        unreadableFields: [
          missing(row.name) && "name", missing(row.strength) && "strength", missing(row.dosage) && "dosage",
          missing(row.frequency) && "frequency", missing(row.durationAsWritten) && "duration",
        ].filter((field): field is string => Boolean(field)),
      })),
    };
  }

  async function savePrescription() {
    const corrected = correctedData();
    if (!canSavePrescriptionRecord(corrected)) return;
    setSaveBusy(true);
    setSaveError("");
    try {
      const rxId = item.existingRecordId ?? uid();
      const fileKey = item.existingFileKey ?? `rx-${uid()}`;
      if (!item.existingFileKey) await saveFile(fileKey, item.photo);
      const userCorrected = rows.some((row) => Object.values(row.fieldStatus ?? {}).includes("user-entered"));
      const source: PrescriptionPipelineEvidence["extractionSource"] = userCorrected
        ? "user-corrected" : item.provider === "openai" ? "openai" : item.externalAiUsed ? "gemini" : "local-ocr";
      const pipeline: PrescriptionPipelineEvidence = {
        ocrTranscription: item.ocr?.text ?? "",
        aiTranscription: item.aiTranscription,
        aiProvider: item.provider,
        aiModel: item.model,
        extractionSource: source,
        externalAiUsed: Boolean(item.externalAiUsed),
        externalAiAttempted: Boolean(item.externalAiAttempted),
        conflictingFields: item.conflictingFields ?? [],
        databaseMatches: item.databaseMatches ?? [],
      };
      const existing = records.find((record) => record.id === rxId);
      const record: HealthRecord = {
        ...existing,
        id: rxId,
        title: `Prescription${corrected.doctorName ? ` · ${corrected.doctorName}` : ""}`,
        type: "prescription",
        issuer: corrected.clinic || corrected.doctorName,
        issueDate: corrected.date || undefined,
        fileKey,
        fileName: "prescription-original" + (item.photo.type === "image/png" ? ".png" : item.photo.type === "image/webp" ? ".webp" : ".jpg"),
        mime: item.photo.type || "image/jpeg",
        extracted: corrected,
        prescriptionPipeline: pipeline,
        notes: corrected.diagnosis,
        createdAt: existing?.createdAt ?? Date.now(),
      };
      setRecords((previous) => previous.some((current) => current.id === rxId)
        ? previous.map((current) => current.id === rxId ? record : current)
        : [record, ...previous]);
      onChange({ saved: true, existingRecordId: rxId, existingFileKey: fileKey, data: corrected, stage: "Prescription saved" });
      onSaved("Prescription saved. No medicine tracking or reminders were created.");
    } catch (error) {
      setSaveError((error as Error).message || "Could not save the prescription.");
    } finally {
      setSaveBusy(false);
    }
  }

  function parseReminderTimes(value: string): string[] | undefined {
    if (!value.trim()) return [];
    const parsed = value.split(",").map((time) => time.trim());
    if (parsed.some((time) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))) return undefined;
    return [...new Set(parsed)];
  }

  function createSchedule() {
    const corrected = correctedData();
    if (!corrected || !item.existingRecordId) {
      setSaveError("Save the prescription record first. Tracking is a separate action.");
      return;
    }
    if (!canCreatePatientSchedule({ medicines: corrected.medicines, startDate: item.scheduleStartDate, confirmed: Boolean(item.scheduleConfirmed) })) {
      setSaveError("Confirm the written medicine details and choose the date tracking should start.");
      return;
    }
    const reminderTimes = rows.map((row) => parseReminderTimes(row.reminderTimeText ?? ""));
    if (reminderTimes.some((times) => times === undefined)) {
      setSaveError("Reminder times must be written explicitly as HH:MM, separated by commas. Leave blank for no reminders.");
      return;
    }
    const created = medicinesFromPatientConfirmedPrescription(corrected, item.existingRecordId!, item.scheduleStartDate!, reminderTimes as string[][]);
    setMedicines((previous) => [...created, ...previous]);
    onChange({ stage: "Medication tracking created", scheduleCreated: true });
    setSaveError("");
    onSaved(created.some((medicine) => medicine.times.length)
      ? "Tracking created with only the reminder times you entered."
      : "Tracking created without clock reminders.");
  }

  const matches = item.databaseMatches ?? [];
  const needsGemini = requiresVisionFallback(rows.map((row) => ({
    ...toItem(row), name: row.name, nameAsWritten: row.name,
    strength: row.strength, strengthAsWritten: row.strength,
    dosage: row.dosage, dosageAsWritten: row.dosage,
    frequency: row.frequency, frequencyAsWritten: row.frequency,
  })), matches);
  const existingTracking = item.existingRecordId ? records.some((record) => record.id === item.existingRecordId) : false;
  const scheduleReady = item.saved && !item.scheduleCreated && canCreatePatientSchedule({
    medicines: rows.map((row) => ({ ...toItem(row), name: row.name, nameAsWritten: row.name, dosage: row.dosage, dosageAsWritten: row.dosage, frequency: row.frequency, frequencyAsWritten: row.frequency })),
    startDate: item.scheduleStartDate,
    confirmed: Boolean(item.scheduleConfirmed),
  });

  if (item.status === "failed") return <section className="border-2 border-slate-900 bg-white p-4">
    <div className="grid gap-4 lg:grid-cols-2">
      {/* eslint-disable-next-line @next/next/no-img-element -- local object URL preview, kept original and unoptimized */}
      <img src={item.preview} alt="Original prescription photo" className="max-h-[32rem] w-full object-contain ring-1 ring-slate-300" />
      <div className="space-y-3"><Notice tone="red">{item.error}</Notice>
        {["image/jpeg", "image/png", "image/webp"].includes(item.photo.type) && <div className="space-y-2 border border-amber-500 bg-amber-50 p-3">
          <p className="text-sm">Local OCR could not finish. You can keep this photo on device and retry OCR, or give separate consent for AI vision.</p>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={Boolean(item.geminiConsent)} onChange={(event) => onChange({ geminiConsent: event.target.checked, error: undefined })} className="mt-1" /><span>I agree to send this photo to the configured AI provider (Gemini or OpenAI). This permission applies to this photo only.</span></label>
          <p role="status" className="text-xs text-slate-600">{item.geminiConsent ? "Consent is enabled for this photo. The image is sent only if you press Retry with AI vision." : "AI consent has not been given; no prescription image has been sent."}</p>
          <Button variant="secondary" disabled={!item.geminiConsent || busy} onClick={onGeminiFallback}>Retry with AI vision</Button>
        </div>}
        <Button variant="secondary" onClick={onRemove}>Discard photo</Button>
      </div>
    </div>
  </section>;

  return <section className="border-2 border-slate-900 bg-white">
    <header className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-slate-900 px-4 py-2">
      <p className="font-mono text-xs uppercase tracking-wide text-slate-600">Prescription · {item.stage || "transcription ready"}</p>
      <Button size="sm" variant="ghost" onClick={onRemove} aria-label="Discard this prescription"><X size={14} /> Discard</Button>
    </header>
    <div className="grid gap-5 p-4 lg:grid-cols-5">
      <div className="space-y-3 lg:col-span-2">
        {/* eslint-disable-next-line @next/next/no-img-element -- local object URL preview, kept original and unoptimized */}
        <img src={item.preview} alt="Original prescription photo" className="max-h-[34rem] w-full object-contain ring-1 ring-slate-300" />
        <details className="border border-slate-300 p-2">
          <summary className="cursor-pointer text-sm font-medium">Zoom original handwriting</summary>
          <div className="mt-2 max-h-[70vh] overflow-auto">
            {/* eslint-disable-next-line @next/next/no-img-element -- zoom uses the unmodified local original */}
            <img src={item.preview} alt="Zoomable original prescription" className="max-w-none w-[180%]" />
          </div>
        </details>
      </div>
      <div className="space-y-4 lg:col-span-3">
        <Notice tone="amber">Transcribed information can be wrong. Compare it with your prescription or medicine packaging. Blank fields stay unknown; MedCycle does not fill in missing instructions.</Notice>
        {item.ocrConflict && <Notice tone="red">OCR / AI disagreement: {item.ocrConflict}</Notice>}
        {item.error && <Notice tone="red">{item.error}</Notice>}
        {item.ocr && <details className="border border-slate-300 p-3" open={!item.externalAiUsed}><summary className="cursor-pointer text-sm font-medium">Local Tesseract transcription</summary><p className="mt-2 whitespace-pre-wrap text-sm">{item.ocr.text || "No text was detected locally."}</p><p className="mt-1 text-xs text-slate-500">Tesseract engine score: {Math.round(item.ocr.meanEngineScore)}; this is not calibrated confidence.</p></details>}
        {item.externalAiUsed && <p className="text-xs text-slate-600">External vision processed this photo{item.provider ? ` using ${item.provider}` : ""}{item.model ? ` (${item.model})` : ""}. This reading is not professionally verified.</p>}
        {item.externalAiAttempted && !item.externalAiUsed && <p className="text-xs text-amber-800">The external vision request failed before a result was returned. Check the error before retrying.</p>}
        {item.aiTranscription && <details className="border border-slate-300 p-3" open><summary className="cursor-pointer text-sm font-medium">{item.provider === "openai" ? "OpenAI" : "Gemini"} transcription</summary><p className="mt-2 whitespace-pre-wrap text-sm">{item.aiTranscription}</p><p className="mt-1 text-xs text-slate-500">AI transcription is not verified.</p></details>}
        {needsGemini && !item.visionComplete && <div className="space-y-2 border border-amber-500 bg-amber-50 p-3">
          <p className="text-sm">The local text did not produce one exact, compatible catalogue match, or some instructions are missing. You can continue with local text, correct it yourself, or request vision analysis.</p>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={Boolean(item.geminiConsent)} onChange={(event) => onChange({ geminiConsent: event.target.checked, error: undefined })} className="mt-1" /><span>I agree to send this photo to the configured AI provider (Gemini or OpenAI) for transcription. This permission applies to this photo only.</span></label>
          <p role="status" className="text-xs text-slate-600">{item.geminiConsent ? "Consent is enabled for this photo. The image is sent only if you press Retry with AI vision." : "AI consent has not been given; no prescription image has been sent."}</p>
          <Button variant="secondary" disabled={!item.geminiConsent || busy || saveBusy} onClick={onGeminiFallback}>Retry with AI vision</Button>
        </div>}
        <div className="space-y-3">
          {rows.map((row, index) => <article key={index} className="border border-slate-300 p-3">
            <div className="mb-2 flex items-center justify-between"><h3 className="font-serif text-lg font-semibold">Medicine line {index + 1}</h3><Badge tone={row.databaseMatch?.status === "reliable" ? "green" : "amber"}>{row.databaseMatch?.status === "reliable" ? "Exact catalogue match" : "Identity needs confirmation"}</Badge></div>
            <p className="mb-3 font-mono text-xs text-slate-600">Original line: “{row.raw || "not read"}”</p>
            {row.databaseMatch && <div className="mb-2 text-xs text-slate-600"><p>{row.databaseMatch.candidate ? `Exact catalogue match: ${row.databaseMatch.candidate}. ` : ""}{row.databaseMatch.reason}</p>{row.databaseMatch.candidates?.length ? <p className="mt-1">Possible matches (not selected): {row.databaseMatch.candidates.join(", ")}</p> : null}</div>}
            <div className="grid gap-3 sm:grid-cols-2">
              <ReviewField label="Medicine name as written" value={row.name} status={row.fieldStatus?.medicineName} onChange={(value) => editRow(index, "name", value)} />
              <ReviewField label="Strength as written" value={row.strength} status={row.fieldStatus?.strength} onChange={(value) => editRow(index, "strength", value)} />
              <ReviewField label="Dosage form as written" value={row.form} status={row.fieldStatus?.form} onChange={(value) => editRow(index, "form", value)} />
              <ReviewField label="Dose per administration" value={row.dosage} status={row.fieldStatus?.dosage} onChange={(value) => editRow(index, "dosage", value)} />
              <ReviewField label="Frequency as written" value={row.frequency} status={row.fieldStatus?.frequency} onChange={(value) => editRow(index, "frequency", value)} />
              <ReviewField label="Duration as written (enter “Not specified” if confirmed absent)" value={row.durationAsWritten} status={row.fieldStatus?.duration} onChange={(value) => editRow(index, "durationAsWritten", value)} />
              <ReviewField label="Food / other instructions" value={row.instructions} status={row.fieldStatus?.foodInstructions} onChange={(value) => editRow(index, "instructions", value)} />
            </div>
            <label className="mt-3 block text-xs text-slate-600">Explicit reminder times (optional; leave blank for no reminders)<Input className="mt-1" placeholder="08:00, 20:00" value={row.reminderTimeText ?? ""} onChange={(event) => updateRows(rows.map((current, rowIndex) => rowIndex === index ? { ...current, reminderTimeText: event.target.value } : current))} /></label>
            {row.unreadableFields?.length ? <p className="mt-2 text-sm text-amber-800">Not read or unclear: {row.unreadableFields.join(", ")}{row.uncertaintyReason ? ` · ${row.uncertaintyReason}` : ""}</p> : null}
            {row.fieldConfidence && <p className="mt-2 text-xs text-slate-500">Model self-assessment (not calibrated): {Object.entries(row.fieldConfidence).map(([key, value]) => `${key}: ${value}`).join(" · ")}</p>}
          </article>)}
          <Button variant="secondary" onClick={() => updateRows([...rows, { name: "", selected: true, times: [], unread: true, fieldStatus: { medicineName: "unreadable" } }])}>Add medicine line</Button>
        </div>
        {item.saved && <Notice tone="teal">Prescription record saved. Creating medicine tracking remains a separate step.</Notice>}
        {saveError && <p role="alert" className="text-sm text-red-800">{saveError}</p>}
        <div className="flex flex-wrap gap-2"><Button onClick={savePrescription} disabled={saveBusy}>{saveBusy ? "Saving…" : item.saved ? "Save corrections" : "Save prescription"}</Button></div>
        {!item.scheduleCreated && <div className="space-y-3 border-t border-slate-300 pt-3">
          <h3 className="font-semibold">Optional medication tracking</h3>
          <p className="text-sm text-slate-600">Saving the prescription does not create a schedule. Review the name, dose, frequency and duration first. No clock times are inferred.</p>
          <label className="block text-sm">Start date<Input type="date" value={item.scheduleStartDate ?? ""} onChange={(event) => onChange({ scheduleStartDate: event.target.value })} /></label>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={Boolean(item.scheduleConfirmed)} onChange={(event) => onChange({ scheduleConfirmed: event.target.checked })} className="mt-1" /><span>I checked each medicine name, dose, frequency and duration against my prescription or packaging. This is my confirmation, not professional verification.</span></label>
          {!scheduleReady && <p className="text-xs text-slate-500">Save the prescription first, enter or confirm all required fields, choose a start date, and check the confirmation box to enable tracking.</p>}
          <Button variant="secondary" onClick={createSchedule} disabled={!scheduleReady || existingTracking}>Create medication tracking (separate from save)</Button>
        </div>}
      </div>
    </div>
  </section>;
}
function ReviewField({ label, value, status, onChange }: { label: string; value?: string; status?: string; onChange: (value: string) => void }) {
  const userEntered = status === "user-entered";
  const unreadable = status === "unreadable" || status === "uncertain";
  const absent = status === "not-present";
  return <label className={`block border-l-4 p-2 ${userEntered ? "border-blue-700 bg-blue-50" : unreadable ? "border-red-700 bg-red-50" : absent ? "border-slate-400 bg-slate-100" : "border-amber-500 bg-amber-50"}`}>
    <span className="flex justify-between gap-2 text-xs font-medium"><span>{label}</span><span>{(status ?? "not-assessed").replaceAll("-", " ")}</span></span>
    <Input value={value ?? ""} onChange={(e) => onChange(e.target.value)} className="mt-1" />
  </label>;
}

/** Every saved prescription as a course: progress per medicine and doses taken so far. */
function Courses() {
  const hydrated = useHydrated();
  const [records] = useStore("records");
  const [medicines, setMedicines] = useStore("medicines");
  const [doses] = useStore("doses");
  const saved = records.filter((r) => r.type === "prescription").sort((a, b) => b.createdAt - a.createdAt);

  function endEarly(rxId: string) {
    if (
      !confirm(
        "End this course early? Its reminders stop, and any leftover medicine is marked as not needed so you can return it.",
      )
    )
      return;
    setMedicines((prev) =>
      prev.map((m) => (m.prescriptionId === rxId && m.status === "active" ? { ...m, status: "not-needed" } : m)),
    );
  }

  return (
    <section aria-labelledby="courses" className="mt-10">
      <h2 id="courses" className="mb-3 border-b border-slate-900 pb-2 font-serif text-2xl font-semibold">
        Your prescriptions
      </h2>
      {!hydrated ? null : saved.length === 0 ? (
        <Empty icon={<ScrollText size={32} />} title="No prescriptions yet">
          Upload one above to start tracking it.
        </Empty>
      ) : (
        <div className="space-y-4">
          {saved.map((r) => {
            const meds = medicines.filter((m) => m.prescriptionId === r.id);
            const progress = courseProgress(meds, doses);
            const running = progress.some((p) => !p.finished);
            return (
              <article key={r.id} className="border-2 border-slate-900 bg-white">
                <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-900 px-4 py-2">
                  <p className="font-mono text-xs uppercase tracking-wide text-slate-600">
                    Rx Â· {r.issueDate ? formatDate(r.issueDate) : "date not read"}
                    {r.issuer && ` Â· ${r.issuer}`}
                  </p>
                  <Badge tone={meds.length ? "green" : "amber"}>{meds.length ? running ? "Tracking active" : "Tracking ended" : "Saved · no tracking"}</Badge>
                </header>
                <div className="px-4 py-3">
                  <p className="font-serif text-xl font-semibold">{r.notes || r.title}</p>
                  {progress.length > 0 ? (
                    <ul className="mt-2">
                      {progress.map(({ med, day, totalDays, scheduled, taken, finished }) => (
                        <li
                          key={med.id}
                          className="grid gap-1 border-t border-dashed border-slate-300 py-2.5 sm:grid-cols-[1fr_auto] sm:items-center sm:gap-4"
                        >
                          <div>
                            <p className="font-medium">
                              {med.name}{" "}
                              {med.strength && <span className="font-normal text-slate-500">{med.strength}</span>}
                            </p>
                            <p className="font-mono text-xs uppercase tracking-wide text-slate-600">
                              {med.times.length ? med.times.map(formatTime).join(" Â· ") : med.frequency ? `${med.frequency} Â· no clock reminders` : "No clock reminders"}
                              {totalDays ? ` Â· day ${day} of ${totalDays}` : ""}
                              {med.status !== "active" && " Â· ended"}
                            </p>
                          </div>
                          {med.times.length > 0 && (
                            <div className="sm:w-48">
                              <div className="flex justify-between font-mono text-[11px] uppercase text-slate-600">
                                <span>Doses taken</span>
                                <span>
                                  {taken}/{scheduled}
                                </span>
                              </div>
                              <div className="mt-1 h-1.5 bg-slate-200">
                                <div
                                  className={cn("h-full", finished ? "bg-slate-500" : "bg-slate-900")}
                                  style={{ width: `${scheduled ? (taken / scheduled) * 100 : 0}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : r.extracted?.medicines.length ? (
                    <div className="mt-2 space-y-2 text-sm text-slate-600">
                      <p>{r.extracted.medicines.map((m) => m.nameAsWritten || m.name || "Unreadable medicine name").join(", ")}</p>
                      {!meds.length && <p className="text-amber-800">The prescription record is saved. No medicine tracking or reminders were created.</p>}
                    </div>
                  ) : null}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link
                      href={`/records?open=${r.id}`}
                      className="inline-flex min-h-9 items-center border border-slate-900 px-3 font-mono text-xs uppercase tracking-wide hover:bg-slate-100"
                    >
                      View photo
                    </Link>
                    {running && meds.some((m) => m.status === "active") && (
                      <Button size="sm" variant="ghost" onClick={() => endEarly(r.id)}>
                        <Trash2 size={14} /> End course early
                      </Button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
