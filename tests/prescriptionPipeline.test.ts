import assert from "node:assert/strict";
import test from "node:test";
import { matchTranscriptionToMedicine } from "../src/lib/medicineMatching";
import { canCreatePrescriptionSchedule, medicinesFromVerifiedPrescription, pauseUnverifiedLegacyReminders } from "../src/lib/medicationScheduling";
import { compareOcrAndGemini } from "../src/lib/prescriptionOcr";
import { safeParseModelJson, validatePrescriptionResponse } from "../src/lib/prescriptionResponse";
import { durationDaysFromWritten, validatePrescriptionExtraction } from "../src/lib/prescriptionValidation";
import { imageQualityWarnings } from "../src/lib/prescriptionImage";
import { scheduleFromPrescription } from "../src/lib/prescriptions";
import type { HealthRecord, Medicine, PrescriptionData, PrescriptionItem, PrescriptionReview } from "../src/lib/types";

function item(overrides: Partial<PrescriptionItem> = {}): PrescriptionItem {
  return {
    name: "Examplemed",
    raw: "Examplemed 20 mg 1 tablet 1-0-1 x5d",
    nameAsWritten: "Examplemed",
    strengthAsWritten: "20 mg",
    dosageAsWritten: "1 tablet",
    frequencyAsWritten: "1-0-1",
    durationAsWritten: "x5d",
    durationDays: 5,
    fieldConfidence: { medicineName: "high", strength: "high", dosage: "high", frequency: "high", duration: "high" },
    ...overrides,
  };
}

function data(...items: PrescriptionItem[]): PrescriptionData {
  return { originalTranscription: items.map((entry) => entry.raw).join("\n"), medicines: items };
}

function verifiedReview(reading: PrescriptionData): PrescriptionReview {
  return {
    status: "professionally-verified",
    reviewedData: reading,
    reviewer: { name: "Demo Pharmacist", registration: "DEMO-1", verifiedAt: 100 },
    audit: [],
  };
}

test("clear printed transcription is structurally extracted but still cannot auto-create reminders", () => {
  const reading = data(item());
  assert.deepEqual(validatePrescriptionExtraction(reading), []);
  assert.equal(canCreatePrescriptionSchedule(undefined, false).ok, false);
});

test("clear handwriting stays unverified even when model self-assessment says high", () => {
  const reading = data(item({ fieldConfidence: { medicineName: "high" } }));
  assert.equal(canCreatePrescriptionSchedule(undefined, true).ok, false);
  assert.equal(validatePrescriptionExtraction(reading).length, 0);
});

test("ambiguous handwritten medicine name returns unresolved identity", () => {
  const match = matchTranscriptionToMedicine("Aliz");
  assert.equal(match.code, "MEDICINE_IDENTITY_UNRESOLVED");
  assert.equal(match.candidate, undefined);
});

test("incorrect familiar medicine suggestion is not surfaced as a fuzzy candidate", () => {
  const match = matchTranscriptionToMedicine("DefinitelyNotARealDrug Brand");
  assert.equal(match.status, "unresolved");
  assert.equal(match.candidate, undefined);
});

test("readable strength does not resolve an ambiguous medicine identity", () => {
  const match = matchTranscriptionToMedicine("Unclear Scribble", "500 mg");
  assert.equal(match.status, "unresolved");
  assert.equal(match.candidate, undefined);
});

test("readable medicine with unreadable dosage blocks extraction approval and scheduling", () => {
  const reading = data(item({ dosageAsWritten: undefined, dosage: undefined, unreadableFields: ["dosage"] }));
  assert.ok(validatePrescriptionExtraction(reading).some((issue) => issue.field === "dosage"));
  assert.equal(canCreatePrescriptionSchedule(verifiedReview(reading), true).ok, false);
});

test("missing duration is flagged and leaves the prescription pending", () => {
  const reading = data(item({ durationAsWritten: undefined, durationDays: undefined }));
  assert.ok(validatePrescriptionExtraction(reading).some((issue) => issue.field === "duration"));
  assert.equal(canCreatePrescriptionSchedule(verifiedReview(reading), true).ok, false);
});

test("frequency shorthand is never converted to exact administration times", () => {
  assert.deepEqual(scheduleFromPrescription("1-0-1").times, []);
  assert.deepEqual(scheduleFromPrescription("BD").times, []);
  assert.deepEqual(scheduleFromPrescription("08:00 and 20:00").times, ["08:00", "20:00"]);
});

test("blurred and low-resolution image metrics request a retake", () => {
  const warnings = imageQualityWarnings({ width: 400, height: 600, blurVariance: 10, brightness: 35, skewDegrees: 12, perspectiveRatio: 1.6, edgeDarkRatio: 0.5 });
  assert.ok(warnings.some((warning) => /resolution/i.test(warning)));
  assert.ok(warnings.some((warning) => /blurry/i.test(warning)));
  assert.ok(warnings.some((warning) => /lighting/i.test(warning)));
  assert.ok(warnings.some((warning) => /rotated/i.test(warning)));
  assert.ok(warnings.some((warning) => /perspective/i.test(warning)));
  assert.ok(warnings.some((warning) => /cropped/i.test(warning)));
});

test("multiple medicines remain separate and no clock reminders are generated", () => {
  const reading = data(item(), item({ name: "Secondmed", nameAsWritten: "Secondmed", raw: "Secondmed 10 mg 1 tab OD x5d", strengthAsWritten: "10 mg", dosageAsWritten: "1 tab", frequencyAsWritten: "OD" }));
  const meds = medicinesFromVerifiedPrescription(reading, "rx-1", 1000);
  assert.equal(meds.length, 2);
  assert.deepEqual(meds.map((medicine) => medicine.times), [[], []]);
  assert.equal(meds[0].frequency, "1-0-1");
});

test("conflicting OCR and Gemini text is raised for reviewer attention", () => {
  const conflict = compareOcrAndGemini("Amoxicillin 500mg twice daily", "Metformin 850mg once daily");
  assert.equal(conflict.hasConflict, true);
});

test("invalid Gemini JSON is rejected instead of silently filled", () => {
  assert.throws(() => safeParseModelJson("not JSON"), /not valid JSON/i);
});

test("medicine absent from database remains explicitly unresolved", () => {
  const match = matchTranscriptionToMedicine("Madeupmedicine 721");
  assert.equal(match.code, "MEDICINE_IDENTITY_UNRESOLVED");
});

test("patient unable to identify handwriting gets no selection candidates", () => {
  const match = matchTranscriptionToMedicine("");
  assert.equal(match.status, "unresolved");
  assert.equal(match.candidate, undefined);
  assert.equal(match.fieldStatus, "unreadable");
});

test("unverified prescription cannot create medicine records or reminders", () => {
  const reading = data(item({ name: "", nameAsWritten: undefined, unreadableFields: ["name"] }));
  assert.equal(canCreatePrescriptionSchedule(verifiedReview(reading), true).ok, false);
  assert.equal(canCreatePrescriptionSchedule(undefined, true).ok, false);
});

test("response validator preserves blanks and labels missing model confidence unassessed", () => {
  const result = validatePrescriptionResponse({ medicines: [{ raw: "?", nameAsWritten: "" }] });
  assert.equal(result.medicines[0].name, "");
  assert.equal(result.medicines[0].fieldConfidence?.medicineName, "not-assessed");
});

test("duration parser reads only explicit duration text, never strength or quantity", () => {
  assert.equal(durationDaysFromWritten("x5d"), 5);
  assert.equal(durationDaysFromWritten("2 weeks"), 14);
  assert.equal(durationDaysFromWritten("500 mg"), undefined);
  assert.equal(durationDaysFromWritten("10 tablets"), undefined);
});

test("legacy auto-generated prescription reminders are paused and audited", () => {
  const record = { id: "rx-old", type: "prescription", createdAt: 1, extracted: data(item()) } as HealthRecord;
  const medicine = {
    id: "med-old", name: "Examplemed", form: "tablet", category: "general", times: ["09:00", "21:00"],
    status: "active", source: "prescription", addedAt: 1, prescriptionId: "rx-old",
  } as Medicine;
  const migrated = pauseUnverifiedLegacyReminders([record], [medicine], 99);
  assert.equal(migrated.changed, true);
  assert.deepEqual(migrated.medicines[0].times, []);
  assert.equal(migrated.medicines[0].prescriptionVerificationStatus, "awaiting-professional-review");
  assert.match(migrated.records[0].prescriptionReview?.audit[0].action || "", /09:00/);
});

