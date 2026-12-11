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

const g = globalThis as unknown as { __pubchemV2?: Map<string, PubchemUses | null> };
const cache = (g.__pubchemV2 ??= new Map());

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
