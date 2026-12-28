import assert from "node:assert/strict";
import test from "node:test";
import { POST as ocrRoute, matchOcrMedicine } from "../src/app/api/prescriptions/ocr/route";
import { POST as extractRoute } from "../src/app/api/extract/route";
import { canCreatePatientSchedule, canSavePrescriptionRecord, prescriptionFieldConflicts, requiresVisionFallback, userEnteredFieldStatus, withExplicitVisionConsent } from "../src/lib/prescriptionFlow";
import type { PrescriptionData, PrescriptionItem } from "../src/lib/types";

async function scan(text: string) {
  const response = await ocrRoute(new Request("http://localhost/api/prescriptions/ocr", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }),
  }));
  return { status: response.status, body: await response.json() as {
    data: PrescriptionData;
    reliable: boolean;
    databaseMatches: { status: string; reason: string }[];
  } };
}

test("printed Dolo prescription gets an exact database match through local OCR text only", async () => {
  const result = await scan("Tab Dolo 650 mg 1 tablet 1-0-1 x 5 days after food");
  assert.equal(result.status, 200);
  assert.equal(result.body.reliable, true);
  assert.equal(result.body.data.medicines[0].databaseMatch?.candidate, "Dolo 650 Tablet");
  assert.equal(result.body.data.medicines[0].frequencyAsWritten, "1-0-1");
  assert.equal(result.body.data.medicines[0].durationDays, 5);
});

test("OCR lines split across medicine and dosage rows are joined without losing the raw text", async () => {
  const result = await scan("Tab Dolo 650 mg\n1 tablet 1-0-1 x 5 days after food");
  assert.equal(result.body.data.medicines.length, 1);
  assert.equal(result.body.data.medicines[0].nameAsWritten, "Dolo");
  assert.equal(result.body.data.medicines[0].dosageAsWritten, "1 tablet");
  assert.equal(result.body.data.medicines[0].databaseMatch?.status, "reliable");
  assert.match(result.body.data.medicines[0].raw ?? "", /1-0-1/);
});

test("exact name plus matching strength is accepted, while misspelled handwriting is not fuzzy-selected", async () => {
  const exact = await scan("Dolo 650 mg 1 tablet OD x5d");
  const handwritten = await scan("Amoxcillin 500 mg 1 tablet BD x5d");
  assert.equal(exact.body.reliable, true);
  assert.notEqual(handwritten.body.databaseMatches[0]?.status, "reliable");
  assert.equal(handwritten.body.data.medicines[0].databaseMatch?.candidate, undefined);
});

test("missing dosage and missing duration remain blank rather than being filled in", async () => {
  const noDose = await scan("Dolo 650 mg 1-0-1 x5d");
  const noDuration = await scan("Dolo 650 mg 1 tablet 1-0-1");
  assert.equal(noDose.body.data.medicines[0].dosageAsWritten, undefined);
  assert.equal(noDuration.body.data.medicines[0].durationAsWritten, undefined);
  assert.equal(requiresVisionFallback(noDose.body.data.medicines, noDose.body.databaseMatches as never), true);
  assert.equal(requiresVisionFallback(noDuration.body.data.medicines, noDuration.body.databaseMatches as never), true);
});

test("unreadable OCR text returns an unresolved result instead of inventing a medicine", async () => {
  const result = await scan("");
  assert.equal(result.body.data.medicines.length, 0);
  assert.equal(result.body.reliable, false);
  assert.equal(requiresVisionFallback(result.body.data.medicines, []), true);
});

test("a brand with multiple catalogue strengths stays ambiguous when strength was not read", async () => {
  const result = await scan("Dolo");
  assert.equal(result.body.reliable, false);
  assert.equal(result.body.data.medicines[0].databaseMatch?.status, "ambiguous");
});

test("database read errors are reported as unavailable, not guessed", () => {
  const medicine: PrescriptionItem = { name: "Dolo", nameAsWritten: "Dolo" };
  const result = matchOcrMedicine(medicine, () => { throw new Error("catalogue offline"); });
  assert.equal(result.status, "unavailable");
});

test("local OCR does not invoke an AI provider without explicit per-photo consent", async () => {
  let calls = 0;
  await assert.rejects(withExplicitVisionConsent(false, async () => { calls++; return "sent"; }), /explicit consent/i);
  assert.equal(calls, 0);
});

test("explicit consent invokes the selected vision provider once", async () => {
  let calls = 0;
  const result = await withExplicitVisionConsent(true, async () => { calls++; return "transcribed"; });
  assert.equal(result, "transcribed");
  assert.equal(calls, 1);
});

test("server extract endpoint refuses prescription image transmission without consent", async () => {
  const response = await extractRoute(new Request("http://localhost/api/extract", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "prescription", image: "data:image/jpeg;base64,AA==", consent: false }),
  }));
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /consent/i);
});

test("server rejects missing or unsupported prescription image data clearly", async () => {
  const response = await extractRoute(new Request("http://localhost/api/extract", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode: "prescription", image: "data:image/gif;base64,AA==", consent: true }),
  }));
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /JPEG, PNG or WebP/i);
});

test("OCR and AI field disagreements are stored as explicit conflicts", () => {
  const ocr: PrescriptionData = { medicines: [{ name: "Dolo", strength: "650 mg", frequency: "OD" }] };
  const ai: PrescriptionData = { medicines: [{ name: "Dolo", strength: "500 mg", frequency: "BD" }] };
  const conflicts = prescriptionFieldConflicts(ocr, ai);
  assert.equal(conflicts.length, 2);
  assert.match(conflicts.join(" "), /strength/);
  assert.match(conflicts.join(" "), /frequency/);
});

test("user corrections are labeled as user-entered and unresolved records remain saveable", () => {
  const unresolved: PrescriptionData = { medicines: [{ name: "", unreadableFields: ["name"] }] };
  assert.equal(userEnteredFieldStatus("CorrectedName"), "user-entered");
  assert.equal(userEnteredFieldStatus(""), "unreadable");
  assert.equal(userEnteredFieldStatus("Unknown"), "unreadable");
  assert.equal(canSavePrescriptionRecord(unresolved), true);
});

test("schedule requires user confirmation, date and readable dose/frequency/duration", () => {
  const complete: PrescriptionData["medicines"] = [{ name: "Dolo", dosage: "1 tablet", frequency: "OD", durationAsWritten: "5 days" }];
  assert.equal(canCreatePatientSchedule({ medicines: complete, startDate: "2026-12-13", confirmed: true }), true);
  assert.equal(canCreatePatientSchedule({ medicines: complete, startDate: "2026-12-13", confirmed: false }), false);
  assert.equal(canCreatePatientSchedule({ medicines: [{ ...complete[0], dosage: undefined }], startDate: "2026-12-13", confirmed: true }), false);
  assert.equal(canCreatePatientSchedule({ medicines: [{ ...complete[0], durationAsWritten: "Not specified" }], startDate: "2026-12-13", confirmed: true }), true);
});

test("medicine tracking defaults to no reminders; only explicit entered clock times are retained", async () => {
  const { medicinesFromPatientConfirmedPrescription } = await import("../src/lib/medicationScheduling");
  const data: PrescriptionData = { medicines: [{ name: "Dolo", dosage: "1 tablet", frequency: "1-0-1", durationAsWritten: "5 days", durationDays: 5 }] };
  const withoutTimes = medicinesFromPatientConfirmedPrescription(data, "rx-1", "2026-12-13", [[]], 1000);
  const explicit = medicinesFromPatientConfirmedPrescription(data, "rx-2", "2026-12-13", [["08:00", "20:00"]], 1000);
  assert.deepEqual(withoutTimes[0].times, []);
  assert.deepEqual(explicit[0].times, ["08:00", "20:00"]);
  assert.equal(withoutTimes[0].prescriptionVerificationStatus, "user-confirmed");
});
