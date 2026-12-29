import type { HealthRecord, Ingredient, Medicine, PrescriptionData, PrescriptionReview } from "./types";
import { scheduleFromPrescription, unitsFromDosage } from "./prescriptions";
import { isoDate, toForm, uid } from "./utils";
import { durationDaysFromWritten } from "./prescriptionValidation";

export interface ScheduleDecision {
  ok: boolean;
  reason?: string;
}

export function canCreatePrescriptionSchedule(review: PrescriptionReview | undefined, patientAccepted: boolean): ScheduleDecision {
  if (review?.status !== "professionally-verified" || !review.reviewedData)
    return { ok: false, reason: "A qualified reviewer must verify the medicine and instructions first." };
  if (!patientAccepted) return { ok: false, reason: "The patient must review and accept the professionally verified plan." };
  for (const medicine of review.reviewedData.medicines) {
    const actual = (value?: string) => Boolean(value?.trim()) && !/^(not specified|unreadable|unknown|n\/a)$/i.test(value!.trim());
    if (!actual(medicine.nameAsWritten || medicine.name)) return { ok: false, reason: "Medicine identity is unresolved." };
    if (!actual(medicine.strengthAsWritten || medicine.strength)) return { ok: false, reason: "Strength is missing or unresolved." };
    if (!actual(medicine.dosageAsWritten || medicine.dosage)) return { ok: false, reason: "Dose is missing or unreadable." };
    if (!actual(medicine.frequencyAsWritten || medicine.frequency)) return { ok: false, reason: "Frequency is missing or unreadable." };
    if (!(medicine.durationAsWritten || "").trim()) return { ok: false, reason: "Duration is missing or not confirmed as absent." };
    if (medicine.unreadableFields?.length) return { ok: false, reason: "Unresolved fields remain; contact the prescriber or pharmacist." };
  }
  return { ok: true };
}

/** Creates tracking records only after professional verification and patient acceptance. No clock times are inferred. */
export function medicinesFromVerifiedPrescription(data: PrescriptionData, prescriptionId: string, at = Date.now()): Medicine[] {
  const today = isoDate(new Date(at));
  return data.medicines.map((item) => {
    const duration = item.durationDays;
    const endDate = duration && duration > 0 ? isoDate(new Date(at + (duration - 1) * 86_400_000)) : undefined;
    return {
      id: uid(),
      name: (item.normalizedName || item.nameAsWritten || item.name).trim(),
      strength: item.strengthAsWritten || item.strength,
      form: toForm(item.form),
      category: "general",
      times: scheduleFromPrescription(item.frequencyAsWritten || item.frequency).times,
      frequency: item.frequencyAsWritten || item.frequency,
      unitsPerDose: undefined,
      instructions: [item.dosageAsWritten || item.dosage, item.foodInstructionsAsWritten, item.otherInstructionsAsWritten]
        .filter(Boolean).join(" · ") || undefined,
      startDate: today,
      endDate,
      status: "active",
      source: "prescription",
      prescriptionVerificationStatus: "professionally-verified",
      prescriptionId,
      addedAt: at,
      events: [{ type: "added", at, detail: "From professionally verified prescription; no clock reminder times were inferred" }],
    };
  });
}

/** Builds user-confirmed tracking records; reminder times are accepted only when the user entered them explicitly. */
export function medicinesFromPatientConfirmedPrescription(
  data: PrescriptionData,
  prescriptionId: string,
  startDate: string,
  reminderTimes: string[][],
  at = Date.now(),
  ingredients: (Ingredient[] | undefined)[] = [],
): Medicine[] {
  return data.medicines.map((item, index) => {
    const durationDays = durationDaysFromWritten(item.durationAsWritten);
    const endDate = durationDays && durationDays > 0
      ? isoDate(new Date(new Date(`${startDate}T00:00:00`).getTime() + (durationDays - 1) * 86_400_000))
      : undefined;
    return {
      id: uid(),
      name: (item.normalizedName || item.nameAsWritten || item.name).trim(),
      strength: item.strengthAsWritten || item.strength,
      form: toForm(item.form),
      category: "general",
      times: reminderTimes[index] ?? [],
      frequency: item.frequencyAsWritten || item.frequency,
      unitsPerDose: unitsFromDosage(item.dosageAsWritten || item.dosage),
      ...(ingredients[index]?.length ? { ingredients: ingredients[index], ingredientsSource: "local-catalogue" as const } : {}),
      instructions: [item.dosageAsWritten || item.dosage, item.foodInstructionsAsWritten, item.otherInstructionsAsWritten]
        .filter(Boolean).join(" · ") || undefined,
      startDate,
      endDate,
      status: "active",
      source: "prescription",
      prescriptionVerificationStatus: "user-confirmed",
      prescriptionId,
      addedAt: at,
      events: [{ type: "added", at, detail: "Tracking created after patient confirmation; reminder times were chosen by the patient" }],
    };
  });
}

/** One-time safety migration for prescription medicines created by the old auto-scheduling flow. */
export function pauseUnverifiedLegacyReminders(
  records: HealthRecord[],
  medicines: Medicine[],
  at = Date.now(),
): { records: HealthRecord[]; medicines: Medicine[]; changed: boolean } {
  const legacy = medicines.filter((medicine) => medicine.source === "prescription" && !medicine.prescriptionVerificationStatus);
  if (!legacy.length) return { records, medicines, changed: false };
  const pausedByRecord = new Map<string, Medicine[]>();
  for (const medicine of legacy) {
    if (!medicine.prescriptionId) continue;
    const list = pausedByRecord.get(medicine.prescriptionId) ?? [];
    list.push(medicine);
    pausedByRecord.set(medicine.prescriptionId, list);
  }
  const nextRecords = records.map((record) => {
    const affected = pausedByRecord.get(record.id);
    if (record.type !== "prescription" || !affected?.length || record.prescriptionReview?.status === "professionally-verified") return record;
    const review = record.prescriptionReview ?? {
      status: "awaiting-professional-review" as const,
      audit: [],
    };
    return {
      ...record,
      prescriptionReview: {
        ...review,
        status: "awaiting-professional-review" as const,
        audit: [...review.audit, {
          at,
          actor: "system" as const,
          action: `Paused legacy reminders (${affected.map((medicine) => `${medicine.name}: ${medicine.times.join(", ") || "no clock times"}`).join("; ")}); professional verification was not recorded`,
        }],
      },
    };
  });
  const nextMedicines = medicines.map((medicine) => legacy.includes(medicine) ? {
    ...medicine,
    times: [],
    prescriptionVerificationStatus: "awaiting-professional-review" as const,
  } : medicine);
  return { records: nextRecords, medicines: nextMedicines, changed: true };
}

export const MedicationSchedulingService = {
  canCreate: canCreatePrescriptionSchedule,
  create: medicinesFromVerifiedPrescription,
  migrateLegacy: pauseUnverifiedLegacyReminders,
};
