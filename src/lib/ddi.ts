import "server-only";
import { readFileSync } from "fs";
import path from "path";
import { checkInteractions, DdiIndex, type DdiData, type MedInput } from "./ddimatch";
import { ingredientsOf, matchMedicine } from "./meddb";

const g = globalThis as unknown as { __ddi?: DdiIndex };

function index() {
  if (!g.__ddi) {
    const data = JSON.parse(readFileSync(path.join(process.cwd(), "data", "ddinter.json"), "utf8")) as DdiData;
    g.__ddi = new DdiIndex(data);
  }
  return g.__ddi;
}

/** Fills in ingredients from the medicine database when only a brand name is known. */
function withIngredients(m: MedInput): MedInput {
  if (m.ingredients.length) return m;
  const match = matchMedicine(m.name, undefined, m.form);
  if ((match.status === "exact" || match.status === "likely") && match.best?.composition.length)
    return { ...m, ingredients: ingredientsOf(match.best).map((i) => i.name) };
  return m;
}

export function interactionsFor(meds: MedInput[]) {
  const filled = meds.map(withIngredients);
  return {
    ...checkInteractions(index(), filled),
    noIngredients: filled.filter((m) => !m.ingredients.length).map((m) => m.name),
  };
}
