/**
 * Drug–drug interaction checks against DDInter (pure: the data is passed in, see lib/ddi.ts).
 *
 * DDInter uses international names ("acetaminophen") and lists some drugs per route
 * ("Diclofenac" vs "Diclofenac (topical)"). Indian packs say "paracetamol" and "diclofenac gel",
 * so names are mapped first, and creams only match topical entries: a gel shouldn't raise
 * warnings meant for tablets.
 */

export interface DdiData {
  /** [name, DDInter id] */
  drugs: [string, number][];
  /** [drug index, drug index, level]: 3 = major, 2 = moderate, 1 = listed but severity not graded */
  pairs: [number, number, number][];
}

export interface DdiDrug {
  name: string;
  id: number;
}

export type Level = "major" | "moderate" | "ungraded";

export interface Interaction {
  level: Level;
  /** Where it comes from when not DDInter. */
  source?: { label: string; url: string };
  a: { medId: string; medName: string; drug: DdiDrug };
  b: { medId: string; medName: string; drug: DdiDrug };
}

export interface MedInput {
  id: string;
  name: string;
  form?: string;
  ingredients: string[];
}

/** Indian / British names → DDInter's. */
const ALIAS: Record<string, string> = {
  paracetamol: "acetaminophen",
  "paracetamol/acetaminophen": "acetaminophen",
  aspirin: "acetylsalicylic acid",
  amoxycillin: "amoxicillin",
  glibenclamide: "glyburide",
  thyroxine: "levothyroxine",
  "levothyroxine sodium": "levothyroxine",
  beclometasone: "beclomethasone dipropionate",
  beclomethasone: "beclomethasone dipropionate",
  cefalexin: "cephalexin",
  "vitamin d3": "cholecalciferol",
  "vitamin d": "cholecalciferol",
  "vitamin b6": "pyridoxine",
  "vitamin b12": "cyanocobalamin",
  methylcobalamin: "mecobalamin",
  "vitamin c": "ascorbic acid",
  "vitamin a": "vitamin a",
  "vitamin e": "vitamin e",
  "sodium valproate": "valproic acid",
  "valproate sodium": "valproic acid",
  divalproex: "valproic acid",
  "divalproex sodium": "valproic acid",
  clomiphene: "clomifene",
  niacinamide: "nicotinamide",
  // DDInter files most iron interactions under "Iron".
  "ferrous sulfate": "iron",
  "ferrous sulfate anhydrous": "iron",
  "ferrous ascorbate": "iron",
  "ferrous bisglycinate": "iron",
  "ferric pyrophosphate": "iron",
  "ferric ammonium citrate": "iron",
  "carbonyl iron": "iron",
  dicycloverine: "dicyclomine",
  alcohol: "ethanol",
  "cefpodoxime proxetil": "cefpodoxime",
  "olmesartan medoxomil": "olmesartan",
  "escitalopram oxalate": "escitalopram",
  "salbutamol sulfate": "salbutamol",
  albuterol: "salbutamol",
  "chlorpheniramine maleate": "chlorpheniramine",
  "dextromethorphan hydrobromide": "dextromethorphan",
};

const SPELL: [RegExp, string][] = [
  [/sulphate/g, "sulfate"],
  [/aluminium/g, "aluminum"],
  [/amoxycillin/g, "amoxicillin"],
];

/** Salt and other words that don't change which drug it is. */
const SALT =
  /\b(hydrochloride|hcl|hydrobromide|hbr|maleate|phosphate|sulfate|besylate|besilate|mesylate|succinate|tartrate|oxalate|diethylamine|medoxomil|proxetil|fumarate|gluconate|decanoate|dihydrate|trihydrate|monohydrate|hyclate|potassium|sodium|calcium|magnesium|ip|bp|usp|natural|micronized|micronised)\b/g;

export function base(name: string) {
  let s = name.toLowerCase().replace(/\(.*?\)/g, " ");
  for (const [re, to] of SPELL) s = s.replace(re, to);
  return s.replace(/\s+/g, " ").trim();
}

type Route = "systemic" | "topical" | "ophthalmic" | "nasal" | "otic";

/** Where the medicine goes, from its form and name ("eye drops", "nasal spray", gel). */
export function routeOf(form?: string, name = ""): Route {
  const n = name.toLowerCase();
  if (/\beye\b|ophthalmic/.test(n)) return "ophthalmic";
  if (/\bear\b|otic/.test(n)) return "otic";
  if (/nasal|nose/.test(n)) return "nasal";
  if (form === "cream" || /\b(gel|cream|ointment|lotion|spray|patch|shampoo|soap|dusting powder)\b/.test(n))
    return "topical";
  return "systemic";
}

export class DdiIndex {
  private byName = new Map<string, number>();
  private pairLevel = new Map<number, number>();
  constructor(private data: DdiData) {
    data.drugs.forEach(([name], i) => this.byName.set(name.toLowerCase(), i));
    for (const [a, b, lv] of data.pairs) this.pairLevel.set(this.key(a, b), lv);
  }
  private key(a: number, b: number) {
    return a < b ? a * 4096 + b : b * 4096 + a;
  }
  drug(i: number): DdiDrug {
    const [name, id] = this.data.drugs[i];
    return { name, id };
  }
  level(a: number, b: number) {
    return this.pairLevel.get(this.key(a, b));
  }

  /** DDInter index for an ingredient, or undefined when DDInter doesn't cover it (or not by this route). */
  resolve(ingredient: string, route: Route = "systemic"): number | undefined {
    const raw = base(ingredient);
    const stripped = raw.replace(SALT, "").replace(/\s+/g, " ").trim();
    const candidates = [...new Set([ALIAS[raw], raw, ALIAS[stripped], stripped].filter(Boolean) as string[])];
    for (const c of candidates) {
      if (route !== "systemic") {
        const routed = this.byName.get(`${c} (${route})`);
        if (routed !== undefined) return routed;
        // Skin, eye and nose products only count when DDInter lists that route: most systemic
        // interactions don't apply to a cream.
        continue;
      }
      const exact = this.byName.get(c);
      if (exact !== undefined) return exact;
    }
    if (route !== "systemic") return undefined;
    // "beclomethasone" → "beclomethasone dipropionate": DDInter sometimes keeps the salt in the name.
    for (const c of candidates) {
      if (c.length < 6) continue;
      for (const [name, i] of this.byName) if (name.startsWith(c + " ") && !name.includes("(")) return i;
    }
    return undefined;
  }
}

export interface DdiResult {
  /** Graded major or moderate: shown as warnings. */
  interactions: Interaction[];
  /** Listed by DDInter without a severity grade: shown quietly, many are minor. */
  ungraded: Interaction[];
  /** Medicines whose ingredients interact with alcohol, worst first. */
  alcohol: { medId: string; medName: string; drug: DdiDrug; level: "major" | "moderate" }[];
  /** Ingredients DDInter doesn't cover, so they weren't checked. */
  unchecked: { medName: string; ingredient: string }[];
}

const LEVEL = { 3: "major", 2: "moderate", 1: "ungraded" } as const;
const RANK: Record<Level, number> = { major: 0, moderate: 1, ungraded: 2 };

const FDA_TRAMADOL = {
  label: "FDA: tramadol (Ultram) label, serotonin syndrome warning",
  url: "https://www.accessdata.fda.gov/drugsatfda_docs/label/2023/020281s040lbl.pdf",
};
/**
 * Well-known dangerous pairs missing from DDInter's download, from official labels.
 * Checked by name so they work even if DDInter adds them later (no duplicates: DDInter wins).
 */
const BACKSTOP: { a: string; b: string[]; level: Level; source: { label: string; url: string } }[] = [
  {
    a: "tramadol",
    b: [
      "sertraline",
      "fluoxetine",
      "escitalopram",
      "citalopram",
      "paroxetine",
      "fluvoxamine",
      "venlafaxine",
      "desvenlafaxine",
      "duloxetine",
      "amitriptyline",
      "nortriptyline",
      "imipramine",
      "clomipramine",
    ],
    level: "major",
    source: FDA_TRAMADOL,
  },
];

export function checkInteractions(index: DdiIndex, meds: MedInput[]): DdiResult {
  const unchecked: DdiResult["unchecked"] = [];
  const resolved = meds.map((m) => {
    const route = routeOf(m.form, m.name);
    const drugs: number[] = [];
    for (const ing of m.ingredients) {
      const i = index.resolve(ing, route);
      if (i === undefined) unchecked.push({ medName: m.name, ingredient: ing });
      else if (!drugs.includes(i)) drugs.push(i);
    }
    return { m, drugs };
  });

  const interactions: Interaction[] = [];
  const seen = new Set<string>();
  for (let x = 0; x < resolved.length; x++)
    for (let y = x + 1; y < resolved.length; y++)
      for (const a of resolved[x].drugs)
        for (const b of resolved[y].drugs) {
          if (a === b) continue; // the same drug twice is a double dose, handled elsewhere
          const lv = index.level(a, b);
          if (lv !== 3 && lv !== 2 && lv !== 1) continue;
          const k = `${resolved[x].m.id}|${resolved[y].m.id}|${Math.min(a, b)}|${Math.max(a, b)}`;
          if (seen.has(k)) continue;
          seen.add(k);
          interactions.push({
            level: LEVEL[lv],
            a: { medId: resolved[x].m.id, medName: resolved[x].m.name, drug: index.drug(a) },
            b: { medId: resolved[y].m.id, medName: resolved[y].m.name, drug: index.drug(b) },
          });
        }
  for (const rule of BACKSTOP)
    for (let x = 0; x < resolved.length; x++)
      for (let y = 0; y < resolved.length; y++) {
        if (x === y) continue;
        const A = resolved[x].drugs.find((d) => index.drug(d).name.toLowerCase() === rule.a);
        const B = resolved[y].drugs.find((d) => rule.b.includes(index.drug(d).name.toLowerCase()));
        if (A === undefined || B === undefined) continue;
        const [p, q] = x < y ? [x, y] : [y, x];
        const k = `${resolved[p].m.id}|${resolved[q].m.id}|${Math.min(A, B)}|${Math.max(A, B)}`;
        if (seen.has(k)) continue;
        seen.add(k);
        interactions.push({
          level: rule.level,
          source: rule.source,
          a: { medId: resolved[x].m.id, medName: resolved[x].m.name, drug: index.drug(A) },
          b: { medId: resolved[y].m.id, medName: resolved[y].m.name, drug: index.drug(B) },
        });
      }
  interactions.sort((p, q) => RANK[p.level] - RANK[q.level]);
  const ungraded = interactions.filter((i) => i.level === "ungraded");

  const ethanol = index.resolve("ethanol");
  const alcohol: DdiResult["alcohol"] = [];
  if (ethanol !== undefined)
    for (const { m, drugs } of resolved)
      for (const d of drugs) {
        const lv = index.level(d, ethanol);
        if (lv === 3 || lv === 2)
          alcohol.push({ medId: m.id, medName: m.name, drug: index.drug(d), level: lv === 3 ? "major" : "moderate" });
      }
  alcohol.sort((p, q) => (p.level === q.level ? 0 : p.level === "major" ? -1 : 1));

  return { interactions: interactions.filter((i) => i.level !== "ungraded"), ungraded, alcohol, unchecked };
}
