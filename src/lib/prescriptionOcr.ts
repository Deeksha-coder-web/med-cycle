"use client";

import { ImagePreprocessingService } from "./prescriptionImage";

export interface LocalOcrResult {
  text: string;
  meanEngineScore: number;
  engine: "tesseract-local";
}

/** OCR runs in the browser; its text can be checked against the app catalogue without external vision. */
export async function runLocalOcr(image: Blob, onProgress?: (progress: number) => void, preprocess = true): Promise<LocalOcrResult> {
  const { createWorker } = await import("tesseract.js");
  const prepared = preprocess ? await ImagePreprocessingService.forOcr(image) : image;
  const worker = await createWorker("eng", 1, {
    logger: (message) => {
      if (message.status === "recognizing text" && Number.isFinite(message.progress)) onProgress?.(message.progress);
    },
  });
  try {
    const bitmap = await createImageBitmap(prepared);
    const regions: Blob[] = [prepared];
    for (const start of [0, 0.31, 0.62]) {
      const regionCanvas = document.createElement("canvas");
      regionCanvas.width = bitmap.width;
      regionCanvas.height = Math.max(1, Math.round(bitmap.height * 0.4));
      regionCanvas.getContext("2d")?.drawImage(bitmap, 0, Math.round(bitmap.height * start), bitmap.width, regionCanvas.height, 0, 0, regionCanvas.width, regionCanvas.height);
      const crop = await new Promise<Blob | null>((resolve) => regionCanvas.toBlob(resolve, "image/jpeg", 0.92));
      if (crop) regions.push(crop);
    }
    bitmap.close();
    const results = [];
    for (const region of regions) results.push(await worker.recognize(region));
    const mainText = results[0]?.data.text.trim() ?? "";
    const fallbackText = results.slice(1).sort((a, b) => b.data.confidence - a.data.confidence)[0]?.data.text.trim() ?? "";
    const scores = results.flatMap((result) => {
      const words = (result.data as unknown as { words?: { confidence: number }[] }).words ?? [];
      return words.map((word) => word.confidence).filter(Number.isFinite);
    });
    return {
      text: mainText || fallbackText,
      meanEngineScore: scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : 0,
      engine: "tesseract-local",
    };
  } finally {
    await worker.terminate();
  }
}

export interface OcrConflict {
  hasConflict: boolean;
  reason?: string;
}

/** Conservative overlap check for audit only; OCR never overwrites vision transcription. */
export function compareOcrAndGemini(ocrText: string, transcription: string): OcrConflict {
  const tokens = (text: string) => new Set(text.toLowerCase().match(/[a-z0-9]+/g) ?? []);
  const ocr = tokens(ocrText);
  const gemini = tokens(transcription);
  if (ocr.size < 4 || gemini.size < 4) return { hasConflict: false };
  const overlap = [...ocr].filter((token) => gemini.has(token)).length;
  const ratio = overlap / Math.max(ocr.size, gemini.size);
  return ratio < 0.4
    ? { hasConflict: true, reason: "Local OCR and vision produced substantially different text. Compare both with the original photo." }
    : { hasConflict: false };
}

export const OCRService = { transcribe: runLocalOcr, compare: compareOcrAndGemini };
