/**
 * Parses GS1 barcodes (the DataMatrix / GS1-128 codes on many Indian medicine packs).
 * Handles both human-readable "(01)...(17)..." and raw scans where variable-length
 * fields end with the FNC1 group separator (ASCII 29).
 */
export interface Gs1Data {
  gtin?: string;
  expiry?: string;
  batch?: string;
  serial?: string;
}

const FIXED: Record<string, number> = { "01": 14, "11": 6, "17": 6 };
const VARIABLE = new Set(["10", "21"]);

function yymmddToIso(v: string) {
  const yy = +v.slice(0, 2);
  const mm = +v.slice(2, 4);
  let dd = +v.slice(4, 6);
  const year = 2000 + yy;
  // GS1: day "00" means end of month.
  if (dd === 0) dd = new Date(year, mm, 0).getDate();
  return `${year}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}`;
}

export function parseGs1(raw: string): Gs1Data | null {
  let s = raw.replace(/^\]d2|^\]C1|^\]Q3/, "");
  const out: Gs1Data = {};

  if (s.includes("(")) {
    for (const m of s.matchAll(/\((\d{2})\)([^(]+)/g)) assign(out, m[1], m[2].trim());
  } else {
    const GS = String.fromCharCode(29);
    let guard = 0;
    while (s.length >= 2 && guard++ < 10) {
      const ai = s.slice(0, 2);
      if (FIXED[ai]) {
        assign(out, ai, s.slice(2, 2 + FIXED[ai]));
        s = s.slice(2 + FIXED[ai]);
      } else if (VARIABLE.has(ai)) {
        const end = s.indexOf(GS, 2);
        assign(out, ai, end === -1 ? s.slice(2) : s.slice(2, end));
        s = end === -1 ? "" : s.slice(end + 1);
      } else break;
    }
  }
  return out.gtin || out.expiry || out.batch ? out : null;
}

function assign(out: Gs1Data, ai: string, value: string) {
  if (ai === "01") out.gtin = value;
  else if (ai === "17" && /^\d{6}$/.test(value)) out.expiry = yymmddToIso(value);
  else if (ai === "10") out.batch = value;
  else if (ai === "21") out.serial = value;
}
