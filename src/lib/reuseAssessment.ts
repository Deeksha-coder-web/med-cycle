export type ChemistryFinding = { ingredient: string; chemistry: string };

export type IngredientApplication = {
  title: string;
  ingredient: string;
  context: string;
  limitation: string;
};

export type ReuseAssessment = {
  compositionBasis: "printed-label" | "gemini-estimate";
  ingredients: ChemistryFinding[];
  applications: IngredientApplication[];
  packAssessment: string;
};

export function reuseRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

// Keep chemistry descriptions, and discard generated recipes or disposal directions.
const directions = /\b(?:then\s+(?:add|mix|apply|pour|spray|soak|crush)|(?:spray|pour|apply|rub|sprinkle|spread|scatter)\s+(?:it|the medicine|the syrup|the solution|the contents|onto|on)|(?:mix|dilute|dissolve)\s+(?:it|the medicine|the syrup|the tablets|the contents)|(?:take|swallow|ingest|inject|consume)\s+(?:it|the medicine|the syrup|the tablets|the contents)|(?:use|reuse)\s+(?:it|the medicine|the syrup|the tablets|the contents)\s+(?:as|for|to|on|in)|flush|\d+\s*(?:tsp|tbsp|teaspoons?|tablespoons?|cups?|parts)\b)/i;

function researchText(value: unknown, limit: number) {
  if (typeof value !== "string" || directions.test(value)) return "";
  return value.trim().slice(0, limit);
}

function ingredientKey(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

export function validateReuseAssessment(value: unknown, hasPrintedLabel: boolean): ReuseAssessment {
  const data = reuseRecord(value);
  if (!data || !Array.isArray(data.ingredients) || !Array.isArray(data.applications)) {
    throw new Error("Invalid chemistry report.");
  }
  const ingredients = data.ingredients.slice(0, 8).flatMap((item) => {
    const entry = reuseRecord(item);
    const ingredient = researchText(entry?.ingredient, 100);
    const chemistry = researchText(entry?.chemistry, 300);
    return ingredient && chemistry ? [{ ingredient, chemistry }] : [];
  });
  const applications = data.applications.slice(0, 6).flatMap((item) => {
    const entry = reuseRecord(item);
    const title = researchText(entry?.title, 120);
    const ingredient = researchText(entry?.ingredient, 100);
    const context = researchText(entry?.context, 350);
    const limitation = researchText(entry?.limitation, 300)
      || "Research on the isolated ingredient does not establish a household use for this finished medicine.";
    const key = ingredientKey(ingredient);
    const match = key && ingredients.find((finding) => ingredientKey(finding.ingredient) === key);
    return title && context && match ? [{ title, ingredient: match.ingredient, context, limitation }] : [];
  }).slice(0, 3);
  return {
    compositionBasis: hasPrintedLabel ? "printed-label" : "gemini-estimate",
    ingredients,
    applications,
    packAssessment: researchText(data.packAssessment, 350),
  };
}
