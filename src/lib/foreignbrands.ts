import "server-only";
import { Type, type GoogleGenAI, type Schema } from "@google/genai";
import { generate } from "./gemini";
import { genericMedicine } from "./meddb";
import type { AnalysedItem } from "./rxanalyse";

/**
 * Brands sold outside India (Tylenol, Panadol, Advil…) aren't in the Indian medicine database.
 * For names nothing else recognised, the AI is asked what the brand contains. Its answer is kept only
 * if every ingredient is a real generic medicine in MedCycle's lists, and the line stays marked for checking.
 */

const SCHEMA: Schema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      written: { type: Type.STRING },
      brand: { type: Type.STRING, description: "The brand's usual spelling; empty if not a known medicine brand" },
      ingredients: { type: Type.ARRAY, items: { type: Type.STRING }, description: "Generic (INN) names" },
      country: { type: Type.STRING, description: "Where it is mainly sold" },
    },
    required: ["written", "brand", "ingredients"],
  },
};

type Answer = { brand: string; ingredients: string[]; country?: string };
const cache: Map<string, Answer | null> = (globalThis.__foreignBrands ??= new Map());
declare global {
  var __foreignBrands: Map<string, Answer | null> | undefined;
}

const first = (s: string) => s.toLowerCase().match(/[a-z]+/)?.[0] ?? "";

/** `written` is each line's medicine name as the AI read it, before any database correction. */
export async function identifyForeignBrands(ai: GoogleGenAI, items: AnalysedItem[], written: string[]) {
  const todo = items
    .map((item, i) => ({ item, name: (written[i] || item.name.value).trim() }))
    .filter(
      ({ item, name }) =>
        name &&
        !item.match.foreign &&
        // Nothing recognised it…
        ((item.name.status === "ai" && !item.ingredients?.length) ||
          // …or the database "corrected" its spelling to a different brand (Panadol → Paindol).
          (item.match.status === "likely" && item.match.best && first(item.match.best.name) !== first(name))),
    );
  const ask = [...new Set(todo.map((t) => t.name))].filter((n) => !cache.has(n.toLowerCase()));
  if (ask.length) {
    try {
      const res = await generate(
        ai,
        {
          contents: `These names were read from a prescription and are not Indian medicine brands. For each, if it is a medicine brand sold anywhere in the world, give its usual spelling, its active ingredients as generic (INN) names, and where it is mainly sold. If you are not sure it is a real medicine brand, return an empty brand and no ingredients. Do not guess.\n${ask.map((n) => `- ${n}`).join("\n")}`,
          config: { responseMimeType: "application/json", responseSchema: SCHEMA, temperature: 0 },
        },
        8_000,
      );
      const answers = JSON.parse(res.text ?? "[]") as (Answer & { written: string })[];
      for (const n of ask) {
        const a = answers.find((x) => x.written?.trim().toLowerCase() === n.toLowerCase());
        cache.set(n.toLowerCase(), a?.brand && a.ingredients?.length ? a : null);
      }
    } catch {
      return; // the lines simply stay "check this"
    }
  }
  for (const { item, name } of todo) {
    const a = cache.get(name.toLowerCase());
    // The AI's brand must be the name as written, not a different brand it "corrected" to.
    if (!a || first(a.brand) !== first(name)) continue;
    // Every ingredient must be a generic medicine MedCycle knows, spelled exactly.
    const known = a.ingredients.map((x) => genericMedicine(x));
    if (known.some((k) => !k?.exact)) continue;
    const names = [...new Set(known.flatMap((k) => k!.ingredients))];
    const key = (xs: string[]) =>
      [...xs]
        .map((x) => x.toLowerCase())
        .sort()
        .join("+");
    if (item.ingredients?.length && key(item.ingredients.map((x) => x.name)) === key(names)) continue; // same medicine
    const composition = names.join(" + ");
    const corrected = item.match.status === "likely" ? item.match.best : undefined;
    item.ingredients = names.map((n) => ({ name: n }));
    item.name = {
      value: a.brand,
      status: "ai",
      why:
        `${a.brand} is a brand of ${composition}${a.country ? ` sold in ${a.country}` : ""} (AI's answer; check the pack).` +
        (corrected ? ` It could also be a misreading of ${corrected.name} (${corrected.composition}).` : ""),
    };
    item.match = {
      ...item.match,
      status: "unsure",
      why: item.name.why!,
      foreign: { brand: a.brand, country: a.country, composition, source: "ai" },
      // The Indian spelling-match stays on offer as "did you mean".
      best: corrected ?? item.match.best,
    };
    // Strength filled in from the Indian product no longer applies.
    if (corrected && item.strength.status === "database") item.strength = { value: undefined, status: "missing" };
  }
}
