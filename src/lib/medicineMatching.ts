import { matchMedicine, normalizeName, type MedEntry } from "./meddb";
import type { PrescriptionFieldStatus } from "./types";

export type MedicineIdentityResult = {
  status: "unresolved" | "matched-awaiting-verification";
  code: "MEDICINE_IDENTITY_UNRESOLVED" | "MATCHED_AWAITING_VERIFICATION";
  transcribedName: string;
  candidate?: Pick<MedEntry, "name" | "form" | "composition">;
  reason: string;
  fieldStatus: PrescriptionFieldStatus;
};

export type PackDatabaseMatch = {
  status: "verified-database-match" | "possible-match" | "multiple-ambiguous-matches" | "medicine-not-found" | "insufficient-image-information";
  source: string;
  retrievedAt: string;
  reason: string;
  candidates?: { name: string; form: string; manufacturer: string; composition: { name: string; strength: string }[] }[];
};

const CATALOGUE_SOURCE = "Indian Medicine Dataset (MIT-licensed local catalogue; not an official ABDM/NRCeS source)";

/** Pack matching may return candidates, but only exact name + compatible strength/form/maker can be marked verified. */
export function matchPackMedicine(input: { name?: string; genericName?: string; strength?: string; form?: string; manufacturer?: string }): PackDatabaseMatch {
  const name = input.name?.trim() || input.genericName?.trim() || "";
  const retrievedAt = new Date().toISOString();
  if (name.length < 2) return { status: "insufficient-image-information", source: CATALOGUE_SOURCE, retrievedAt, reason: "No readable medicine name was found in the pack photo." };
  const result = matchMedicine(name, input.strength, input.form);
  const entries = [result.best, ...result.alternatives].filter((entry): entry is MedEntry => Boolean(entry));
  const candidates = entries.map((entry) => ({
    name: entry.name,
    form: entry.form,
    manufacturer: entry.maker,
    composition: entry.composition,
  }));
  const candidate = result.best;
  const sameName = Boolean(candidate && normalizeName(name).join(" ") === normalizeName(candidate.name).join(" "));
  const observedStrengthNumbers = (input.strength?.match(/\d+(?:\.\d+)?/g) ?? []).sort();
  const catalogueStrengthNumbers = (candidate?.composition.flatMap((item) => item.strength.match(/\d+(?:\.\d+)?/g) ?? []) ?? []).sort();
  const exactStrength = observedStrengthNumbers.length > 0 && catalogueStrengthNumbers.length > 0 && observedStrengthNumbers.join(",") === catalogueStrengthNumbers.join(",");
  const combinationTotal = observedStrengthNumbers.length === 1 && /mg\b/i.test(input.strength ?? "") &&
    Boolean(candidate?.composition.length && candidate.composition.every((item) => /mg\b/i.test(item.strength))) &&
    Number(observedStrengthNumbers[0]) === candidate?.composition.reduce((sum, item) => sum + Number(item.strength.match(/\d+(?:\.\d+)?/)?.[0] ?? 0), 0);
  const compatibleStrength = exactStrength || combinationTotal;
  const compatibleMaker = !input.manufacturer || Boolean(candidate?.maker && candidate.maker.toLowerCase().includes(input.manufacturer.toLowerCase()));
  const verified = result.status === "exact" && sameName && compatibleStrength && compatibleMaker;
  if (verified && candidate) {
    return { status: "verified-database-match", source: CATALOGUE_SOURCE, retrievedAt, reason: "Exact normalized brand, strength, form and available manufacturer fields match this local catalogue entry. This confirms a catalogue record, not the physical pack or regulatory status.", candidates: [candidates[0]] };
  }
  if (result.status === "notfound") return { status: "medicine-not-found", source: CATALOGUE_SOURCE, retrievedAt, reason: "No matching record was found in the local catalogue." };
  const ambiguous = result.status === "unsure" || (candidates.length > 1 && !sameName);
  return {
    status: ambiguous ? "multiple-ambiguous-matches" : "possible-match",
    source: CATALOGUE_SOURCE,
    retrievedAt,
    reason: `${result.why} A database candidate is not proof of the medicine in the photograph; confirm the printed composition and manufacturer.`,
    candidates: candidates.slice(0, 5),
  };
}

/** Exact normalized database text can be offered for professional verification. Fuzzy matches are not surfaced. */
export function matchTranscriptionToMedicine(
  transcription: string,
  strength?: string,
  form?: string,
): MedicineIdentityResult {
  const name = transcription.trim();
  if (!name) return unresolved(name, "No medicine name could be transcribed.");
  const result = matchMedicine(name, strength, form);
  const exactNormalized = result.status === "exact" &&
    normalizeName(name).join(" ") === normalizeName(result.best?.name ?? "").join(" ");
  if (!exactNormalized || !result.best)
    return unresolved(name, "No exact normalized match. Similar spellings are intentionally withheld; ask a pharmacist or prescriber.");
  return {
    status: "matched-awaiting-verification",
    code: "MATCHED_AWAITING_VERIFICATION",
    transcribedName: name,
    candidate: { name: result.best.name, form: result.best.form, composition: result.best.composition },
    reason: "Exact database text match only. This does not verify the handwriting or medicine identity.",
    fieldStatus: "matched-awaiting-verification",
  };
}

function unresolved(name: string, reason: string): MedicineIdentityResult {
  return {
    status: "unresolved",
    code: "MEDICINE_IDENTITY_UNRESOLVED",
    transcribedName: name,
    reason,
    fieldStatus: name ? "uncertain" : "unreadable",
  };
}

export const MedicineMatchingService = { match: matchTranscriptionToMedicine, matchPack: matchPackMedicine };
