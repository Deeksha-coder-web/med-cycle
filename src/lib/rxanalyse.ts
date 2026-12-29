import "server-only";
import { canonicalIngredient, classesOf, lookupIngredients, parseMg } from "./drugs";
import {
  genericMedicine,
  ingredientsOf,
  matchMedicine,
  normalizeName,
  usedFor,
  type MatchStatus,
  type MedEntry,
} from "./meddb";
import { suggestTimes, unitsFromDosage } from "./prescriptions";
import { readLine } from "./rxrules";
import { usBrand } from "./usbrands";
import type { Ingredient, PrescriptionItem } from "./types";

/**
 * MedCycle's checking step. The AI's reading of each prescription line is cross-checked against
 * (1) our own rule-based decoding of the line as written and (2) the Indian medicine database.
 * Every field ends up with a status and a reason, so the student only has to check what is uncertain.
 */

export type FieldStatus =
  | "confirmed" // our rules and the AI agree, or the database confirms it
  | "corrected" // our rules or the database overrode the AI's reading
  | "database" // filled in from the medicine database
  | "ai" // only the AI's interpretation: needs checking
  | "missing"; // nothing could be read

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
  /** What it is used for, from the database (by ingredient combination). */
  use?: string;
}

export interface AnalysedItem {
  raw: string;
  name: Field<string>;
  match: {
    status: MatchStatus;
    why: string;
    best?: Candidate;
    alternatives: Candidate[];
    /** Brand unclear, but every close match has these ingredients. */ consensus?: string;
    /** A brand sold outside India, identified by the AI (not in the database): check the pack. */
    foreign?: { brand: string; country?: string; composition: string; source?: "fda" | "ai" };
  };
  form: Field<string | undefined>;
  strength: Field<string | undefined>;
  times: Field<string[]>;
  frequency?: string;
  units: Field<number | undefined>;
  durationDays: Field<number | undefined>;
  meal: Field<string | undefined>;
  ingredients?: Ingredient[];
  /** Problems found by the checks, most serious first. */
  checks: { level: "danger" | "caution" | "info"; text: string }[];
}

/** Medicines where a misread name could do serious harm: pregnancy, hormones, narrow-margin, controlled and cancer drugs. */
/** Words in a medicine line that aren't part of the name. */
const NOT_NAME =
  /^(gtt|gum|paint|mouth|wash|gargle|spray|nasal|eye|ear|neb|respules|inhaler|powder|solution|liquid|emulsion|massage|drops?|tabs?|tablets?|caps?|capsules?|syp|syr|syrup|susp|inj|injection|cream|gel|ointment|oint|lotion|sachet|plus|forte|kid|kids|junior|adult|paed|ped|sr|er|xr|mr|cr|ds|od|bd|tds|tid|qid|sos|prn|stat|daily|nocte|mane|with|and|for|the|days?|weeks?|mg|mcg|ml|units?|trpf)$/;

const HIGH_RISK =
  /mifepristone|misoprostol|ulipristal|levonorgestrel|norethisterone|norethindrone|medroxyprogesterone|dydrogesterone|estradiol|ethinyl|isotretinoin|thalidomide|methotrexate|warfarin|acenocoumarol|insulin|glimepiride|glibenclamide|gliclazide|glipizide|digoxin|lithium|amiodarone|phenytoin|carbamazepine|valpro|tacrolimus|cyclophosphamide|tamoxifen|letrozole|clomiphene|isoxsuprine|tramadol|tapentadol|morphine|codeine|oxycodone|fentanyl|buprenorphine|alprazolam|clonazepam|diazepam|lorazepam|zolpidem|nitrazepam|haloperidol|olanzapine|quetiapine|risperidone|potassium chloride|colchicine|dexamethasone|prednisolone|methylprednisolone|betamethasone|deflazacort|hydrocortisone|triamcinolone|fludrocortisone/i;

const ANTIBIOTICS = [
  "penicillin",
  "cephalosporin",
  "sulfonamide",
  "macrolide",
  "fluoroquinolone",
  "tetracycline",
  "nitroimidazole",
];

const candidate = (e: MedEntry): Candidate => ({
  name: e.name,
  composition: e.composition.map((c) => `${c.name}${c.strength ? ` ${c.strength}` : ""}`).join(" + "),
  form: e.form,
  ingredients: ingredientsOf(e),
  use: usedFor(e.composition.map((c) => c.name)),
});

const sameTimes = (a: string[], b: string[]) =>
  a.length === b.length && [...a].sort().every((t, i) => t === [...b].sort()[i]);
const num = (s?: string) => /(\d+(?:\.\d+)?)/.exec(s ?? "")?.[1];

export function analyseItem(ai: PrescriptionItem): AnalysedItem {
  const raw = (
    ai.raw ||
    [ai.name, ai.strength, ai.frequency, ai.durationDays ? `x${ai.durationDays}d` : "", ai.instructions]
      .filter(Boolean)
      .join(" ")
  ).trim();
  const rules = readLine(raw);
  const checks: AnalysedItem["checks"] = [];

  // ---- Duration (decoded before strength: "1mo" must never become "1 mg")
  let durationDays: Field<number | undefined>;
  const aiDays = ai.durationDays && ai.durationDays > 0 ? ai.durationDays : undefined;
  if (rules.durationDays) {
    durationDays =
      aiDays === rules.durationDays.value
        ? { value: aiDays, status: "confirmed", why: rules.durationDays.why }
        : {
            value: rules.durationDays.value,
            status: aiDays ? "corrected" : "confirmed",
            why: rules.durationDays.why + (aiDays ? ` (AI read ${aiDays} days)` : ""),
          };
  } else
    durationDays = aiDays
      ? { value: aiDays, status: "ai", why: "AI's reading; the duration wasn't found in the written line" }
      : { value: undefined, status: "missing" };

  // ---- Strength
  let strength: Field<string | undefined>;
  const aiStrength = ai.strength?.trim() || undefined;
  if (rules.strength) {
    strength =
      aiStrength && num(aiStrength) === num(rules.strength.value)
        ? { value: aiStrength, status: "confirmed" }
        : {
            value: rules.strength.value,
            status: aiStrength ? "corrected" : "confirmed",
            why: rules.strength.why + (aiStrength ? ` (AI read "${aiStrength}")` : ""),
          };
  } else if (aiStrength && rules.durationDays && num(aiStrength) === num(rules.durationDays.from)) {
    strength = {
      value: undefined,
      status: "corrected",
      why: `"${rules.durationDays.from}" is a duration, not a strength (AI read it as "${aiStrength}")`,
    };
  } else strength = aiStrength ? { value: aiStrength, status: "ai" } : { value: undefined, status: "missing" };

  // ---- Which medicine is it? Rules give the clean name text; the AI's name is the fallback.
  // Old pharmacy Latin ("Ext. Belladonnae", "Pulv. Opii", "Ac. Nit. Hyd.") says how it's made, not a brand.
  const LATIN = /^(?:ext|extr|tr|tinct|pulv|aq|spts?|spir|elix|ac|liq|mist|inf|ung|syrupi|emuls?|pil|sol|lin)\.\s*/i;
  const delatin = (s: string) => s.replace(LATIN, "");
  // A continuation line ("100mg IV OD x 4 days") has no name of its own: the AI's name for it is the one to use.
  const shares = (a: string, b: string) => {
    const w = (x: string) => (x.toLowerCase().match(/[a-z]{3,}/g) ?? []).map((t) => t.slice(0, 4));
    const bw = w(b);
    return w(a).some((t) => bw.includes(t));
  };
  const ruleName = rules.nameText && rules.nameText.length >= 2 ? rules.nameText : undefined;
  const nameText = delatin(ruleName && (!ai.name || shares(ruleName, ai.name)) ? ruleName : ai.name || ruleName || "");
  const aiName = ai.name ? delatin(ai.name) : ai.name;
  const formHint = rules.form?.value ?? ai.form?.toLowerCase();
  // "Osyplus / Calcirol" means either brand: match each and keep the most certain.
  const options = nameText
    .split(/\s*(?<![\d.])\/(?![\d.])\s*|\s+or\s+/i)
    .map((o) => o.trim())
    // Each alternative must look like a name: "times/d" or "1/2" is dosing, not "either brand".
    .filter((o) => /[a-z]{3}/i.test(o.replace(/\b(times?|day|daily|d|wk|week|month)\b/gi, "")));
  if (!options.length) options.push(nameText);
  const RANK: Record<MatchStatus, number> = { exact: 3, likely: 2, unsure: 1, notfound: 0 };
  const perOption = options.map((o) => matchMedicine(o, strength.value, formHint));
  let m = perOption.reduce((best, cur) => (RANK[cur.status] > RANK[best.status] ? cur : best));
  if (perOption.length > 1 && RANK[m.status] <= RANK.unsure) {
    // Nothing certain: suggest the closest medicine for *each* brand the doctor wrote, then the rest.
    const firsts = perOption.flatMap((o) => (o.best ? [o.best] : []));
    const rest = perOption.flatMap((o) => o.alternatives);
    const seen = new Set<string>();
    const merged = [...firsts, ...rest].filter((e) => !seen.has(e.name) && seen.add(e.name));
    m = { ...m, best: merged[0], alternatives: merged.slice(1, 6) };
  }
  if (m.status === "notfound" && aiName && aiName !== nameText) m = matchMedicine(aiName, strength.value, formHint);
  // "Dolo" is not "Dolo-T" (tramadol) and "Asthakind" is not "Asthakind-P": a suffix the doctor didn't write
  // means a different medicine. Prefer the plain product; without one, let the patient choose.
  if (m.best && (m.status === "exact" || m.status === "likely")) {
    const best: MedEntry = m.best;
    // Split by hand: normalizeName drops single letters like the "T" in "Dolo-T".
    const split = (x: string): string[] => x.toLowerCase().match(/[a-z]+|\d+/g) ?? [];
    const written = split(`${nameText} ${aiName ?? ""}`);
    const brand = split(nameText).find((t) => /^[a-z]{3,}$/.test(t)) ?? "";
    const suffixes = (e: MedEntry) =>
      split(e.name).filter(
        (t) =>
          (/^[a-z]{1,3}$/.test(t) || t === "plus" || t === "forte") &&
          !/^(sr|er|xr|cr|pr|od|ip|bp|usp|new|mg|ml|mcg|gm|g|tab|cap|syp|inj)$/.test(t) &&
          !written.includes(t),
      );
    const contents = (e: MedEntry) =>
      e.composition
        .map((c) => c.name)
        .sort()
        .join("+");
    const extra = suffixes(best);
    // "Augmentin 625 Duo" is still Augmentin 625: a suffix only matters when the brand is also sold with other contents.
    const differs = m.alternatives.some((e) => split(e.name).includes(brand) && contents(e) !== contents(best));
    if (extra.length && differs) {
      // Never drop a word the doctor did write either ("Pan-D" is not "Pan").
      const needed = [brand, ...split(best.name).filter((t) => /^[a-z]+$/.test(t) && written.includes(t))];
      const plain = m.alternatives.filter((e) => {
        const toks = split(e.name);
        return !suffixes(e).length && contents(e) !== contents(best) && needed.every((t) => toks.includes(t));
      });
      const n = num(strength.value);
      const hasStrength = (e: MedEntry) =>
        !n || split(e.name).includes(n) || e.composition.some((c) => num(c.strength) === n);
      const pick = plain.find((e) => e.form === formHint && hasStrength(e)) ?? plain.find(hasStrength);
      m = pick
        ? { ...m, best: pick, alternatives: [best, ...m.alternatives.filter((e) => e !== pick)] }
        : {
            ...m,
            status: "unsure",
            why: `The closest product is ${best.name}, but "${extra.join(" ").toUpperCase()}" isn't on the prescription and can mean a different medicine. Check the strip.`,
          };
    } else if (!extra.length && formHint && best.form !== formHint) {
      // "Asthakind drops" matched to Asthakind syrup, while the drops contain something else.
      const sameForm = m.alternatives.filter((e) => e.form === formHint && split(e.name).includes(brand));
      if (sameForm.length && !sameForm.some((e) => contents(e) === contents(best)))
        m = {
          ...m,
          status: "unsure",
          best: sameForm[0],
          alternatives: [best, ...m.alternatives.filter((e) => e !== sameForm[0])],
          why: `${nameText} is sold as different medicines. The ${formHint} version is ${sameForm[0].name}. Check the strip.`,
        };
    }
  }
  // Only the first word matches ("Hp Novalgin" → "HP Kit", "RB Tone Kid" → "RB-Cold"), or the AI read a
  // different name than the one matched: not good enough to call it the same medicine.
  if (m.status === "likely" && m.best) {
    const bestToks = normalizeName(m.best.name);
    const near = (t: string) => bestToks.some((b) => b.startsWith(t) || t.startsWith(b));
    const q = normalizeName(nameText).filter((t) => /^[a-z]+$/.test(t));
    const aiToks = normalizeName(aiName ?? "").filter((t) => /^[a-z]+$/.test(t) && !NOT_NAME.test(t));
    const unmatched = aiToks.slice(1).filter((t) => t.length >= 3 && !near(t));
    const aiDisagrees = aiToks.length > 0 && aiToks[0].length >= 3 && !near(aiToks[0]);
    if (q.length && bestToks.includes(q[0]) && (unmatched.length || aiDisagrees)) {
      m = {
        ...m,
        status: "unsure",
        why: `Only part of "${aiName || nameText}" matches ${m.best.name}. Check the strip.`,
      };
      // The AI's own reading of the name may still be a clean match.
      if (aiDisagrees) {
        const byAi = matchMedicine(aiName!, strength.value, formHint);
        if (byAi.status === "exact" || byAi.status === "likely") m = byAi;
      }
    }
  }

  // A line with no dose, frequency, strength, form or duration may be a note ("Plan: FESS"), not a medicine.
  const noDosing =
    !rules.form &&
    !rules.times &&
    !rules.strength &&
    !rules.durationDays &&
    !rules.frequency &&
    !ai.strength?.trim() &&
    !ai.timesPerDay &&
    !ai.durationDays &&
    !ai.frequency?.trim();
  if (m.status === "likely" && noDosing) {
    m = {
      ...m,
      status: "unsure",
      why: `"${nameText}" has no dose written with it, so it may not be a medicine at all. Check the line.`,
    };
  }
  // A guessed spelling must never land on a medicine that is dangerous to take by mistake.
  const guessed =
    m.status === "likely" &&
    m.best &&
    normalizeName(m.best.name)[0] !== normalizeName(nameText).filter((t) => t.length > 1 && !/^\d+$/.test(t))[0];
  const risky = guessed && m.best ? m.best.composition.find((c) => HIGH_RISK.test(c.name)) : undefined;
  if (risky && m.best) {
    m = {
      ...m,
      status: "unsure",
      why: `The closest spelling is ${m.best.name}, which contains ${risky.name}: a medicine that must not be taken by mistake. Check the strip or ask the pharmacist.`,
    };
  }
  if (options.length > 1) {
    checks.push({
      level: "info",
      text: `The doctor wrote alternatives: ${options.join(" or ")}. Either one is fine; take only one of them.`,
    });
  }
  const match: AnalysedItem["match"] = {
    status: m.status,
    why: m.why,
    best: m.best && candidate(m.best),
    alternatives: m.alternatives.map(candidate),
  };

  // Brand unclear, but if the closest matches all contain the same thing, the *medicine* is still known.
  let consensusIngredients: Ingredient[] | undefined;
  if (m.best && (m.status === "unsure" || m.status === "likely")) {
    const close = [m.best, ...m.alternatives].slice(0, 4);
    const key = (e: MedEntry) =>
      e.composition
        .map((c) => `${c.name} ${c.strength}`)
        .sort()
        .join(" + ");
    if (close.length >= 3 && close.every((e) => key(e) === key(close[0])) && key(close[0])) {
      match.consensus = key(close[0]);
      consensusIngredients = ingredientsOf(close[0]);
    }
  }

  let name: Field<string>;
  if (m.best && m.status === "exact") name = { value: m.best.name, status: "confirmed", why: m.why };
  else if (m.best && m.status === "likely") name = { value: m.best.name, status: "corrected", why: m.why };
  else name = { value: ai.name || nameText, status: "ai", why: m.why };

  // A generic name ("Tabs Loratadine", "Tetacycline") is already a known medicine: no brand to pick.
  let genericIngredients: Ingredient[] | undefined;
  if (m.status !== "exact") {
    const g = genericMedicine(`${nameText} ${aiName ?? ""}`);
    // An exact generic beats a spelling-corrected brand ("Loratadine" is not "Lortadin").
    if (g && (g.exact || m.status !== "likely")) {
      const title = g.label.charAt(0).toUpperCase() + g.label.slice(1);
      const written = /\b(eye|ear|nasal)\b.*$/i.exec(ai.name ?? nameText)?.[0];
      const means = g.ingredients.join(" + ");
      name = {
        value: written ? `${title} ${written.toLowerCase()}` : title,
        status: g.exact ? "confirmed" : "corrected",
        why: !g.exact
          ? `"${ai.name || nameText}" looks like a spelling slip for ${title}${g.via ? ` (${means})` : ""}.`
          : g.via
            ? `${title} is the international name for ${means}, so any brand of it will do.`
            : `${title} is a generic medicine name (the ingredient itself), so any brand of it will do.`,
      };
      match.status = g.exact ? "exact" : "likely";
      match.why = name.why!;
      const mg = g.ingredients.length === 1 ? (parseMg(strength.value ?? "") ?? undefined) : undefined;
      genericIngredients = g.ingredients.map((n) => ({ name: n, mg }));
    }
  }

  // A US brand (FDA list): "Tylenol", "Advil", "Ventolin HFA". Beats a look-alike Indian spelling correction.
  if (!genericIngredients && m.status !== "exact") {
    const written = aiName || nameText;
    const us = usBrand(written);
    const known = us?.ingredients.map((x) => genericMedicine(x));
    if (us && known && known.every((k) => k?.exact)) {
      const names = [...new Set(known.flatMap((k) => k!.ingredients))];
      const composition = names.join(" + ");
      // "tylenol pm" → "Tylenol PM", "ventolin hfa" → "Ventolin HFA"
      const brand = us.brand
        .split(" ")
        .map((w, i) =>
          i > 0 && w.length <= 3 && /^[a-z]+$/.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1),
        )
        .join(" ");
      const lookalike = m.status === "likely" ? m.best : undefined;
      name = {
        value: brand,
        status: "database",
        why:
          `${brand} is a US brand of ${composition} (US FDA drug list).` +
          (lookalike ? ` It could also be a misreading of ${lookalike.name}.` : ""),
      };
      match.status = "likely";
      match.why = name.why!;
      match.foreign = { brand, country: "United States", composition, source: "fda" };
      if (lookalike) match.best = candidate(lookalike);
      const mg = names.length === 1 ? (parseMg(strength.value ?? "") ?? undefined) : undefined;
      genericIngredients = names.map((n) => ({ name: n, mg }));
    }
  }
  // Once the medicine is known by its generic or US name, the Indian brand guess no longer applies.
  if (genericIngredients) m = { ...m, status: "unsure" };

  // Strength vs what the database says this medicine is sold as.
  if (m.best && (m.status === "exact" || m.status === "likely")) {
    const sold = m.soldStrengths;
    const best = m.best;
    const known = [...best.name.matchAll(/(\d+(?:\.\d+)?)/g)]
      .map((x) => x[1])
      .concat(best.composition.map((c) => num(c.strength) ?? ""));
    if (strength.value && strength.status === "ai" && known.includes(num(strength.value) ?? "-")) {
      strength = { value: strength.value, status: "confirmed", why: `Matches ${best.name} in the medicine database` };
    }
    if (!strength.value && m.best.composition.length === 1 && m.best.composition[0].strength) {
      strength = {
        value: m.best.composition[0].strength,
        status: "database",
        why: `${m.best.name} contains ${m.best.composition[0].name} ${m.best.composition[0].strength}`,
      };
    } else if (strength.value && sold.length && m.best.composition.length === 1) {
      const n = num(strength.value);
      if (n && !sold.some((s) => num(s) === n)) {
        checks.push({
          level: "caution",
          text: `${m.best.name.split(" ")[0]} isn't sold as ${strength.value} (sold as ${sold.slice(0, 5).join(", ")}). Check the strength.`,
        });
        strength = { ...strength, status: strength.status === "confirmed" ? "ai" : strength.status };
      }
    }
    if (m.best.discontinued)
      checks.push({
        level: "info",
        text: `${m.best.name} is marked discontinued in the database. The pharmacy may give a substitute.`,
      });
  }

  // ---- Dose times
  const aiSchedule = suggestTimes(ai.frequency, ai.timesPerDay, ai.instructions);
  let times: Field<string[]>;
  let frequency = ai.frequency;
  if (rules.times) {
    frequency = rules.frequency?.value;
    const agree = ai.frequency?.trim() && sameTimes(aiSchedule.times, rules.times.value);
    times = {
      value: rules.times.value,
      status: agree || !ai.frequency?.trim() ? "confirmed" : "corrected",
      why: rules.times.why + (agree || !ai.frequency?.trim() ? "" : ` (AI read "${ai.frequency}")`),
    };
    if (!ai.frequency?.trim() && ai.timesPerDay != null && aiSchedule.times.length !== rules.times.value.length)
      times.status = "corrected";
  } else if (ai.frequency?.trim()) {
    times = {
      value: aiSchedule.times,
      status: "ai",
      why: `AI read the dosing as "${ai.frequency}", which MedCycle's rules couldn't confirm from the written line`,
    };
  } else {
    times = {
      value: aiSchedule.times,
      status: "missing",
      why: aiSchedule.times.length ? "The dosing wasn't read; these times are a guess" : "The dosing wasn't read",
    };
  }

  // ---- Units per dose, form, meal
  const aiUnits = unitsFromDosage(ai.dosage) ?? aiSchedule.units;
  const units: Field<number | undefined> = rules.units
    ? { value: rules.units.value, status: "confirmed", why: rules.units.why }
    : aiUnits
      ? { value: aiUnits, status: "ai" }
      : { value: undefined, status: "missing" };
  const form: Field<string | undefined> = rules.form
    ? { value: rules.form.value, status: "confirmed", why: rules.form.why }
    : m.best?.form && m.status !== "unsure"
      ? { value: m.best.form, status: "database" }
      : { value: ai.form, status: ai.form ? "ai" : "missing" };
  const meal: Field<string | undefined> = rules.meal
    ? { value: rules.meal.value, status: "confirmed", why: rules.meal.why }
    : ai.instructions?.trim()
      ? { value: ai.instructions, status: "ai" }
      : { value: undefined, status: "missing" };

  // ---- Ingredients: database first, then MedCycle's built-in list
  const ingredients =
    genericIngredients ??
    consensusIngredients ??
    (m.best && m.status !== "unsure"
      ? ingredientsOf(m.best)
      : (lookupIngredients(nameText, strength.value) ?? undefined));

  // ---- Sense checks
  const isAntibiotic = (ingredients ?? []).some((i) =>
    classesOf(canonicalIngredient(i.name)).some((c) => ANTIBIOTICS.includes(c)),
  );
  if (isAntibiotic && !durationDays.value)
    checks.unshift({
      level: "danger",
      text: "This is an antibiotic, but how many days to take it wasn't read. Antibiotic courses must be finished: check the prescription.",
    });
  if (isAntibiotic && times.value.length === 0)
    checks.unshift({
      level: "danger",
      text: "Antibiotics are taken on a fixed schedule, not only when needed. Check the dosing.",
    });
  if (durationDays.value && durationDays.value > 90)
    checks.push({ level: "caution", text: `${durationDays.value} days is unusually long. Check the duration.` });
  const mg = parseMg(strength.value);
  if (mg && units.value && units.value > 4)
    checks.push({ level: "caution", text: `${units.value} units per dose is unusual. Check the dose.` });

  return { raw, name, match, form, strength, times, frequency, units, durationDays, meal, ingredients, checks };
}
