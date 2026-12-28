"use client";

import { blobToDataUrl } from "./files";
import { ImagePreprocessingService } from "./prescriptionImage";
import type { PackData, PrescriptionData } from "./types";
import type { AnalysedItem } from "./rxanalyse";

async function extract<T>(mode: "prescription" | "pack", file: Blob, consent = false, ocrText = ""): Promise<T> {
  return (await extractRaw(mode, file, consent, ocrText)).data as T;
}

async function extractRaw(mode: "prescription" | "pack", file: Blob, consent = false, ocrText = "") {
  const prepared = mode === "prescription" ? file : await ImagePreprocessingService.forModel(file);
  const image = await blobToDataUrl(prepared);
  const res = await fetch("/api/extract", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode, image, ...(mode === "prescription" ? { consent } : { ocrText }) }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? "Something went wrong.");
  return json as { data: unknown; analysis?: unknown; model?: string; provider?: "gemini" | "openai" };
}

export const readPrescription = (file: Blob, consent = false) => {
  if (!consent) throw new Error("Consent is required before sending this prescription photo to Google Gemini.");
  return extract<PrescriptionData>("prescription", file, true);
};
/** Prescription reading plus MedCycle's per-medicine checks (see src/lib/rxanalyse.ts). */
export const analysePrescription = async (file: Blob, consent: boolean) => {
  const { data, analysis, model, provider } = (await extractRaw("prescription", file, consent)) as {
    data: unknown;
    analysis?: unknown;
    model?: string;
    provider?: "gemini" | "openai";
  };
  return { data: data as PrescriptionData, analysis: (analysis ?? []) as AnalysedItem[], model, provider };
};
export const readPack = async (file: Blob, ocrText = ""): Promise<PackData> => {
  const { data, model } = await extractRaw("pack", file, false, ocrText) as { data: PackData; model?: string };
  return { ...data, model };
};
