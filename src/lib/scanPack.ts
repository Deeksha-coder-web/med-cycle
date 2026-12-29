import { readPack, ScanInputError } from "./api";
import type { PackData } from "./types";
import { normaliseExpiry } from "./utils";

export async function scanPack(file: File, onFallback?: () => void): Promise<{ data: PackData; usedOcr: boolean }> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new ScanInputError("Choose a JPEG, PNG or WebP photo of the medicine pack.");
  }
  try {
    return { data: await readPack(file), usedOcr: false };
  } catch (error) {
    if (error instanceof ScanInputError) throw error;
  }

  onFallback?.();
  const { runLocalOcr } = await import("./prescriptionOcr");
  const { text } = await runLocalOcr(file, undefined, false);
  const printed = (label: RegExp) => text.split(/\r?\n/)
    .map((line) => line.trim().match(label)?.[1]?.trim())
    .find(Boolean);
  const expiryAsRead = printed(/^exp(?:iry)?(?:\s+date)?[.:\s]+(.+)$/i);
  const expiry = normaliseExpiry(expiryAsRead);
  return {
    usedOcr: true,
    data: {
      name: printed(/^(?:brand|medicine|product)(?:\s+name)?\s*:\s*(.+)$/i),
      batch: printed(/^batch(?:\s+no\.?)?[.:\s]+(.+)$/i),
      expiryAsRead, expiry, ocrText: text,
      expiryStatus: expiry ? "needs-confirmation" : expiryAsRead ? "invalid" : "unreadable",
    },
  };
}
