/**
 * Rule-based decoding of one prescription line, as written ("T. Augmentin 625 1-0-1 x5d p/c").
 * No AI: the same input always gives the same answer, and every value records the words it came from.
 * This is MedCycle's own interpreter; the AI's reading is checked against it.
 */
import { scheduleFromPrescription, SLOT_TIMES } from "./prescriptions";

export type MedForm =
  "tablet" | "capsule" | "syrup" | "injection" | "drops" | "cream" | "gargle" | "inhaler" | "sachet" | "other";

export interface RuleField<T> {
  value: T;
  /** The words on the prescription this value was decoded from. */
  from: string;
  /** Plain-language explanation, e.g. "1-0-1 = morning and night". */
  why: string;
}

export interface RuleReading {
  form?: RuleField<MedForm>;
  strength?: RuleField<string>;
  frequency?: RuleField<string>;
  times?: RuleField<string[]>;
  units?: RuleField<number>;
  durationDays?: RuleField<number>;
  meal?: RuleField<"before food" | "after food" | "empty stomach" | "with food">;
  asNeeded?: RuleField<boolean>;
  /** The line with dosing, duration and meal words removed: what is left should be the medicine name. */
  nameText: string;
}

const FORM_WORDS: [RegExp, MedForm][] = [
  [/^(tab|tabs|tablet|tablets|tbs|tbl|tabl|ts|t)\.?$/i, "tablet"],
  [/^(cap|caps|capsule|capsules|c)\.?$/i, "capsule"],
  [/^(syp|syr|syrup|susp|suspension)\.?$/i, "syrup"],
  [/^(inj|injection)\.?$/i, "injection"],
  [/^(gtt|drops?|drp)\.?$/i, "drops"],
  [/^(oint|ointment|cream|crm|gel|lotion)\.?$/i, "cream"],
  [/^(gargle|garg|gar)\.?$/i, "gargle"],
  [/^(inh|inhaler|rotacap|puff|puffs|neb|nebs|nebulisation|nebulization|nebulise|nebulize|respules?)\.?$/i, "inhaler"],
  [/^(sachet|sach|pwd|powder)\.?$/i, "sachet"],
];

const FREQ: { re: RegExp; label: string; times: string[] | null; why: string }[] = [
  { re: /\b(sos|prn)\b/i, label: "SOS", times: [], why: "SOS = only when needed" },
  { re: /\bstat\b/i, label: "STAT", times: [], why: "STAT = one dose straight away, not a regular dose" },
  { re: /\b(qid|qds)\b/i, label: "QID", times: ["08:00", "12:00", "16:00", "21:00"], why: "QID = four times a day" },
  {
    re: /\b(tds|tid)\b/i,
    label: "TDS",
    times: [SLOT_TIMES.morning, SLOT_TIMES.afternoon, SLOT_TIMES.night],
    why: "TDS = three times a day",
  },
  { re: /\b(bd|bid)\b/i, label: "BD", times: [SLOT_TIMES.morning, SLOT_TIMES.night], why: "BD = twice a day" },
  { re: /\b(hs)\b/i, label: "HS", times: [SLOT_TIMES.bedtime], why: "HS = at bedtime" },
  { re: /\b(od|qd)\b/i, label: "OD", times: [SLOT_TIMES.morning], why: "OD = once a day" },
  { re: /\bnocte\b/i, label: "nocte", times: [SLOT_TIMES.bedtime], why: "nocte = at night" },
  { re: /\bmane\b/i, label: "mane", times: [SLOT_TIMES.morning], why: "mane = in the morning" },
  { re: /\bdaily\b/i, label: "daily", times: [SLOT_TIMES.morning], why: "daily = once a day" },
  {
    re: /\bonce (a|daily|per) ?day\b|\bonce daily\b/i,
    label: "once daily",
    times: [SLOT_TIMES.morning],
    why: "once a day",
  },
  {
    re: /\btwice (a|daily|per) ?day\b|\btwice daily\b/i,
    label: "twice daily",
    times: [SLOT_TIMES.morning, SLOT_TIMES.night],
    why: "twice a day",
  },
  {
    re: /\b(thrice|three times)\b/i,
    label: "thrice daily",
    times: [SLOT_TIMES.morning, SLOT_TIMES.afternoon, SLOT_TIMES.night],
    why: "three times a day",
  },
];

const DOSE_PATTERN =
  /(?<![\d.])(½|¼|1\/2|\d)\s*[-–—]\s*(½|¼|1\/2|\d)\s*[-–—]\s*(½|¼|1\/2|\d)(?:\s*[-–—]\s*(½|¼|1\/2|\d))?/;

const UNIT_DAYS: Record<string, number> = {
  d: 1,
  day: 1,
  days: 1,
  dys: 1,
  w: 7,
  wk: 7,
  wks: 7,
  week: 7,
  weeks: 7,
  m: 30,
  mo: 30,
  mon: 30,
  mth: 30,
  mths: 30,
  month: 30,
  months: 30,
};

/** Finds a duration: "x5d", "x 5 days", "for 1 week", "— 1mo", "5/7" (days), "2/52" (weeks), "1/12" (months). */
function duration(line: string): RuleField<number> | undefined {
  const frac = /(?:\bx\s*|×\s*|\bfor\s+)?\b(\d{1,2})\s*\/\s*(7|52|12)\b/i.exec(line);
  if (frac) {
    const n = Number(frac[1]);
    const mult = frac[2] === "7" ? 1 : frac[2] === "52" ? 7 : 30;
    const unit = frac[2] === "7" ? "days" : frac[2] === "52" ? "weeks" : "months";
    return { value: n * mult, from: frac[0], why: `${frac[0]} is doctors' notation for ${n} ${unit}` };
  }
  const m =
    /(?:\bx|×|\bfor|[-–—])\s*(\d{1,3})\s*(days?|dys|d|weeks?|wks?|wk|w|months?|mths?|mth|mon|mo|m)\b\.?/i.exec(line) ??
    /\b(\d{1,3})\s*(days?|dys|weeks?|wks?|wk|months?|mths?|mth|mo)\b\.?/i.exec(line);
  if (!m) return undefined;
  const n = Number(m[1]);
  const unit = m[2].toLowerCase();
  const days = n * (UNIT_DAYS[unit] ?? 1);
  const word = UNIT_DAYS[unit] === 30 ? "month" : UNIT_DAYS[unit] === 7 ? "week" : "day";
  return {
    value: days,
    from: m[0].trim(),
    why: `"${m[0].trim()}" = ${n} ${word}${n === 1 ? "" : "s"}${word === "day" ? "" : ` (${days} days)`}`,
  };
}

function fraction(s: string) {
  return s === "½" || s === "1/2" ? 0.5 : s === "¼" ? 0.25 : Number(s);
}

export function readLine(raw: string): RuleReading {
  // "1hs", "2bd": split a count from the frequency word stuck to it.
  const line = raw
    .replace(/\s+/g, " ")
    .trim()
    .replace(/(\d)(?=(od|bd|tds|tid|qid|hs|sos)\b)/gi, "$1 ");
  const out: RuleReading = { nameText: line };
  let rest = line;
  const consume = (text: string) => {
    rest = rest.replace(text, " ");
  };

  // Form: the first word is usually Tab / Cap / Syp…
  // "T-Minic", "C-Pink": a letter joined to the name is part of the brand, not "Tab"/"Cap".
  const first = /^\s*(\d+[).]\s*)?([A-Za-z]+\.?)(?![-\w])/.exec(line);
  if (first) {
    const hit = FORM_WORDS.find(([re]) => re.test(first[2]));
    if (hit) {
      out.form = { value: hit[1], from: first[2], why: `"${first[2]}" = ${hit[1]}` };
      consume(first[0]);
    }
  }
  if (!out.form) {
    for (const word of line.split(/\s+/)) {
      const hit = FORM_WORDS.find(([re]) => re.test(word) && word.length > 2);
      if (hit) {
        out.form = { value: hit[1], from: word, why: `"${word}" = ${hit[1]}` };
        break;
      }
    }
  }

  // Duration before strength, so "1mo" is never mistaken for "1 mg".
  const dur = duration(rest);
  if (dur) {
    out.durationDays = dur;
    consume(dur.from);
  }

  // Dosing pattern 1-0-1 / 1-1-1 / 0-0-1 / 1-1-1-1
  const pat = DOSE_PATTERN.exec(rest);
  if (pat) {
    const s = scheduleFromPrescription(pat[0]);
    const parts = pat
      .slice(1)
      .filter((p) => p !== undefined)
      .map(fraction);
    const names = parts.length === 4 ? ["morning", "noon", "evening", "bedtime"] : ["morning", "afternoon", "night"];
    const when = names.filter((_, i) => parts[i] > 0).join(", ") || "never";
    out.frequency = { value: pat[0].replace(/\s/g, ""), from: pat[0], why: `${pat[0].replace(/\s/g, "")} = ${when}` };
    out.times = { value: s.times, from: pat[0], why: `${pat[0].replace(/\s/g, "")} = ${when}` };
    if (s.units) out.units = { value: s.units, from: pat[0], why: `${s.units} per dose` };
    consume(pat[0]);
  } else {
    for (const f of FREQ) {
      const m = f.re.exec(rest);
      if (!m) continue;
      out.frequency = { value: f.label, from: m[0], why: f.why };
      if (f.times) out.times = { value: f.times, from: m[0], why: f.why };
      if (f.label === "SOS") out.asNeeded = { value: true, from: m[0], why: f.why };
      // "1 OD", "2 BD": units per dose written just before the frequency
      const units = new RegExp(`(?:^|\\s)(½|1/2|\\d)\\s*(?:tab\\w*|cap\\w*)?\\s*${m[0]}\\b`, "i").exec(rest);
      if (units) out.units = { value: fraction(units[1]), from: units[0].trim(), why: `${units[1]} per dose` };
      consume(units ? units[0] : m[0]);
      // HS together with OD/BD etc: bedtime wins only when it's the sole frequency word
      break;
    }
  }

  // Meal timing
  const meal: [RegExp, NonNullable<RuleReading["meal"]>["value"], string][] = [
    [/\b(a\/c|ac|before (food|meals?|breakfast|lunch|dinner)|bf)\b/i, "before food", "AC = before food"],
    [/\b(p\/c|pc|after (food|meals?|breakfast|lunch|dinner))\b/i, "after food", "PC = after food"],
    [/\b(empty stomach|e\/s)\b/i, "empty stomach", "on an empty stomach"],
    [/\b(with (food|meals?))\b/i, "with food", "with food"],
  ];
  for (const [re, value, why] of meal) {
    const m = re.exec(rest);
    if (m) {
      out.meal = { value, from: m[0], why };
      consume(m[0]);
      break;
    }
  }

  // Strength: 500mg, 625, 0.5 g, 10 mcg, 2% — only with a unit, or a bare number right after the name.
  const str = /(\d+(?:\.\d+)?)\s*(mg|mcg|µg|g|gm|ml|iu|%)(?![a-z])/i.exec(rest);
  if (str) {
    out.strength = { value: `${str[1]} ${str[2].toLowerCase()}`, from: str[0], why: `"${str[0]}" is the strength` };
    consume(str[0]);
  }

  out.nameText = rest
    .replace(/\([^)]*\)/g, " ") // notes like "(if fever > 100F)"
    .replace(/\b(if|when|for)\b.*$/i, " ")
    .replace(/^\s*\d+[).]\s*/, "")
    .replace(/[(),]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return out;
}
