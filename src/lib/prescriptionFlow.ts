import type { PrescriptionData, PrescriptionPipelineEvidence } from "./types";

export function requiresVisionFallback(
  medicines: PrescriptionData["medicines"],
  matches: PrescriptionPipelineEvidence["databaseMatches"],
) {
  if (!medicines.length || !matches.length || matches.some((match) => match.status !== "reliable")) return true;
  return medicines.some((medicine) => !medicine.dosageAsWritten && !medicine.dosage ||
    !medicine.frequencyAsWritten && !medicine.frequency || !medicine.durationAsWritten);
}

export function userEnteredFieldStatus(value: string) {
  return value.trim() && !/^(unknown|unreadable|n\/a)$/i.test(value.trim())
    ? "user-entered" as const
    : "unreadable" as const;
}

/** Saving the source transcription is allowed even when every medicine field is unresolved. */
export function canSavePrescriptionRecord(data: PrescriptionData | undefined): data is PrescriptionData {
  return Boolean(data);
}

export function canCreatePatientSchedule(input: {
  medicines: PrescriptionData["medicines"];
  startDate?: string;
  confirmed: boolean;
}) {
  if (!input.confirmed || !input.startDate || !input.medicines.length) return false;
  const known = (value?: string) => Boolean(value?.trim()) && !/^(unknown|unreadable|n\/a)$/i.test(value!.trim());
  return input.medicines.every((medicine) => {
    const duration = medicine.durationAsWritten?.trim();
    return known(medicine.nameAsWritten || medicine.name) && known(medicine.dosageAsWritten || medicine.dosage) &&
      known(medicine.frequencyAsWritten || medicine.frequency) && Boolean(duration) && !/^(unknown|unreadable|n\/a)$/i.test(duration!);
  });
}

/** This is the last client-side gate before any photo bytes are sent to a vision provider. */
export async function withExplicitVisionConsent<T>(consent: boolean, sendPhoto: () => Promise<T>): Promise<T> {
  if (!consent) throw new Error("Explicit consent is required before sending this photo for AI vision analysis.");
  return sendPhoto();
}

export function prescriptionFieldConflicts(ocr: PrescriptionData | undefined, vision: PrescriptionData): string[] {
  if (!ocr) return [];
  const labels = [
    ["medicine name", (item: PrescriptionData["medicines"][number]) => item.nameAsWritten || item.name],
    ["strength", (item: PrescriptionData["medicines"][number]) => item.strengthAsWritten || item.strength],
    ["dose", (item: PrescriptionData["medicines"][number]) => item.dosageAsWritten || item.dosage],
    ["frequency", (item: PrescriptionData["medicines"][number]) => item.frequencyAsWritten || item.frequency],
    ["duration", (item: PrescriptionData["medicines"][number]) => item.durationAsWritten],
  ] as const;
  const conflicts: string[] = [];
  const count = Math.min(ocr.medicines.length, vision.medicines.length);
  for (let index = 0; index < count; index++) {
    for (const [label, valueOf] of labels) {
      const left = valueOf(ocr.medicines[index])?.trim();
      const right = valueOf(vision.medicines[index])?.trim();
      if (left && right && left.toLowerCase().replace(/\s+/g, " ") !== right.toLowerCase().replace(/\s+/g, " "))
        conflicts.push(`Medicine ${index + 1} ${label}: OCR “${left}” vs AI “${right}”.`);
    }
  }
  if (ocr.medicines.length !== vision.medicines.length)
    conflicts.push(`OCR found ${ocr.medicines.length} medicine line(s); AI found ${vision.medicines.length}.`);
  return conflicts;
}
