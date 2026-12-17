import "server-only";

/**
 * Evidence for AI research: the "Uses" section of PubChem (US National Library of Medicine),
 * free and keyless. Each string is a quoted, attributable fact about what a chemical is used for.
 */

export interface PubchemUses {
  ingredient: string;
  cid: number;
  url: string;
  uses: string[];
}

const g = globalThis as unknown as { __pubchemV3?: Map<string, PubchemUses | null> };
const cache = (g.__pubchemV3 ??= new Map());

/** Indian pharmacopoeia spellings and label words → the names PubChem knows. */
const SPELLINGS: [RegExp, string][] = [
  [/sulphate/g, "sulfate"],
  [/sulphide/g, "sulfide"],
  [/sulpha/g, "sulfa"],
  [/aluminium/g, "aluminum"],
  [/amoxycillin/g, "amoxicillin"],
  [/cephalexin/g, "cefalexin"],
  [/frusemide/g, "furosemide"],
  [/salbutamol/g, "albuterol"],
  [/adrenaline/g, "epinephrine"],
  [/lignocaine/g, "lidocaine"],
  [/glyceryl trinitrate/g, "nitroglycerin"],
  [/rifampicin/g, "rifampin"],
  [/oestradiol/g, "estradiol"],
  [/\bvitamin c\b/g, "ascorbic acid"],
  [/\bvitamin d3\b/g, "cholecalciferol"],
  [/\bvitamin b12\b/g, "cyanocobalamin"],
  [/\bvitamin b1\b/g, "thiamine"],
  [/\bvitamin e\b/g, "tocopherol"],
  [/\bsoda bicarb\b/g, "sodium bicarbonate"],
  [/\bglycerine\b/g, "glycerin"],
];

/** "Ferrous Sulphate IP (dried) 200mg" → "ferrous sulfate" */
export const pubchemName = (name: string) => {
  let n = name
    .toLowerCase()
    .replace(/\b(i\.?p\.?|b\.?p\.?|u\.?s\.?p\.?)(?=\s|$)/g, "")
    .replace(/\(.*?\)/g, "")
    .replace(/\d+(\.\d+)?\s*(mg|mcg|g|ml|iu|%|w\/v|w\/w)\b/g, "")
    .replace(/[^a-z0-9,\- ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  for (const [re, to] of SPELLINGS) n = n.replace(re, to);
  return n;
};
const clean = pubchemName;

export async function pubchemUses(ingredient: string): Promise<PubchemUses | null> {
  const name = clean(ingredient);
  if (!name || name.length < 3) return null;
  if (cache.has(name)) return cache.get(name)!;
  try {
    const cidRes = await fetch(
      `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(name)}/cids/TXT`,
      { signal: AbortSignal.timeout(10_000) },
    );
    const cid = cidRes.ok ? Number((await cidRes.text()).trim().split(/\s+/)[0]) : NaN;
    if (!cid) {
      cache.set(name, null);
      return null;
    }
    const res = await fetch(`https://pubchem.ncbi.nlm.nih.gov/rest/pug_view/data/compound/${cid}/JSON?heading=Uses`, {
      signal: AbortSignal.timeout(15_000),
    });
    const strings: string[] = [];
    if (res.ok) {
      const walk = (x: unknown) => {
        if (Array.isArray(x)) x.forEach(walk);
        else if (x && typeof x === "object") {
          const o = x as Record<string, unknown>;
          if (typeof o.String === "string") strings.push(o.String);
          Object.values(o).forEach(walk);
        }
      };
      walk(await res.json());
    }
    // Household-relevant lines first (they are often buried under industrial ones), then the rest.
    const HOUSEHOLD =
      /clean|deodor|odou?r|household|garden|fertili|plant|soil|compost|stain|polish|scour|laundry|abrasive|descal|limescale|drain/i;
    const all = [...new Set(strings.map((s) => s.replace(/\s+/g, " ").trim()))].filter((s) => s.length > 8);
    const uses = [...all.filter((s) => HOUSEHOLD.test(s)), ...all.filter((s) => !HOUSEHOLD.test(s))]
      .slice(0, 40)
      .map((s) => s.slice(0, 300));
    const out = { ingredient, cid, url: `https://pubchem.ncbi.nlm.nih.gov/compound/${cid}#section=Uses`, uses };
    cache.set(name, out);
    return out;
  } catch {
    return null; // not cached: a network hiccup shouldn't stick
  }
}
