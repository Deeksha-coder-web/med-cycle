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

export interface PubchemChemicalReference {
  ingredient: string;
  source: "PubChem PUG REST";
  retrievedAt: string;
  cid: number;
  synonyms: string[];
  molecularFormula?: string;
  molecularWeight?: string;
  iupacName?: string;
  inchiKey?: string;
  url: string;
}

const g = globalThis as unknown as { __pubchemV2?: Map<string, PubchemUses | null> };
const cache = (g.__pubchemV2 ??= new Map());
const chemicalCache = (g as typeof g & { __pubchemChemicals?: Map<string, { at: number; value: PubchemChemicalReference | null }> }).__pubchemChemicals ??= new Map();
const CACHE_TTL = 24 * 60 * 60 * 1000;

const clean = (name: string) =>
  name
    .toLowerCase()
    .replace(/\b(i\.?p\.?|b\.?p\.?|u\.?s\.?p\.?)\b/g, "")
    .replace(/\(.*?\)/g, "")
    .replace(/\s+/g, " ")
    .trim();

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

/** Chemical reference only; this does not assert that a medicine formulation is safe for another use. */
export async function pubchemChemicalReference(ingredient: string): Promise<PubchemChemicalReference | null> {
  const name = clean(ingredient);
  if (!name || name.length < 3) return null;
  const cached = chemicalCache.get(name);
  if (cached && Date.now() - cached.at < CACHE_TTL) return cached.value;
  try {
    const cidResponse = await fetch(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(name)}/cids/JSON`, { signal: AbortSignal.timeout(8_000) });
    if (!cidResponse.ok) return null;
    const cid = Number((await cidResponse.json() as { IdentifierList?: { CID?: number[] } }).IdentifierList?.CID?.[0]);
    if (!Number.isInteger(cid) || cid <= 0) return null;
    const [propertyResponse, synonymResponse] = await Promise.all([
      fetch(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cid}/property/MolecularFormula,MolecularWeight,IUPACName,InChIKey/JSON`, { signal: AbortSignal.timeout(10_000) }),
      fetch(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cid}/synonyms/JSON`, { signal: AbortSignal.timeout(10_000) }),
    ]);
    const properties = propertyResponse.ok
      ? (await propertyResponse.json() as { PropertyTable?: { Properties?: Record<string, string>[] } }).PropertyTable?.Properties?.[0]
      : undefined;
    const synonyms = synonymResponse.ok
      ? (await synonymResponse.json() as { InformationList?: { Information?: { Synonym?: string[] }[] } }).InformationList?.Information?.[0]?.Synonym?.slice(0, 20) ?? []
      : [];
    const value: PubchemChemicalReference = {
      ingredient,
      source: "PubChem PUG REST",
      retrievedAt: new Date().toISOString(),
      cid,
      synonyms,
      molecularFormula: properties?.MolecularFormula,
      molecularWeight: properties?.MolecularWeight,
      iupacName: properties?.IUPACName,
      inchiKey: properties?.InChIKey,
      url: `https://pubchem.ncbi.nlm.nih.gov/compound/${cid}`,
    };
    chemicalCache.set(name, { at: Date.now(), value });
    return value;
  } catch {
    return null; // transient service failures are not cached as misses
  }
}
