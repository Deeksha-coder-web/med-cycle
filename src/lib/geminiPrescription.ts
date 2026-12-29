import "server-only";
import { Type, type Schema, type GoogleGenAI } from "@google/genai";
import { generate } from "./gemini";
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
          nameAsWritten: { type: Type.STRING, description: "Medicine or brand name only, letter for letter; blank if unreadable" },
          strengthAsWritten: { type: Type.STRING },
          form: { type: Type.STRING },
          dosageAsWritten: { type: Type.STRING },
          frequencyAsWritten: { type: Type.STRING },
          durationAsWritten: { type: Type.STRING },
          durationDays: { type: Type.INTEGER, description: "Course length in days, only if a duration is written" },
          timesPerDay: { type: Type.INTEGER, description: "Doses a day, only if a frequency is written; 0 if only when needed" },
          foodInstructionsAsWritten: { type: Type.STRING },
          otherInstructionsAsWritten: { type: Type.STRING },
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
        required: ["nameAsWritten", "raw", "strengthAsWritten", "dosageAsWritten", "frequencyAsWritten", "durationAsWritten", "unreadableFields", "uncertaintyReason", "fieldConfidence"],
      },
    },
    advice: { type: Type.STRING },
    unreadable: { type: Type.STRING },
  },
  required: ["originalTranscription", "medicines"],
};

const PROMPT = `Transcribe the visible content of this prescription exactly. Return the original transcription and one object per medicine line.
Do not guess unclear handwriting, replace names with familiar medicines, normalize abbreviations, infer any missing dose/frequency/duration, or interpret ambiguous abbreviations. Preserve uncertain characters as written and mark the affected fields unreadable. Put literal visible strings in all *AsWritten fields. Never convert frequency into clock times. Distinguish medicine strength, dose per administration, frequency, duration, and quantity. A readable strength does not establish medicine identity. Confidence labels are subjective model self-assessments, not probabilities. Explain uncertainty. 
In "raw" copy the whole medicine line character for character, because other software checks it. Keep durations exactly as written, including doctors' fractions: "5/7" (5 days), "1/52" (1 week), "1/12" (1 month). A number followed by "mo", "m", "wk" or "d" is a duration, not a strength.
List only medicines. Skip tests, procedures, plans, diagnoses and advice (for example "Plan: FESS", "CBC", "Temp chart").
If a word is unclear, give the letters you can see and also list that field in unreadableFields. Write date as YYYY-MM-DD if it is readable.
This is transcription only, not medical advice. If the photo is not a prescription, return an empty medicines list and explain that in unreadable.`;

export async function transcribePrescription(ai: GoogleGenAI, mimeType: string, imageData: string) {
  const read = async (temperature: number) => {
    const response = await generate(ai, {
      contents: [{ role: "user", parts: [{ inlineData: { mimeType, data: imageData } }, { text: PROMPT }] }],
      config: { responseMimeType: "application/json", responseSchema: SCHEMA, temperature },
    }, 30_000); // handwriting takes longer than printed packs
    return { text: response.text ?? "", model: response.modelVersion };
  };
  const parse = ({ text, model }: Awaited<ReturnType<typeof read>>): { data: PrescriptionData; model?: string } =>
    ({ data: validatePrescriptionResponse(safeParseModelJson(text)), model });
  const first = await read(0);
  try {
    return parse(first);
  } catch {
    // Now and then the reply comes back cut off or garbled; a second try nearly always works.
    return parse(await read(0.3));
  }
}

export const GeminiPrescriptionService = { transcribe: transcribePrescription };
