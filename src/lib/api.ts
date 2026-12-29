"use client";

import { blobToDataUrl, compressImage } from "./files";
import type { PackData, PrescriptionData } from "./types";
import type { AnalysedItem } from "./rxanalyse";

export class ScanInputError extends Error {}

async function extract<T>(mode: "prescription" | "pack", file: Blob, consent = false): Promise<T> {
  return (await extractRaw(mode, file, consent)).data as T;
}

async function extractRaw(mode: "prescription" | "pack", file: Blob, consent = false) {
  if (file.size > 11_250_000) throw new ScanInputError("Choose a photo smaller than 11 MB.");
  // A smaller copy uploads and reads faster; the original photo is what gets saved.
  const image = await blobToDataUrl(await compressImage(file, mode === "pack" ? 1600 : 2000, 0.9).catch(() => file));
  const res = await fetch("/api/extract", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode, image, ...(mode === "prescription" && { consent, provider: "gemini" }) }),
  });
  const json = await res.json().catch(() => ({}));
  if ([400, 413, 415].includes(res.status)) throw new ScanInputError(json.error ?? "Choose a supported photo.");
  if (!res.ok) throw new Error(json.error ?? "Something went wrong.");
  if (!json.data) throw new Error("The scan service returned no result.");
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
export const readPack = async (file: Blob): Promise<PackData> => {
  const { data, model } = await extractRaw("pack", file) as { data: PackData; model?: string };
  return { ...data, model };
};
