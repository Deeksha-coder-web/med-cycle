import type { PrescriptionData, PrescriptionItem } from "./types";

export interface ValidationIssue {
  medicineIndex: number;
  field: "medicineName" | "strength" | "dosage" | "frequency" | "duration";
  reason: string;
}

export function durationDaysFromWritten(text?: string): number | undefined {
  if (!text) return undefined;
  const normalized = text.trim().toLowerCase().replace(/^for\s+/, "");
  // Doctors' fractions: 5/7 = 5 days, 2/52 = 2 weeks, 1/12 = 1 month
  const fraction = /^(?:x\s*)?(\d{1,2})\s*\/\s*(7|52|12)$/.exec(normalized);
  if (fraction) return Number(fraction[1]) * { "7": 1, "52": 7, "12": 30 }[fraction[2] as "7" | "52" | "12"];
  const match = /^(?:x\s*)?(\d{1,3})\s*(d|day|days|wk|wks|week|weeks|mo|mth|month|months)?$/.exec(normalized);
  if (!match) return undefined;
  const value = Number(match[1]);
  const unit = match[2];
  return value * (unit?.startsWith("w") ? 7 : unit === "mo" || unit?.startsWith("m") ? 30 : 1);
}

/** Validation reports omissions and ambiguity; it never fills a value from another field. */
export function validatePrescriptionExtraction(data: PrescriptionData): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  data.medicines.forEach((medicine, medicineIndex) => {
    const uncertain = new Set(medicine.unreadableFields ?? []);
    const checks: [ValidationIssue["field"], string | undefined, boolean][] = [
      ["medicineName", medicine.nameAsWritten || medicine.name, true],
      ["strength", medicine.strengthAsWritten || medicine.strength, true],
      ["dosage", medicine.dosageAsWritten || medicine.dosage, true],
      ["frequency", medicine.frequencyAsWritten || medicine.frequency, true],
      ["duration", medicine.durationAsWritten, true],
    ];
    for (const [field, value, required] of checks) {
      const unreadKey = field === "medicineName" ? "name" : field;
      if (uncertain.has(unreadKey)) {
        issues.push({ medicineIndex, field, reason: medicine.uncertaintyReason || "Model marked this field uncertain." });
      } else if (!value && required) {
        issues.push({ medicineIndex, field, reason: "Field was not present or was not transcribed." });
      }
    }
  });
  return issues;
}

export function allFieldsProfessionallyReviewed(data: PrescriptionData): boolean {
  return data.medicines.length > 0 && data.medicines.every((medicine: PrescriptionItem) => {
    const name = (medicine.nameAsWritten || medicine.name || "").trim();
    const dosage = (medicine.dosageAsWritten || medicine.dosage || "").trim();
    const frequency = (medicine.frequencyAsWritten || medicine.frequency || "").trim();
    const strength = (medicine.strengthAsWritten || medicine.strength || "").trim();
    const duration = (medicine.durationAsWritten || "").trim();
    return Boolean(name && strength && dosage && frequency && duration) && !(medicine.unreadableFields?.length);
  });
}

export const PrescriptionValidationService = {
  validate: validatePrescriptionExtraction,
  reviewed: allFieldsProfessionallyReviewed,
  durationDaysFromWritten,
};
