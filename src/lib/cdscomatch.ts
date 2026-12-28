/**
 * Matching a medicine against CDSCO's public lists (pure: the data is passed in, see lib/cdsco.ts).
 *
 * - Banned combinations: Section 26A notifications. A combination matches only when the medicine has
 *   exactly those ingredients: adding or removing one makes it a different product, which may be legal.
 * - NSQ / spurious alerts: samples that failed government lab tests, by batch. A batch only matches when
 *   the product named in the alert also looks like this medicine, since batch codes repeat across firms.
 */

export interface BannedRow {
  name: string;
  parts: string[];
  notice: string;
  date: string | null;
  /** banned: in force; review: Supreme Court sent it back for review; stayed: a court has paused the ban. */
  status: "banned" | "review" | "stayed";
  list: string;
}

export interface NsqRow {
  k: "nsq" | "spurious";
  /** Product as written in the alert, brand, batch, manufacturer, expiry, reason, lab, reporting month. */
  p: string;
  b: string;
  batch: string;
  mfg: string;
  exp: string;
  why: string;
  by: string;
  mon: string;
}

export interface BannedHit extends BannedRow {
  /** The ban names a specific form or strength (e.g. "oral liquid", "50mg + 125mg"): check the pack. */
  qualified?: string;
}

export interface CdscoResult {
  banned?: BannedHit;
  /** Alerts for this exact batch. */
  batch: NsqRow[];
  /** How many alerts in the period name the same medicine (any batch), for context only. */
  sameMedicine: number;
}

const SPELL: [RegExp, string][] = [
  [/guaiphenesin/g, "guaifenesin"],
  [/chlopheniramine|chlorphenaramine/g, "chlorpheniramine"],
  [/gentamycin/g, "gentamicin"],
  [/levocetrizine/g, "levocetirizine"],
  [/\bcetrizine/g, "cetirizine"],
  [/amoxycillin/g, "amoxicillin"],
  [/sulphate/g, "sulfate"],
  [/acetaminophen/g, "paracetamol"],
  [/phenobarbital\b/g, "phenobarbitone"],
  [/lignocaine/g, "lidocaine"],
  [/hydroxy ?ethyl ?theophylline/g, "etofylline"],
  [/acetyl ?salicylic acid/g, "aspirin"],
];
const SALTS =
  /\b(hydrochloride|hcl|hbr|hydrobromide|maleate|phosphate|sulfate|monohydrate|trihydrate|dihydrate|besylate|besilate|mesylate|succinate|tartrate|ip|bp|usp)\b/g;

/** Comparable ingredient name: lower case, British/American spellings joined, salt names and strengths dropped. */
export function canon(name: string): string {
  let s = name.toLowerCase().replace(/[()[\]]/g, " ");
  for (const [re, to] of SPELL) s = s.replace(re, to);
  s = s.replace(/\d+(\.\d+)?\s*(mg|mcg|µg|g|iu|%|ml|units?)\b/g, "");
  s = s.replace(SALTS, "");
  // "sodium" / "potassium" on their own are salts; "sodium chloride" is an ingredient.
  s = s.replace(/\s(sodium|potassium|calcium)$/, "");
  return s
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[,.\-& ]+|[,.\-& ]+$/g, "");
}

function same(a: string, b: string) {
  if (a === b) return true;
  // "diclofenac" vs "diclofenac diethylamine", "paracetamol" vs "paracetamol ip": one is the other plus a qualifier.
  const [s, l] = a.length <= b.length ? [a, b] : [b, a];
  return s.length >= 5 && (l.startsWith(s + " ") || l.endsWith(" " + s));
}

/** What the ban adds beyond the ingredient names: strengths or a dosage form. */
const FORM_WORD =
  /\b(dispersible|oral liquid|liquid|syrup|suspension|injection|drops|ear drops|eye drops|kit|sustained release|SR|paediatric|pediatric|cream|gel|ointment|lotion|sachet|for children)\b/i;

/** Which ban-form words a medicine's own form and name show (e.g. form "syrup", or "DT" in the name). */
function formsOf(med?: { name?: string; form?: string }) {
  const name = (med?.name ?? "").toLowerCase();
  const f = new Set<string>();
  const form = med?.form ?? "";
  if (form === "syrup") ["syrup", "liquid", "oral liquid", "suspension"].forEach((w) => f.add(w));
  if (form === "injection") f.add("injection");
  if (form === "drops") ["drops", "ear drops", "eye drops"].forEach((w) => f.add(w));
  if (form === "cream") ["cream", "gel", "ointment", "lotion"].forEach((w) => f.add(w));
  if (/\bdt\b|dispersible/.test(name)) f.add("dispersible");
  if (/\bsr\b|sustained/.test(name)) ["sr", "sustained release"].forEach((w) => f.add(w));
  if (/\b(susp|suspension)\b/.test(name)) f.add("suspension");
  if (/\bsyrup\b/.test(name)) f.add("syrup");
  return f;
}

/** What the ban adds beyond the ingredient names: strengths or a dosage form. Undefined when it clearly applies. */
function qualifier(r: BannedRow, mine: Set<string>, strengthsMatch: boolean) {
  const strengths = strengthsMatch ? null : r.name.match(/\d+(\.\d+)?\s*(mg|mcg|g|iu|%|ml)\b/gi);
  let form = r.name.match(FORM_WORD)?.[0];
  if (form && mine.has(form.toLowerCase())) form = undefined; // the ban names this medicine's form
  const q = [strengths?.join(" + "), form].filter(Boolean).join(", ");
  return q || undefined;
}

export function bannedMatch(
  ingredients: string[],
  rows: BannedRow[],
  med?: { name?: string; form?: string; mg?: number[] },
): BannedHit | undefined {
  const mine = formsOf(med);
  const myMg = (med?.mg ?? []).filter((n) => n > 0).sort((a, b) => a - b);
  const ing = [...new Set(ingredients.map(canon).filter(Boolean))];
  if (ing.length < 2) return undefined;
  const hits = rows.filter(
    (r) => r.parts.length === ing.length && r.parts.every((p) => ing.some((i) => same(i, canon(p)))),
  );
  // A ban on named strengths doesn't cover a pack whose strengths are known and different.
  const fits = (r: BannedRow) => {
    const theirs = [...r.name.matchAll(/(\d+(?:\.\d+)?)\s*mg\b/gi)].map((m) => Number(m[1])).sort((a, b) => a - b);
    if (!theirs.length || myMg.length !== ing.length) return true;
    return theirs.length === myMg.length && theirs.every((n, i) => n === myMg[i]);
  };
  hits.splice(0, hits.length, ...hits.filter(fits));
  if (!hits.length) return undefined;
  // Prefer a ban that's in force and covers every form, over a narrower one or one under review.
  const ranked = hits
    .map((r): BannedHit => ({
      ...r,
      qualified: qualifier(r, mine, myMg.length === ing.length && /\d\s*mg/i.test(r.name)),
    }))
    .sort(
      (a, b) =>
        Number(a.status !== "banned") - Number(b.status !== "banned") || Number(!!a.qualified) - Number(!!b.qualified),
    );
  return ranked[0];
}

const normBatch = (b: string) => b.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** Words that name the medicine, to check an alert is about the same product. */
function words(s: string) {
  return new Set(
    canon(s)
      .split(/[^a-z0-9]+/)
      .filter(
        (w) =>
          w.length >= 5 &&
          !/^(tablets?|capsules?|syrup|injection|suspension|cream|ointment|drops|solution|lotion|film|coated|release|extended|sustained|oral|dispersible|prolonged|gastro|resistant|delayed|modified|chewable|powder|sachet|bottle)$/.test(
            w,
          ),
      ),
  );
}

export function nsqMatch(
  med: { name: string; batch?: string; ingredients?: string[] },
  rows: NsqRow[],
): Pick<CdscoResult, "batch" | "sameMedicine"> {
  const mine = new Set([...words(med.name), ...(med.ingredients ?? []).flatMap((i) => [...words(i)])]);
  const about = (r: NsqRow) => [...words(`${r.p} ${r.b}`)].some((w) => mine.has(w));
  const want = med.batch ? normBatch(med.batch) : "";
  const batch = want.length >= 3 ? rows.filter((r) => normBatch(r.batch) === want && about(r)) : [];
  const sameMedicine = mine.size ? rows.filter(about).length : 0;
  return { batch, sameMedicine };
}
