import "server-only";
import { Type, type Schema, type GoogleGenAI } from "@google/genai";
import { errorMessage, generatePrimary } from "./gemini";
import { analyseItem } from "./rxanalyse";
import { safeParseModelJson, validatePrescriptionResponse } from "./prescriptionResponse";
import type { PrescriptionData } from "./types";

const SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    originalTranscription: { type: Type.STRING },
    doctorName: { type: Type.STRING },
    clinic: { type: Type.STRING },
    date: { type: Type.STRING },
    patientName: { type: Type.STRING },
    diagnosis: { type: Type.STRING },
    medicines: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          raw: { type: Type.STRING, description: "Exact visible medicine line, including ambiguous characters" },
          name: { type: Type.STRING, description: "Medicine name as written; blank if unreadable" },
          nameAsWritten: { type: Type.STRING },
          normalizedName: { type: Type.STRING, description: "Only when unambiguous; otherwise blank" },
          strength: { type: Type.STRING },
          strengthAsWritten: { type: Type.STRING },
          form: { type: Type.STRING },
          dosage: { type: Type.STRING },
          dosageAsWritten: { type: Type.STRING },
          frequency: { type: Type.STRING },
          frequencyAsWritten: { type: Type.STRING },
          durationAsWritten: { type: Type.STRING },
          durationDays: { type: Type.INTEGER },
          foodInstructionsAsWritten: { type: Type.STRING },
          otherInstructionsAsWritten: { type: Type.STRING },
          instructions: { type: Type.STRING },
          unreadableFields: { type: Type.ARRAY, items: { type: Type.STRING } },
          uncertaintyReason: { type: Type.STRING },
          fieldConfidence: {
            type: Type.OBJECT,
            properties: {
              medicineName: { type: Type.STRING, enum: ["high", "medium", "low", "not-assessed"] },
              strength: { type: Type.STRING, enum: ["high", "medium", "low", "not-assessed"] },
              dosage: { type: Type.STRING, enum: ["high", "medium", "low", "not-assessed"] },
              frequency: { type: Type.STRING, enum: ["high", "medium", "low", "not-assessed"] },
              duration: { type: Type.STRING, enum: ["high", "medium", "low", "not-assessed"] },
              foodInstructions: { type: Type.STRING, enum: ["high", "medium", "low", "not-assessed"] },
              otherInstructions: { type: Type.STRING, enum: ["high", "medium", "low", "not-assessed"] },
            },
          },
        },
        required: ["name", "nameAsWritten", "raw", "strengthAsWritten", "dosageAsWritten", "frequencyAsWritten", "durationAsWritten", "unreadableFields", "uncertaintyReason", "fieldConfidence"],
      },
    },
    advice: { type: Type.STRING },
    unreadable: { type: Type.STRING },
  },
  required: ["originalTranscription", "medicines"],
};

const PROMPT = `Transcribe the visible content of this prescription exactly. Return the original transcription and one object per medicine line.
Do not guess unclear handwriting, replace names with familiar medicines, normalize abbreviations, infer any missing dose/frequency/duration, or interpret ambiguous abbreviations. Preserve uncertain characters as written and mark the affected fields unreadable. Put literal visible strings in all *AsWritten fields. Never convert frequency into clock times. Distinguish medicine strength, dose per administration, frequency, duration, and quantity. A readable strength does not establish medicine identity. Confidence labels are subjective model self-assessments, not probabilities. Explain uncertainty. This is transcription only, not medical advice. If the photo is not a prescription, return an empty medicines list and explain that in unreadable.`;

export async function transcribePrescription(ai: GoogleGenAI, mimeType: string, imageData: string) {
  try {
    const response = await generatePrimary(ai, {
      contents: [{ role: "user", parts: [{ inlineData: { mimeType, data: imageData } }, { text: PROMPT }] }],
      config: { responseMimeType: "application/json", responseSchema: SCHEMA, temperature: 0 },
    }, 25_000);
    const data: PrescriptionData = validatePrescriptionResponse(safeParseModelJson(response.text ?? ""));
    const analysis = data.medicines.map(analyseItem);
    return { data, analysis, model: response.modelVersion };
  } catch (error) {
    throw new Error(errorMessage(error));
  }
}

export const GeminiPrescriptionService = { transcribe: transcribePrescription };
