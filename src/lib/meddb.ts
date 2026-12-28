import "server-only";
import { COMBOS, NOT_MEDICINES, SYNONYMS } from "./globalnames";
import { readFileSync } from "fs";
import path from "path";
import { parseMg } from "./drugs";
import type { Ingredient } from "./types";

/**
 * Matches a medicine name from a prescription against ~254,000 Indian medicines
 * (data/medicines.tsv, from github.com/junioralive/Indian-Medicine-Dataset, MIT licence).
 * Tolerates spelling mistakes and missing words, and says how sure it is.
 */

export interface MedEntry {
  name: string;
  form: string;
  /** e.g. [{ name: "amoxycillin", strength: "500mg" }] */
  composition: { name: string; strength: string }[];
  pack: string;
  maker: string;
  discontinued: boolean;
}

interface Indexed extends MedEntry {
  tokens: string[];
  numbers: string[];
}

export type MatchStatus = "exact" | "likely" | "unsure" | "notfound";

export interface MedMatch {
  status: MatchStatus;
  best?: MedEntry;
  /** Other close medicines, best first (for "did you mean…"). */
  alternatives: MedEntry[];
  /** Why the matcher chose this, in plain words. */
  why: string;
  /** Strengths this brand is sold in, from the database (e.g. ["500mg", "650mg"]). */
  soldStrengths: string[];
}

const NOISE = new Set([
  "tablet",
  "tablets",
  "tab",
  "tabs",
  "capsule",
  "capsules",
  "cap",
  "caps",
  "syrup",
  "syp",
  "suspension",
  "susp",
  "injection",
  "inj",
  "drops",
  "drop",
  "cream",
  "gel",
  "ointment",
  "oint",
  "lotion",
  "gargle",
  "solution",
  "sol",
  "dt",
  "sr",
  "er",
  "xr",
  "cr",
  "mr",
  "md",
  "chewable",
  "dispersible",
  "oral",
  "kid",
  "kids",
  "mint",
  "strawberry",
  "orange",
  "flavour",
  "flavor",
  "softgel",
  "sachet",
  "powder",
  "granules",
  "spray",
  "respules",
  "rotacap",
  "inhaler",
  "puff",
  "puffs",
  "neb",
  "and",
  "with",
  "the",
  "ts",
  "t",
]);

export function normalizeName(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/([a-z])(\d)/g, "$1 $2") // "pan40" → "pan 40"
    .replace(/(\d+(?:\.\d+)?)\s*(mg|mcg|µg|gm|g|ml|iu|%|w\/w|w\/v)\b/g, "$1")
    .replace(/[^a-z0-9.%]+/g, " ")
    .split(" ")
    .map((t) => t.replace(/^\.+|\.+$/g, ""))
    .filter((t) => t && !NOISE.has(t));
}

declare global {
  var __meddb: { entries: Indexed[]; byFirst: Map<string, Indexed[]>; firstTokens: string[] } | undefined;
}

function load() {
  if (globalThis.__meddb) return globalThis.__meddb;
  const seen = new Set<string>();
  const entries: Indexed[] = [];
  // Main dataset, plus MedCycle's curated list of supplements/OTC products the dataset leaves out.
  const lines = ["medicines.tsv", "medicines-extra.tsv"].flatMap((f) =>
    readFileSync(path.join(process.cwd(), "data", f), "utf8").split("\n"),
  );
  for (const line of lines) {
    if (!line || line.startsWith("#")) continue;
    const [name, form, comp, pack, maker, disc] = line.split("\t");
    if (seen.has(name)) continue; // same medicine, different pack size
    seen.add(name);
    const tokens = normalizeName(name);
    if (!tokens.length) continue;
    entries.push({
      name,
      form,
      composition: (comp || "")
        .split(";")
        .filter(Boolean)
        .map((c) => {
          const [n, s] = c.split(":");
          return { name: n.trim(), strength: (s ?? "").trim() };
        }),
      pack,
      maker,
      discontinued: disc === "1",
      tokens,
      numbers: tokens.filter((t) => /^\d/.test(t)),
    });
  }
  const byFirst = new Map<string, Indexed[]>();
  for (const e of entries) {
    const list = byFirst.get(e.tokens[0]);
    if (list) list.push(e);
    else byFirst.set(e.tokens[0], [e]);
  }
  globalThis.__meddb = { entries, byFirst, firstTokens: [...byFirst.keys()] };
  return globalThis.__meddb;
}

function lev(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      rowMin = Math.min(rowMin, cur[j]);
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** Abbreviation-aware closeness of a written word to a brand word: "augmtn" ≈ "augmentin". */
function wordDistance(q: string, t: string): number {
  if (q === t) return 0;
  const max = q.length <= 4 ? 1 : q.length <= 7 ? 2 : 3;
  let d = lev(q, t, max);
  // Doctors drop vowels: compare consonant skeletons too.
  const skel = (s: string) => s[0] + s.slice(1).replace(/[aeiou]/g, "");
  if (q.length >= 4 && Math.abs(q.length - t.length) <= 2 && skel(q) === skel(t)) d = Math.min(d, 1);
  // A written prefix of the brand ("augment" → "augmentin")
  if (q.length >= 5 && t.startsWith(q)) d = Math.min(d, 1);
  // Doctors drop letters: "augmtn" is "augmentin" with letters missing, in order.
  if (q.length >= 5 && q[0] === t[0] && t.length - q.length <= 4 && isSubsequence(q, t)) d = Math.min(d, 1);
  return d;
}

/** Doctors write Tab/Cap loosely, so only a different kind (pill vs liquid vs injection vs cream) counts as a mismatch. */
const KIND: Record<string, string> = {
  tablet: "pill",
  capsule: "pill",
  syrup: "liquid",
  suspension: "liquid",
  drops: "liquid",
  solution: "liquid",
  injection: "injection",
  infusion: "injection",
  cream: "topical",
  ointment: "topical",
  gel: "topical",
  lotion: "topical",
  inhaler: "inhaled",
  respules: "inhaled",
  rotacap: "inhaled",
};
function sameKind(a?: string, b?: string) {
  if (!a || !b) return true;
  return (KIND[a] ?? a) === (KIND[b] ?? b);
}

function isSubsequence(q: string, t: string) {
  let i = 0;
  for (const ch of t) if (ch === q[i]) i++;
  return i === q.length;
}

export function strengthsOf(e: MedEntry) {
  return e.composition.map((c) => c.strength).filter(Boolean);
}

let uses: Map<string, string> | undefined;

/** What a medicine is used for, looked up by its ingredient combination (data/uses.tsv). */
export function usedFor(ingredientNames: string[]): string | undefined {
  if (!uses) {
    uses = new Map();
    for (const line of readFileSync(path.join(process.cwd(), "data", "uses.tsv"), "utf8").split("\n")) {
      if (!line || line.startsWith("#")) continue;
      const [k, v] = line.split("\t");
      uses.set(k, v);
    }
  }
  const key = [...new Set(ingredientNames.map((n) => n.trim().toLowerCase()))].sort().join("+");
  return uses.get(key)?.replace(/^This medicine is (a medicine )?/, "");
}

export function ingredientsOf(e: MedEntry): Ingredient[] {
  return e.composition.map((c) => ({ name: c.name, mg: parseMg(c.strength) }));
}

const STATUS_RANK: Record<MatchStatus, number> = { exact: 3, likely: 2, unsure: 1, notfound: 0 };

/**
 * Handwriting look-alikes inside words: "C2S" is usually "CZS", "0" in a word is "o", and so on.
 * The matcher tries the name as read and with these swapped, and keeps the better result.
 */
function lookAlike(name: string) {
  const swap: Record<string, string> = { "2": "z", "0": "o", "1": "l", "5": "s", "8": "b" };
  return name.replace(/(?<=[a-z])[20158](?=[a-z])/gi, (d) => swap[d]);
}

export function matchMedicine(name: string, strength?: string, form?: string): MedMatch {
  const variant = lookAlike(name);
  const first = matchOne(name, strength, form);
  if (variant === name || first.status === "exact") return first;
  const second = matchOne(variant, strength, form);
  // A digit between letters in a brand name is almost always a misread letter, so the swapped reading wins ties.
  if (STATUS_RANK[second.status] >= STATUS_RANK[first.status]) {
    return {
      ...second,
      why: `${second.why} (read "${name}" as "${variant}": handwritten letters and numbers look alike)`,
    };
  }
  return first;
}

/** Returns full database rows whose name contains every normalized query word exactly; no spell correction or prefix matching. */
export function exactNameCandidates(name: string): MedEntry[] {
  const db = load();
  const query = normalizeName(name);
  if (!query.length) return [];
  return (db.byFirst.get(query[0]) ?? [])
    .filter((entry) => query.every((token) => entry.tokens.includes(token)))
    .map(({ name: entryName, form, composition, pack, maker, discontinued }) => ({ name: entryName, form, composition, pack, maker, discontinued }));
}

function matchOne(name: string, strength?: string, form?: string): MedMatch {
  const db = load();
  const q = normalizeName(name);
  // Bullets and Latin marks before the name ("O Toneferon", "S 1 dd") are not part of it.
  while (q.length > 1 && (q[0].length === 1 || /^\d+$/.test(q[0]))) q.shift();
  if (!/[a-z]{2}/.test(q[0])) {
    return { status: "notfound", alternatives: [], why: "No medicine name was read.", soldStrengths: [] };
  }
  // "5ml" written on a syrup line is the dose to take, not the product's strength.
  const isVolume = (x: string) => /^\s*\d+(?:\.\d+)?\s*ml\s*$/i.test(x);
  const strengthNum = isVolume(strength ?? "") ? undefined : /(\d+(?:\.\d+)?)/.exec(strength ?? "")?.[1];
  const volumes = new Set(
    [...name.toLowerCase().matchAll(/(\d+(?:\.\d+)?)\s*(?:ml|puffs?|drops?|units?|tsp)\b/g)].map((x) => x[1]),
  );
  if (!q.length) return { status: "notfound", alternatives: [], why: "No medicine name was read.", soldStrengths: [] };

  // 1. Candidate brands: same first word, or a close spelling of it.
  const firstDist = new Map<string, number>();
  if (db.byFirst.has(q[0])) firstDist.set(q[0], 0);
  else {
    for (const t of db.firstTokens) {
      if (Math.abs(t.length - q[0].length) > 3) continue;
      const d = wordDistance(q[0], t);
      if (d <= (q[0].length <= 4 ? 1 : q[0].length <= 7 ? 2 : 3)) firstDist.set(t, d);
    }
  }
  if (!firstDist.size) {
    return {
      status: "notfound",
      alternatives: [],
      why: `No medicine in the database starts with or looks like "${q[0]}".`,
      soldStrengths: [],
    };
  }

  // 2. Score every candidate on the rest of the name, the strength and the form.
  const scored: { e: Indexed; score: number; firstD: number; allWords: boolean; numberOk: boolean }[] = [];
  for (const [t, firstD] of firstDist) {
    for (const e of db.byFirst.get(t)!) {
      let score = -firstD * 3;
      // Letters dropped but none changed ("augmtn" inside "augmentin") beats a changed letter ("augmin").
      if (firstD > 0 && isSubsequence(q[0], t)) score += 0.6;
      let allWords = true;
      for (const w of q.slice(1)) {
        if (/^\d/.test(w)) continue;
        if (e.tokens.includes(w) || e.tokens.some((et) => et.length > 2 && et.startsWith(w))) score += 2;
        else {
          allWords = false;
          score -= 1.5;
        }
      }
      const wanted = [...q.filter((w) => /^\d/.test(w) && !volumes.has(w)), ...(strengthNum ? [strengthNum] : [])];
      const entryNums = new Set([...e.numbers, ...strengthsOf(e).map((s) => /(\d+(?:\.\d+)?)/.exec(s)?.[1] ?? "")]);
      let numberOk = true;
      for (const n of wanted) {
        if (entryNums.has(n)) score += 3;
        else {
          numberOk = false;
          score -= e.numbers.length ? 2 : 0.5;
        }
      }
      if (form && e.form === form) score += 1;
      if (!sameKind(form, e.form)) score -= 3; // a syrup is not the inhaler that was written
      score -= Math.max(0, e.tokens.length - q.length) * 0.3; // prefer the plain version over "… Kid Syrup"
      if (e.discontinued) score -= 2;
      scored.push({ e, score, firstD, allWords, numberOk });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  const top = scored[0];
  const distinct: Indexed[] = [];
  for (const s of scored) {
    if (distinct.length >= 5) break;
    if (!distinct.some((d) => d.name === s.e.name)) distinct.push(s.e);
  }
  const strip = (e: Indexed): MedEntry => ({
    name: e.name,
    form: e.form,
    composition: e.composition,
    pack: e.pack,
    maker: e.maker,
    discontinued: e.discontinued,
  });
  const family = db.byFirst
    .get(top.e.tokens[0])!
    .filter((e) => !e.discontinued && (!top.e.form || e.form === top.e.form));
  const soldStrengths = [...new Set(family.map((e) => strengthsOf(e)[0]).filter(Boolean))].slice(0, 12);

  // How far ahead the best match is of the best *different* medicine (different ingredients).
  const ingredientsKey = (e: MedEntry) => e.composition.map((c) => c.name).join("+");
  const rival = scored.find((s) => ingredientsKey(s.e) !== ingredientsKey(top.e));
  const gap = rival ? top.score - rival.score : Infinity;
  let status: MatchStatus;
  let why: string;
  const formOk = sameKind(form, top.e.form);
  if (top.firstD === 0 && top.allWords && top.numberOk && formOk) {
    status = "exact";
    why = `Found "${top.e.name}" in the medicine database.`;
  } else if (top.firstD === 0 && !formOk && form) {
    // Same name but a different form (eye ointment for eye drops): a different product, so never swap it in.
    status = "unsure";
    why = `"${top.e.name}" is a ${top.e.form}, but a ${form} was written. Pick the right one or check the pack.`;
  } else if (top.firstD <= 1 && gap >= 1.5 && (top.firstD === 0 || (q[0].length >= 5 && top.allWords && formOk))) {
    // A spelling correction must fit every written word and the form, or it stays "unsure".
    // Short words ("Aliz") are one letter away from too many brands to be confident.
    status = "likely";
    why =
      top.firstD > 0
        ? `"${name}" is closest to "${top.e.name}" (a likely spelling or handwriting difference).`
        : `Closest match is "${top.e.name}"${!top.numberOk ? ", but the strength written doesn't match" : !formOk ? `, but it is a ${top.e.form}, not a ${form}` : ""}.`;
  } else {
    status = "unsure";
    why = `"${name}" could be several medicines. Pick the right one.`;
  }
  return { status, best: strip(top.e), alternatives: distinct.slice(1).map(strip), why, soldStrengths };
}

interface Generic {
  /** Ingredients in the Indian database's spelling. */
  ingredients: string[];
  /** Why this name means these ingredients, if it isn't the Indian name itself. */
  via?: string;
}
let generics: Map<string, Generic> | undefined;

function genericIndex() {
  if (generics) return generics;
  const g = new Map<string, Generic>();
  for (const e of load().entries) {
    if (e.composition.length !== 1 || e.discontinued) continue;
    const k = e.composition[0].name.toLowerCase();
    if (k.length >= 4 && !g.has(k)) g.set(k, { ingredients: [k] });
  }
  for (const [alt, ind] of Object.entries(SYNONYMS)) {
    if (!g.has(alt)) g.set(alt, { ingredients: [ind], via: `${alt} is another name for ${ind}` });
    if (!g.has(ind)) g.set(ind, { ingredients: [ind] });
  }
  for (const [alt, parts] of Object.entries(COMBOS))
    g.set(alt, { ingredients: parts, via: `${alt} = ${parts.join(" + ")}` });
  // International generic names from DDInter (drugs not sold in India, or under their US name).
  try {
    const ddi = JSON.parse(readFileSync(path.join(process.cwd(), "data", "ddinter.json"), "utf8")) as {
      drugs: [string, string][];
    };
    for (const [n] of ddi.drugs) {
      const k = n.toLowerCase().replace(/\s*\(.*\)$/, "");
      if (k.length >= 4 && !g.has(k) && !NOT_MEDICINES.has(k)) g.set(k, { ingredients: [k] });
    }
  } catch {
    /* DDInter is optional here */
  }
  generics = g;
  return g;
}

/**
 * A generic medicine name, Indian, US, UK or WHO ("Loratadine", "Acetaminophen", "Co-amoxiclav"),
 * spelling slips allowed ("Tetacycline"). The generic name is the medicine itself, so no brand needs picking.
 */
export function genericMedicine(
  text: string,
): { label: string; ingredients: string[]; via?: string; exact: boolean } | undefined {
  const g = genericIndex();
  const clean =
    " " +
    text
      .toLowerCase()
      .replace(/[^a-z0-9 -]/g, " ")
      .replace(/\s+/g, " ") +
    " ";
  // Longest name first, so "hyoscine butylbromide" beats "hyoscine".
  let best: string | undefined;
  for (const words of [4, 3, 2, 1]) {
    const toks = clean.trim().split(" ");
    for (let i = 0; i + words <= toks.length && !best; i++) {
      const phrase = toks.slice(i, i + words).join(" ");
      if (phrase.length >= 3 && g.has(phrase)) best = phrase;
      // A name split in two ("Hydroxy Chloroquine", "Levo Cetirizine") is one medicine, not the second half.
      const joined = words === 2 ? phrase.replace(" ", "") : "";
      if (!best && joined.length >= 8 && g.has(joined)) best = joined;
    }
    if (best) break;
  }
  if (best) {
    const hit = g.get(best)!;
    return { label: best, ingredients: hit.ingredients, via: hit.via, exact: true };
  }
  // A spelling slip, only for longer words (short ones are too close to each other).
  for (const w of clean.trim().split(" ")) {
    if (w.length < 7 || !/^[a-z]+$/.test(w)) continue;
    // Same first letter, and one slip per word (two only in long names): "Panadol" must never become "danazol".
    const max = w.length >= 10 ? 2 : 1;
    const near = [...g.keys()].filter(
      (k) => k[0] === w[0] && Math.abs(k.length - w.length) <= max && lev(w, k, max) <= max,
    );
    // Several close names are fine if they all mean the same medicine (amoxycillin / amoxicillin).
    if (near.length && new Set(near.map((k) => g.get(k)!.ingredients.join("+"))).size === 1) {
      const hit = g.get(near[0])!;
      return { label: near[0], ingredients: hit.ingredients, via: hit.via, exact: false };
    }
  }
  return undefined;
}
