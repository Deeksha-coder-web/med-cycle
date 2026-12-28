import "server-only";
import { readFileSync } from "fs";
import path from "path";

/**
 * US brand names from the FDA's National Drug Code directory (openFDA, public domain): about 27,000 brands.
 * "brands" are full names ("tylenol pm"); "first" is a bare brand word ("tylenol") kept only when every plain
 * variant of it has the same ingredients.
 */
interface UsData {
  brands: Record<string, string[]>;
  first: Record<string, string[]>;
}
let data: UsData | undefined;

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9' -]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** The US brand written at the start of `text`, if any, with its ingredients as the FDA lists them. */
export function usBrand(text: string): { brand: string; ingredients: string[] } | undefined {
  if (!data) {
    try {
      data = JSON.parse(readFileSync(path.join(process.cwd(), "data", "us-brands.json"), "utf8")) as UsData;
    } catch {
      return undefined;
    }
  }
  const words = norm(text)
    .replace(/^(tab|tabs|tablet|cap|caps|capsule|syp|syrup|inj|t|c)\.?\s+/, "")
    .split(" ");
  // Longest brand first, so "Tylenol PM" beats "Tylenol".
  for (let n = Math.min(5, words.length); n >= 1; n--) {
    const key = words.slice(0, n).join(" ");
    if (data.brands[key]) return { brand: key, ingredients: data.brands[key] };
  }
  const f = data.first[words[0]];
  return f ? { brand: words[0], ingredients: f } : undefined;
}
