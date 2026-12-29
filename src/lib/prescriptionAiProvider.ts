import "server-only";
import { GeminiPrescriptionService } from "./geminiPrescription";
import { safeParseModelJson, validatePrescriptionResponse } from "./prescriptionResponse";
import type { PrescriptionData } from "./types";

export type PrescriptionAiProvider = "gemini" | "openai";

export interface PrescriptionVisionProvider {
  readonly id: PrescriptionAiProvider;
  transcribe(mimeType: string, imageBase64: string): Promise<{ data: PrescriptionData; model: string }>;
}

const OPENAI_PROMPT = `Transcribe this prescription image. This is transcription only, not medical advice.
Preserve the medicine names exactly as visibly written, including uncertain characters. Make a separate object for each medicine line. Extract strength, dose per administration, frequency, duration, food instructions and other instructions independently. Use empty strings for unreadable or absent text. Do not guess a medicine from familiar spelling, complete ambiguous characters, infer missing dose/frequency/duration, expand ambiguous abbreviations, or convert frequency into clock times. Keep the full original transcription. If this is not a prescription, return an empty medicines array and explain why.`;

const RESPONSE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    originalTranscription: { type: "string" },
    doctorName: { type: "string" }, clinic: { type: "string" }, date: { type: "string" },
    patientName: { type: "string" }, diagnosis: { type: "string" }, advice: { type: "string" }, unreadable: { type: "string" },
    medicines: {
      type: "array",
      items: {
        type: "object", additionalProperties: false,
        properties: {
          raw: { type: "string" }, name: { type: "string" }, nameAsWritten: { type: "string" }, normalizedName: { type: "string" },
          strength: { type: "string" }, strengthAsWritten: { type: "string" }, form: { type: "string" },
          dosage: { type: "string" }, dosageAsWritten: { type: "string" }, frequency: { type: "string" }, frequencyAsWritten: { type: "string" },
          durationAsWritten: { type: "string" }, durationDays: { type: ["integer", "null"] },
          foodInstructionsAsWritten: { type: "string" }, otherInstructionsAsWritten: { type: "string" }, instructions: { type: "string" },
          unreadableFields: { type: "array", items: { type: "string" } }, uncertaintyReason: { type: "string" },
          fieldConfidence: { type: "object", additionalProperties: false,
            properties: Object.fromEntries(["medicineName", "strength", "dosage", "frequency", "duration", "foodInstructions", "otherInstructions"].map((key) => [key, { type: "string", enum: ["high", "medium", "low", "not-assessed"] }])),
            required: ["medicineName", "strength", "dosage", "frequency", "duration", "foodInstructions", "otherInstructions"],
          },
        },
        required: ["raw", "name", "nameAsWritten", "normalizedName", "strength", "strengthAsWritten", "form", "dosage", "dosageAsWritten", "frequency", "frequencyAsWritten", "durationAsWritten", "durationDays", "foodInstructionsAsWritten", "otherInstructionsAsWritten", "instructions", "unreadableFields", "uncertaintyReason", "fieldConfidence"],
      },
    },
  },
  required: ["originalTranscription", "doctorName", "clinic", "date", "patientName", "diagnosis", "advice", "unreadable", "medicines"],
} as const;

const geminiProvider: PrescriptionVisionProvider = {
  id: "gemini",
  async transcribe(mimeType, imageBase64) {
    const { getGemini } = await import("./gemini");
    const ai = getGemini();
    if (!ai) throw new Error("Gemini is selected but GEMINI_API_KEY is not configured on the server.");
    const result = await GeminiPrescriptionService.transcribe(ai, mimeType, imageBase64);
    return { data: result.data, model: result.model || process.env.GEMINI_MODEL || "Gemini" };
  },
};

const openAiProvider: PrescriptionVisionProvider = {
  id: "openai",
  async transcribe(mimeType, imageBase64) {
    const key = process.env.OPENAI_API_KEY;
    if (!key) throw new Error("OpenAI is selected but OPENAI_API_KEY is not configured on the server.");
    const model = process.env.OPENAI_PRESCRIPTION_MODEL || "gpt-6.2-sol";
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        input: [{ role: "user", content: [
          { type: "input_text", text: OPENAI_PROMPT },
          { type: "input_image", image_url: `data:${mimeType};base64,${imageBase64}`, detail: "original" },
        ] }],
        text: { format: { type: "json_schema", name: "prescription_transcription", strict: true, schema: RESPONSE_SCHEMA } },
      }),
      signal: AbortSignal.timeout(30_000),
    });
    const payload = await response.json() as { output_text?: string; error?: { message?: string }; output?: { content?: { text?: string }[] }[] };
    if (!response.ok) throw new Error(payload.error?.message || `OpenAI request failed (${response.status}).`);
    const text = payload.output_text || payload.output?.flatMap((item) => item.content ?? []).map((part) => part.text ?? "").join("") || "";
    const data = validatePrescriptionResponse(safeParseModelJson(text));
    return { data, model };
  },
};

export function getPrescriptionVisionProvider(selection?: PrescriptionAiProvider): PrescriptionVisionProvider {
  const provider = (selection || process.env.PRESCRIPTION_AI_PROVIDER || "gemini").toLowerCase();
  if (provider === "gemini") return geminiProvider;
  if (provider === "openai") return openAiProvider;
  throw new Error("PRESCRIPTION_AI_PROVIDER must be 'gemini' or 'openai'.");
}
