import type { ModelConfidence, PrescriptionData, PrescriptionFieldStatus } from "./types";

/** Parse plain JSON, fenced JSON, or a single JSON object surrounded by prose; never invent data on failure. */
export function safeParseModelJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
    throw new Error("The model response was not valid JSON. Please retry with a clearer photo.");
  }
}

function textField(value: unknown): string | undefined {
  const text = typeof value === "string" ? value.trim() : "";
  // "Not specified", "N/A" and the like mean the prescription didn't say.
  return text && !/^(not (specified|written|present|mentioned|visible)|none|null|n\/a|-+)$/i.test(text) ? text.slice(0, 1000) : undefined;
}

const confidenceLabels = new Set<ModelConfidence>(["high", "medium", "low", "not-assessed"]);

/** Runtime schema validation for the TypeScript application. Missing fields remain blank/unassessed. */
export function validatePrescriptionResponse(value: unknown): PrescriptionData {
  if (!value || typeof value !== "object") throw new Error("The model response did not match the prescription schema.");
  const input = value as Record<string, unknown>;
  if (!Array.isArray(input.medicines)) throw new Error("The model response did not include a valid medicines list.");
  const medicines = input.medicines.map((entry) => {
    if (!entry || typeof entry !== "object") throw new Error("The model returned an invalid medicine entry.");
    const m = entry as Record<string, unknown>;
    const sourceConfidence = m.fieldConfidence && typeof m.fieldConfidence === "object"
      ? (m.fieldConfidence as Record<string, unknown>)
      : {};
    const confidence = (field: string): ModelConfidence => {
      const value = sourceConfidence[field];
      return typeof value === "string" && confidenceLabels.has(value as ModelConfidence)
        ? value as ModelConfidence
        : "not-assessed";
    };
    const fieldStatus = (field: string, value: string | undefined, unreadableKey: string): PrescriptionFieldStatus => {
      if (unreadableFields.includes(unreadableKey)) return "unreadable";
      if (!value) return "not-present";
      return confidence(field) === "low" ? "uncertain" : "extracted";
    };
    const unreadableFields = Array.isArray(m.unreadableFields)
      ? m.unreadableFields.filter((field): field is string => typeof field === "string").slice(0, 12)
      : [];
    const nameAsWritten = textField(m.nameAsWritten) ?? textField(m.name);
    const strengthAsWritten = textField(m.strengthAsWritten) ?? textField(m.strength);
    const dosageAsWritten = textField(m.dosageAsWritten) ?? textField(m.dosage);
    const frequencyAsWritten = textField(m.frequencyAsWritten) ?? textField(m.frequency);
    const foodInstructionsAsWritten = textField(m.foodInstructionsAsWritten);
    const otherInstructionsAsWritten = textField(m.otherInstructionsAsWritten);
    const durationAsWritten = textField(m.durationAsWritten);
    return {
      name: nameAsWritten ?? "",
      raw: textField(m.raw),
      nameAsWritten,
      normalizedName: textField(m.normalizedName),
      strength: strengthAsWritten,
      strengthAsWritten,
      form: textField(m.form),
      dosage: dosageAsWritten,
      dosageAsWritten,
      frequency: frequencyAsWritten,
      frequencyAsWritten,
      durationAsWritten,
      durationDays: typeof m.durationDays === "number" && Number.isInteger(m.durationDays) && m.durationDays > 0
        ? m.durationDays
        : undefined,
      timesPerDay: typeof m.timesPerDay === "number" && Number.isInteger(m.timesPerDay) && m.timesPerDay >= 0 && m.timesPerDay <= 12 && frequencyAsWritten
        ? m.timesPerDay
        : undefined,
      foodInstructionsAsWritten,
      otherInstructionsAsWritten,
      instructions: textField(m.instructions) ?? ([foodInstructionsAsWritten, otherInstructionsAsWritten].filter(Boolean).join(" · ") || undefined),
      unreadableFields,
      uncertaintyReason: textField(m.uncertaintyReason),
      fieldConfidence: {
        medicineName: confidence("medicineName"),
        strength: confidence("strength"),
        dosage: confidence("dosage"),
        frequency: confidence("frequency"),
        duration: confidence("duration"),
        foodInstructions: confidence("foodInstructions"),
        otherInstructions: confidence("otherInstructions"),
      },
      fieldStatus: {
        medicineName: fieldStatus("medicineName", nameAsWritten, "name"),
        strength: fieldStatus("strength", strengthAsWritten, "strength"),
        form: textField(m.form) ? "extracted" as const : "not-present" as const,
        dosage: fieldStatus("dosage", dosageAsWritten, "dosage"),
        frequency: fieldStatus("frequency", frequencyAsWritten, "frequency"),
        duration: fieldStatus("duration", durationAsWritten, "duration"),
        foodInstructions: fieldStatus("foodInstructions", foodInstructionsAsWritten, "foodInstructions"),
        otherInstructions: fieldStatus("otherInstructions", otherInstructionsAsWritten, "otherInstructions"),
      },
    };
  });
  return {
    doctorName: textField(input.doctorName),
    clinic: textField(input.clinic),
    date: textField(input.date),
    patientName: textField(input.patientName),
    diagnosis: textField(input.diagnosis),
    medicines,
    advice: textField(input.advice),
    unreadable: textField(input.unreadable),
    originalTranscription: textField(input.originalTranscription),
  };
}

export const PrescriptionExtractionService = {
  parse: safeParseModelJson,
  validate: validatePrescriptionResponse,
};
