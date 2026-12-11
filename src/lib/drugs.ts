import type { Ingredient, Medicine } from "./types";

/**
 * A small reference list of common Indian brands and their active ingredients.
 * It's for student awareness (spotting hidden paracetamol, double NSAIDs, allergies) and is
 * NOT a substitute for the pack leaflet or a pharmacist. Extend it in this file.
 */

export type DrugClass =
  | "nsaid"
  | "penicillin"
  | "cephalosporin"
  | "sulfonamide"
  | "macrolide"
  | "fluoroquinolone"
  | "tetracycline"
  | "nitroimidazole"
  | "antihistamine"
  | "ppi"
  | "decongestant"
  | "stimulant";

interface IngredientInfo {
  /** Usual adult maximum per day (mg), from standard labelling. */
  maxDailyMg?: number;
  /** Softer limit to warn at first. */
  cautionMg?: number;
  classes?: DrugClass[];
  aliases?: string[];
  note?: string;
}

export const INGREDIENTS: Record<string, IngredientInfo> = {
  paracetamol: {
    maxDailyMg: 4000,
    cautionMg: 3000,
    aliases: ["acetaminophen", "pcm"],
    note: "Hidden in many cold, flu and pain combinations. Too much can seriously damage the liver.",
  },
  ibuprofen: {
    maxDailyMg: 1200,
    classes: ["nsaid"],
    note: "1200 mg/day is the usual self-care limit; higher only if a doctor says so. Take after food.",
  },
  aspirin: { maxDailyMg: 4000, classes: ["nsaid"], aliases: ["acetylsalicylic acid"] },
  diclofenac: { maxDailyMg: 150, classes: ["nsaid"] },
  aceclofenac: { maxDailyMg: 200, classes: ["nsaid"] },
  "mefenamic acid": { maxDailyMg: 1500, classes: ["nsaid"] },
  nimesulide: { maxDailyMg: 200, classes: ["nsaid"] },
  propyphenazone: {},
  caffeine: { maxDailyMg: 400, classes: ["stimulant"], note: "Counts together with coffee, tea and energy drinks." },
  phenylephrine: { maxDailyMg: 60, classes: ["decongestant"] },
  chlorpheniramine: {
    maxDailyMg: 24,
    classes: ["antihistamine"],
    aliases: ["chlorphenamine", "cpm"],
    note: "Causes drowsiness.",
  },
  cetirizine: { maxDailyMg: 10, classes: ["antihistamine"] },
  levocetirizine: { maxDailyMg: 5, classes: ["antihistamine"] },
  fexofenadine: { maxDailyMg: 180, classes: ["antihistamine"] },
  pheniramine: { classes: ["antihistamine"], note: "Causes drowsiness." },
  montelukast: {},
  pantoprazole: { classes: ["ppi"] },
  omeprazole: { classes: ["ppi"] },
  rabeprazole: { classes: ["ppi"] },
  domperidone: { maxDailyMg: 30 },
  ondansetron: {},
  dicyclomine: { aliases: ["dicycloverine"] },
  loperamide: {},
  amoxicillin: { classes: ["penicillin"], aliases: ["amoxycillin"] },
  "clavulanic acid": { aliases: ["clavulanate"] },
  azithromycin: { classes: ["macrolide"] },
  ciprofloxacin: { classes: ["fluoroquinolone"] },
  norfloxacin: { classes: ["fluoroquinolone"] },
  cefixime: { classes: ["cephalosporin"] },
  sulfamethoxazole: { classes: ["sulfonamide"] },
  trimethoprim: {},
  metronidazole: { classes: ["nitroimidazole"], note: "Avoid alcohol during the course and for 2 days after." },
  tinidazole: { classes: ["nitroimidazole"], note: "Avoid alcohol during the course and for 3 days after." },
  doxycycline: { classes: ["tetracycline"] },
  "ascorbic acid": { aliases: ["vitamin c"] },
  serratiopeptidase: {},
};

const I = (name: string, mg?: number): Ingredient => ({ name, mg });

/** Brand (lowercase, as usually written) → ingredients per tablet/capsule. */
export const BRANDS: Record<string, Ingredient[]> = {
  "dolo 650": [I("paracetamol", 650)],
  "dolo 500": [I("paracetamol", 500)],
  "crocin advance": [I("paracetamol", 500)],
  "crocin 650": [I("paracetamol", 650)],
  "crocin 500": [I("paracetamol", 500)],
  "calpol 650": [I("paracetamol", 650)],
  "calpol 500": [I("paracetamol", 500)],
  "paracip 500": [I("paracetamol", 500)],
  combiflam: [I("ibuprofen", 400), I("paracetamol", 325)],
  saridon: [I("paracetamol", 250), I("propyphenazone", 150), I("caffeine", 50)],
  sinarest: [I("paracetamol", 500), I("phenylephrine", 10), I("chlorpheniramine", 2)],
  "vicks action 500": [I("paracetamol", 500), I("phenylephrine", 10), I("caffeine", 30)],
  cyclopam: [I("dicyclomine", 20), I("paracetamol", 325)],
  "zerodol sp": [I("aceclofenac", 100), I("paracetamol", 325), I("serratiopeptidase", 15)],
  "zerodol p": [I("aceclofenac", 100), I("paracetamol", 325)],
  "hifenac p": [I("aceclofenac", 100), I("paracetamol", 325)],
  disprin: [I("aspirin", 350)],
  "ecosprin 75": [I("aspirin", 75)],
  "brufen 400": [I("ibuprofen", 400)],
  "meftal spas": [I("mefenamic acid", 250), I("dicyclomine", 10)],
  "meftal 500": [I("mefenamic acid", 500)],
  "voveran 50": [I("diclofenac", 50)],
  nise: [I("nimesulide", 100)],
  nimulid: [I("nimesulide", 100)],
  "cetzine 10": [I("cetirizine", 10)],
  cetzine: [I("cetirizine", 10)],
  okacet: [I("cetirizine", 10)],
  "alerid 10": [I("cetirizine", 10)],
  "levocet 5": [I("levocetirizine", 5)],
  xyzal: [I("levocetirizine", 5)],
  "allegra 180": [I("fexofenadine", 180)],
  "allegra 120": [I("fexofenadine", 120)],
  "avil 25": [I("pheniramine", 25)],
  "montair lc": [I("montelukast", 10), I("levocetirizine", 5)],
  "montek lc": [I("montelukast", 10), I("levocetirizine", 5)],
  "pan d": [I("pantoprazole", 40), I("domperidone", 30)],
  "pan 40": [I("pantoprazole", 40)],
  "pantocid 40": [I("pantoprazole", 40)],
  "omez 20": [I("omeprazole", 20)],
  "razo 20": [I("rabeprazole", 20)],
  "domstal 10": [I("domperidone", 10)],
  "ondem 4": [I("ondansetron", 4)],
  "emeset 4": [I("ondansetron", 4)],
  eldoper: [I("loperamide", 2)],
  "azithral 500": [I("azithromycin", 500)],
  "azee 500": [I("azithromycin", 500)],
  "augmentin 625": [I("amoxicillin", 500), I("clavulanic acid", 125)],
  "mox 500": [I("amoxicillin", 500)],
  "novamox 500": [I("amoxicillin", 500)],
  "ciplox 500": [I("ciprofloxacin", 500)],
  "cifran 500": [I("ciprofloxacin", 500)],
  "norflox tz": [I("norfloxacin", 400), I("tinidazole", 600)],
  "taxim o 200": [I("cefixime", 200)],
  "zifi 200": [I("cefixime", 200)],
  "septran ds": [I("sulfamethoxazole", 800), I("trimethoprim", 160)],
  "bactrim ds": [I("sulfamethoxazole", 800), I("trimethoprim", 160)],
  "metrogyl 400": [I("metronidazole", 400)],
  "flagyl 400": [I("metronidazole", 400)],
  "doxy 1": [I("doxycycline", 100)],
  limcee: [I("ascorbic acid", 500)],
};

const CLASS_LABEL: Record<DrugClass, string> = {
  nsaid: "NSAID painkillers",
  penicillin: "penicillin antibiotics",
  cephalosporin: "cephalosporin antibiotics",
  sulfonamide: "sulfa drugs",
  macrolide: "macrolide antibiotics",
  fluoroquinolone: "fluoroquinolone antibiotics",
  tetracycline: "tetracycline antibiotics",
  nitroimidazole: "metronidazole-type antibiotics",
  antihistamine: "antihistamines (allergy / cold)",
  ppi: "acidity medicines (PPIs)",
  decongestant: "decongestants",
  stimulant: "stimulants",
};

/** Words a student might write in "Allergies" → the classes/ingredients they mean. */
const ALLERGY_WORDS: Record<string, { classes?: DrugClass[]; ingredients?: string[] }> = {
  penicillin: { classes: ["penicillin"] },
  amoxicillin: { classes: ["penicillin"] },
  amoxycillin: { classes: ["penicillin"] },
  augmentin: { classes: ["penicillin"] },
  sulfa: { classes: ["sulfonamide"] },
  sulpha: { classes: ["sulfonamide"] },
  sulfonamide: { classes: ["sulfonamide"] },
  septran: { classes: ["sulfonamide"] },
  nsaid: { classes: ["nsaid"] },
  aspirin: { ingredients: ["aspirin"], classes: ["nsaid"] },
  ibuprofen: { ingredients: ["ibuprofen"], classes: ["nsaid"] },
  cephalosporin: { classes: ["cephalosporin"] },
  cefixime: { classes: ["cephalosporin"] },
  quinolone: { classes: ["fluoroquinolone"] },
  ciprofloxacin: { classes: ["fluoroquinolone"] },
  macrolide: { classes: ["macrolide"] },
  azithromycin: { classes: ["macrolide"] },
  metronidazole: { classes: ["nitroimidazole"] },
  tetracycline: { classes: ["tetracycline"] },
  doxycycline: { classes: ["tetracycline"] },
};

function norm(s: string) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function canonicalIngredient(name: string): string {
  const n = norm(name);
  for (const [key, info] of Object.entries(INGREDIENTS)) {
    if (n === key || info.aliases?.includes(n)) return key;
  }
  return n;
}

export function infoFor(ingredient: string) {
  return INGREDIENTS[canonicalIngredient(ingredient)];
}

export function classesOf(ingredient: string): DrugClass[] {
  return infoFor(ingredient)?.classes ?? [];
}

/** mg per tablet/capsule from strings like "650 mg", "0.5 g", "500mg". */
export function parseMg(strength?: string): number | undefined {
  if (!strength) return undefined;
  const m = /(\d+(?:\.\d+)?)\s*(mg|g|mcg|µg)\b/i.exec(strength);
  if (!m) return undefined;
  const v = parseFloat(m[1]);
  const unit = m[2].toLowerCase();
  if (unit === "g") return v * 1000;
  if (unit === "mcg" || unit === "µg") return v / 1000;
  return v;
}

/**
 * Finds ingredients for a medicine name using the brand list, or a generic name
 * (e.g. "Paracetamol 500 mg"). Returns null when unknown.
 */
export function lookupIngredients(name: string, strength?: string): Ingredient[] | null {
  const n = " " + norm(name) + " ";
  // Prescriptions often split a brand like "Dolo 650" into name "Dolo" + strength "650 mg",
  // so also try the name with the strength's number put back.
  const num = /(\d+(?:\.\d+)?)/.exec(strength ?? "")?.[1];
  const candidates = num ? [n, " " + norm(name) + " " + num + " "] : [n];
  let best: { key: string; ing: Ingredient[] } | null = null;
  for (const c of candidates) {
    for (const [key, ing] of Object.entries(BRANDS)) {
      if (c.includes(" " + key + " ") && (!best || key.length > best.key.length)) best = { key, ing };
    }
  }
  if (best) return best.ing.map((i) => ({ ...i }));

  const generic: Ingredient[] = [];
  for (const [key, info] of Object.entries(INGREDIENTS)) {
    const words = [key, ...(info.aliases ?? [])];
    if (words.some((w) => n.includes(" " + w + " "))) generic.push({ name: key });
  }
  if (generic.length === 1) generic[0].mg = parseMg(strength) ?? parseMg(name);
  return generic.length ? generic : null;
}

/** Active ingredient per unit, mg (sum of all ingredients). */
export function mgPerUnit(med: Pick<Medicine, "ingredients" | "strength" | "name">): number | undefined {
  const fromIngredients = med.ingredients?.reduce((s, i) => s + (i.mg ?? 0), 0);
  if (fromIngredients) return fromIngredients;
  return parseMg(med.strength);
}

/** Estimated active ingredient in a returned pack, mg. Only for countable forms. */
export function estimateApiMg(med: Pick<Medicine, "ingredients" | "strength" | "name" | "form">, quantity?: number) {
  if (!quantity || (med.form !== "tablet" && med.form !== "capsule")) return undefined;
  const per = mgPerUnit(med);
  return per ? Math.round(per * quantity) : undefined;
}

export interface SafetyWarning {
  level: "danger" | "caution" | "info";
  title: string;
  detail: string;
}

export function allergyMatches(ingredients: Ingredient[], allergies: string): SafetyWarning[] {
  const text = " " + norm(allergies) + " ";
  if (!text.trim()) return [];
  const out: SafetyWarning[] = [];
  const hitClasses = new Set<DrugClass>();
  const hitIngredients = new Set<string>();
  for (const [word, m] of Object.entries(ALLERGY_WORDS)) {
    if (text.includes(" " + word)) {
      m.classes?.forEach((c) => hitClasses.add(c));
      m.ingredients?.forEach((i) => hitIngredients.add(i));
    }
  }
  for (const ing of ingredients) {
    const name = canonicalIngredient(ing.name);
    const words = [name, ...(INGREDIENTS[name]?.aliases ?? [])];
    const direct = words.some((w) => text.includes(" " + w + " ")) || hitIngredients.has(name);
    const cls = classesOf(name).find((c) => hitClasses.has(c));
    if (direct || cls) {
      out.push({
        level: "danger",
        title: `Allergy alert: contains ${name}`,
        detail: cls
          ? `Your profile lists an allergy to ${CLASS_LABEL[cls]}, and ${name} belongs to that group. Don't take it without asking a doctor.`
          : `Your profile lists an allergy to ${name}. Don't take it without asking a doctor.`,
      });
    } else if (classesOf(name).includes("cephalosporin") && hitClasses.has("penicillin")) {
      out.push({
        level: "caution",
        title: `Penicillin allergy and ${name}`,
        detail:
          "Some people allergic to penicillin also react to cephalosporins. Check with your doctor before taking it.",
      });
    }
  }
  return out;
}

/** Duplicate ingredient / same-class warnings against the other active medicines. */
export function duplicateWarnings(
  ingredients: Ingredient[],
  others: Pick<Medicine, "id" | "name" | "ingredients">[],
): SafetyWarning[] {
  const out: SafetyWarning[] = [];
  const mine = ingredients.map((i) => canonicalIngredient(i.name));
  for (const other of others) {
    const theirs = (other.ingredients ?? []).map((i) => canonicalIngredient(i.name));
    const same = mine.filter((i) => theirs.includes(i));
    if (same.length) {
      out.push({
        level: "danger",
        title: `Same ingredient as ${other.name}`,
        detail: `Both contain ${same.join(", ")}. Taking both can add up to an overdose. Take only one unless a doctor told you otherwise.`,
      });
      continue;
    }
    const myClasses = new Set(mine.flatMap(classesOf));
    const shared = [...new Set(theirs.flatMap(classesOf))].filter((c) => myClasses.has(c) && c !== "stimulant");
    for (const c of shared) {
      out.push({
        level: c === "nsaid" ? "danger" : "caution",
        title: `Two ${CLASS_LABEL[c]}`,
        detail:
          c === "nsaid"
            ? `This and ${other.name} are both NSAIDs. Taking two together raises the risk of stomach bleeding and kidney problems. Ask a pharmacist first.`
            : c === "antihistamine"
              ? `This and ${other.name} are both antihistamines. Taken together they can make you very drowsy.`
              : `This and ${other.name} are in the same group. You probably only need one. Ask a pharmacist.`,
      });
    }
  }
  return out;
}

export function ingredientNotes(ingredients: Ingredient[]): SafetyWarning[] {
  return ingredients
    .map((i) => ({ name: canonicalIngredient(i.name), info: infoFor(i.name) }))
    .filter((x) => x.info?.note)
    .map((x) => ({ level: "info" as const, title: x.name[0].toUpperCase() + x.name.slice(1), detail: x.info!.note! }));
}

export interface IntakeRow {
  ingredient: string;
  mg: number;
  maxMg?: number;
  cautionMg?: number;
}

/** Total of each ingredient taken on a day, from the dose log. */
export function intakeFor(medicines: Medicine[], doses: Record<string, number>, day: string): IntakeRow[] {
  const byId = new Map(medicines.map((m) => [m.id, m]));
  const totals = new Map<string, number>();
  for (const key of Object.keys(doses)) {
    const [d, medId] = key.split("|");
    if (d !== day) continue;
    const med = byId.get(medId);
    if (!med?.ingredients) continue;
    const units = med.unitsPerDose ?? 1;
    for (const ing of med.ingredients) {
      if (!ing.mg) continue;
      const name = canonicalIngredient(ing.name);
      totals.set(name, (totals.get(name) ?? 0) + ing.mg * units);
    }
  }
  return [...totals]
    .map(([ingredient, mg]) => ({
      ingredient,
      mg,
      maxMg: INGREDIENTS[ingredient]?.maxDailyMg,
      cautionMg: INGREDIENTS[ingredient]?.cautionMg,
    }))
    .sort((a, b) => (b.maxMg ? b.mg / b.maxMg : 0) - (a.maxMg ? a.mg / a.maxMg : 0));
}

/** Warning text if taking one more dose of `med` today would go over a daily limit. */
export function overLimitWarning(
  med: Medicine,
  medicines: Medicine[],
  doses: Record<string, number>,
  day: string,
): string | null {
  if (!med.ingredients) return null;
  const current = new Map(intakeFor(medicines, doses, day).map((r) => [r.ingredient, r.mg]));
  const units = med.unitsPerDose ?? 1;
  const problems: string[] = [];
  for (const ing of med.ingredients) {
    const name = canonicalIngredient(ing.name);
    const max = INGREDIENTS[name]?.maxDailyMg;
    if (!ing.mg || !max) continue;
    const after = (current.get(name) ?? 0) + ing.mg * units;
    if (after > max) problems.push(`${name}: ${formatMg(after)} (limit ${formatMg(max)})`);
  }
  return problems.length
    ? `This dose would take you over the usual daily limit:\n${problems.join("\n")}\n\nDon't take it unless a doctor told you to. Taking too much can be dangerous.`
    : null;
}

export function formatMg(mg: number) {
  return mg >= 1000 ? `${(mg / 1000).toFixed(mg % 1000 === 0 ? 0 : 2)} g` : `${Math.round(mg * 10) / 10} mg`;
}
