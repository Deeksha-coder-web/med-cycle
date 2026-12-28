import "server-only";
import { matchTranscriptionToMedicine } from "./medicineMatching";
import type { MatchStatus } from "./meddb";
import { unitsFromDosage } from "./prescriptions";
import { readLine } from "./rxrules";
import type { Ingredient, PrescriptionItem } from "./types";

/** The extraction stage preserves transcribed fields. A database match never verifies identity. */
export type FieldStatus = "confirmed" | "corrected" | "database" | "ai" | "missing";

export interface Field<T> {
  value: T;
  status: FieldStatus;
  why?: string;
}

export interface Candidate {
  name: string;
  composition: string;
  form: string;
  ingredients: Ingredient[];
}

export interface AnalysedItem {
  raw: string;
  name: Field<string>;
  match: {
    status: MatchStatus;
    why: string;
    best?: Candidate;
    alternatives: Candidate[];
    /** Brand identified outside the Indian catalogue; kept explicitly unverified. */
    foreign?: { brand: string; country?: string; composition: string; source?: "fda" | "ai" };
  };
  form: Field<string | undefined>;
  strength: Field<string | undefined>;
  /** Always empty at extraction. Frequency notation is never converted to clock times. */
  times: Field<string[]>;
  frequency?: string;
  units: Field<number | undefined>;
  durationDays: Field<number | undefined>;
  meal: Field<string | undefined>;
  ingredients?: Ingredient[];
  checks: { level: "danger" | "caution" | "info"; text: string }[];
}

/** Matching proposes at most one exact text match. Fuzzy matches are deliberately withheld. */
export function analyseItem(ai: PrescriptionItem): AnalysedItem {
  const raw = (ai.raw || [ai.nameAsWritten, ai.strengthAsWritten, ai.dosageAsWritten, ai.frequencyAsWritten,
    ai.durationAsWritten, ai.foodInstructionsAsWritten, ai.otherInstructionsAsWritten].filter(Boolean).join(" ") || ai.name || "").trim();
  const explicitName = (ai.nameAsWritten || ai.name || "").trim();
  const name = explicitName;
  const matchResult = matchTranscriptionToMedicine(explicitName, ai.strengthAsWritten || ai.strength, ai.form);
  const exact = matchResult.status === "matched-awaiting-verification";
  const durationFromText = readLine(raw).durationDays;
  const duration = durationFromText?.value ?? (ai.durationAsWritten ? ai.durationDays : undefined);
  const dosage = ai.dosageAsWritten || ai.dosage;
  const frequency = ai.frequencyAsWritten || ai.frequency;
  const food = ai.foodInstructionsAsWritten;

  return {
    raw,
    name: { value: name, status: name ? "ai" : "missing", why: ai.uncertaintyReason },
    match: {
      status: exact ? "exact" : explicitName ? "unsure" : "notfound",
      why: matchResult.reason,
      best: exact && matchResult.candidate ? { ...matchResult.candidate, composition: matchResult.candidate.composition.map((c) => `${c.name}${c.strength ? ` ${c.strength}` : ""}`).join(" + "), ingredients: [] } : undefined,
      alternatives: [],
    },
    form: { value: ai.form, status: ai.form ? "ai" : "missing" },
    strength: {
      value: ai.strengthAsWritten || ai.strength,
      status: ai.strengthAsWritten || ai.strength ? "ai" : "missing",
      why: "Strength is kept separate from medicine identity and is not database-filled.",
    },
    times: {
      value: [],
      status: "missing",
      why: frequency ? "Frequency was transcribed separately; no clock times were specified or inferred." : "No dose times were specified.",
    },
    frequency,
    units: { value: unitsFromDosage(dosage), status: dosage ? "ai" : "missing" },
    durationDays: { value: duration, status: duration ? "ai" : "missing" },
    meal: { value: food, status: food ? "ai" : "missing" },
    // Ingredients stay empty until a professional confirms the exact medicine.
    ingredients: undefined,
    checks: [],
  };
}
