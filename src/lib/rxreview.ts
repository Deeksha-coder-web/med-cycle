import { durationDaysFromWritten } from "./prescriptionValidation";
import type { AnalysedItem, Candidate } from "./rxanalyse";
import type { Ingredient, PrescriptionItem } from "./types";

export type ReviewKey = "name" | "strength" | "dosage" | "frequency" | "durationAsWritten";

export interface ReviewRow extends PrescriptionItem {
  ingredients?: Ingredient[];
  analysis?: AnalysedItem;
  /** Usual clock times for the written frequency: offered to the patient, never applied on their own. */
  suggestedTimes?: string[];
  /** Why MedCycle filled in or changed a field. */
  hints?: Partial<Record<ReviewKey, string>>;
}

/**
 * Brings MedCycle's checks into the review form. What was written stays as written unless the rules can
 * prove the value ("5/7" = 5 days, "1-0-1" = 1 per dose) or the medicine name matches the database exactly.
 * A corrected spelling is only suggested: the patient has to accept it.
 */
export function applyAnalysis(item: PrescriptionItem, a?: AnalysedItem): ReviewRow {
  const row: ReviewRow = {
    ...item,
    name: item.nameAsWritten || item.name || "",
    strength: item.strengthAsWritten || item.strength,
    dosage: item.dosageAsWritten || item.dosage,
    frequency: item.frequencyAsWritten || item.frequency,
    analysis: a,
  };
  if (!a) return row;
  const hints: ReviewRow["hints"] = {};
  const status = { ...item.fieldStatus };
  const known = a.name.status === "confirmed";

  if (known) {
    // The name stays as written ("Pan-D"); the closest pack in the database is shown next to it.
    row.normalizedName = row.name;
    row.ingredients = a.ingredients;
    row.databaseMatch = { status: "reliable", candidate: a.name.value, reason: a.match.why };
    status.medicineName = "database-match";
  }

  // Only a strength that was written counts: the database's pack may not be the one prescribed.
  if (a.strength.status === "corrected" || a.strength.status === "confirmed") {
    if (a.strength.value !== row.strength) {
      row.strength = a.strength.value;
      hints.strength = a.strength.why;
      status.strength = a.strength.value ? "extracted" : "not-present";
    }
  }

  // The database only steps in when no believable strength was written ("1 mg" that was really "1mo").
  if (a.strength.status === "database") row.strength = undefined;

  // "4 ml" of a syrup is how much to take, not how strong it is.
  if (row.strength && /^[\d.½¼/ ]+\s*(ml|drops?|tsp|teaspoons?)\.?$/i.test(row.strength)) {
    if (!row.dosage) {
      row.dosage = row.strength;
      status.dosage = "extracted";
    }
    row.strength = undefined;
    hints.strength = undefined;
    status.strength = "not-present";
  }

  // The amounts of a pack only count if they agree with the strength that was written.
  const n = Number(/\d+(?:\.\d+)?/.exec(row.strength ?? "")?.[0]);
  if (known && n && a.match.best) {
    const mgs = a.match.best.composition.match(/\d+(?:\.\d+)?(?=\s*(?:mg|mcg|g|%|iu))/gi)?.map(Number) ?? [];
    const inName = a.match.best.name.match(/\d+(?:\.\d+)?/g)?.map(Number) ?? [];
    if (![...mgs, ...inName, mgs.reduce((x, y) => x + y, 0)].includes(n))
      row.ingredients = row.ingredients?.map(({ name }) => ({ name }));
  }

  // "1-0-1" is how often, not how much.
  if (/^\S+\s*-+\s*\S+\s*-+\s*\S+$/.test(row.dosage ?? "")) {
    row.dosage = undefined;
    status.dosage = "not-present";
  }
  if (!row.dosage && a.units.status === "confirmed" && (a.form.value === "tablet" || a.form.value === "capsule")) {
    row.dosage = `${a.units.value} ${a.form.value}`;
    hints.dosage = a.units.why;
    status.dosage = "extracted";
  }

  if (!row.frequency && a.frequency && (a.times.status === "confirmed" || a.times.status === "corrected")) {
    row.frequency = a.frequency;
    status.frequency = "extracted";
  }
  if (a.times.status === "confirmed" || a.times.status === "corrected") {
    hints.frequency = a.times.why;
    row.suggestedTimes = a.times.value;
  }

  // "Dolo" alone could be drops, 500 or 650: the ingredient is certain, the amount isn't.
  if (known && !row.strength && !/\d/.test(row.name)) {
    row.ingredients = row.ingredients?.map(({ name }) => ({ name }));
    hints.strength = "No strength was read. Check the strip or the prescription.";
  }

  const days = a.durationDays.value;
  const proven = a.durationDays.status === "confirmed" || a.durationDays.status === "corrected";
  if (days && (proven || item.durationAsWritten) && durationDaysFromWritten(item.durationAsWritten) !== days) {
    row.durationAsWritten = `${days} days`;
    hints.durationAsWritten = a.durationDays.why;
    status.duration = "extracted";
  }
  row.durationDays = durationDaysFromWritten(row.durationAsWritten);

  const filled: Record<string, unknown> = {
    name: known,
    strength: row.strength,
    dosage: row.dosage,
    frequency: row.frequency,
    duration: row.durationDays,
  };
  row.unreadableFields = item.unreadableFields?.filter(
    (field) => !(filled[field] && !isUnsure(item, field)) && !(field === "name" && known),
  );
  row.fieldStatus = status;
  row.hints = hints;
  return row;
}

/** A field the reader did write down but marked as unclear stays marked. */
function isUnsure(item: PrescriptionItem, field: string) {
  const written: Record<string, string | undefined> = {
    name: item.nameAsWritten,
    strength: item.strengthAsWritten,
    dosage: item.dosageAsWritten,
    frequency: item.frequencyAsWritten,
    duration: item.durationAsWritten,
  };
  return Boolean(written[field]);
}

export interface Suggestion {
  name: string;
  composition: string;
  ingredients?: Ingredient[];
  form?: string;
}

/** What the medicine probably is, best first, for the patient to pick from. Empty once the name is settled. */
export function suggestionsFor(row: ReviewRow): Suggestion[] {
  const a = row.analysis;
  if (!a || row.fieldStatus?.medicineName === "database-match") return [];
  const fromCandidate = (c: Candidate): Suggestion => ({
    name: c.name,
    composition: c.composition,
    ingredients: c.ingredients,
    form: c.form,
  });
  const out: Suggestion[] = [];
  // A generic's corrected spelling, or a brand sold abroad, isn't in the Indian brand list.
  if ((a.name.status === "corrected" || a.match.foreign) && a.ingredients?.length)
    out.push({
      name: a.name.value,
      composition:
        a.match.foreign?.composition ?? a.ingredients.map((i) => `${i.name}${i.mg ? ` ${i.mg} mg` : ""}`).join(" + "),
      ingredients: a.ingredients,
      form: a.form.value,
    });
  for (const c of [a.match.best, ...a.match.alternatives]) if (c) out.push(fromCandidate(c));
  return out.filter((s, i) => out.findIndex((o) => o.name.toLowerCase() === s.name.toLowerCase()) === i).slice(0, 5);
}
