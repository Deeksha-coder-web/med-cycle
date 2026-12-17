"use client";

import { blobToDataUrl, compressImage } from "./files";
import type { PackData, PrescriptionData } from "./types";
import type { AnalysedItem } from "./rxanalyse";

async function extract<T>(mode: "prescription" | "pack", file: Blob): Promise<T> {
  return (await extractRaw(mode, file)).data as T;
}

async function extractRaw(mode: "prescription" | "pack", file: Blob) {
  // Printed pack text stays readable when smaller, which uploads and reads faster.
  const image = await blobToDataUrl(await compressImage(file, mode === "pack" ? 1280 : 1600));
  const res = await fetch("/api/extract", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mode, image }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? "Something went wrong.");
  return json as { data: unknown; analysis?: unknown };
}

export const readPrescription = (file: Blob) => extract<PrescriptionData>("prescription", file);
/** Prescription reading plus MedCycle's per-medicine checks (see src/lib/rxanalyse.ts). */
export const analysePrescription = async (file: Blob) => {
  const { data, analysis, model } = (await extractRaw("prescription", file)) as {
    data: unknown;
    analysis?: unknown;
    model?: string;
  };
  return { data: data as PrescriptionData, analysis: (analysis ?? []) as AnalysedItem[], model };
};
export const readPack = (file: Blob) => extract<PackData>("pack", file);
