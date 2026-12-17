import { Type, type Schema } from "@google/genai";
import { errorMessage, generate, getGemini, missingKeyResponse } from "@/lib/gemini";
import { ingredientsOf, matchMedicine } from "@/lib/meddb";
import { pubchemUses } from "@/lib/pubchem";
import { PICTS, PURPOSES, planFor, type AiUse, type Research } from "@/lib/reuse";

/**
 * Research other household uses for a medicine the student no longer needs.
 * Evidence: PubChem "Uses". Interpretation: Gemini, restricted to cleaning / garden / household.
 * Safety: the verified rules decide first (blocked classes are never researched), and every AI
 * suggestion is filtered again on the server (no ingestion, people, animals, pests, drinking water).
 */

const SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    summary: {
      type: Type.STRING,
      description: "One plain sentence for a student: what, if anything, this can be used for at home. Max 25 words.",
    },
    uses: {
      type: Type.ARRAY,
      description: "0 to 2 uses. An empty list is the right answer when nothing is practical and safe.",
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: "Short, e.g. 'Mild abrasive for cleaning steel'" },
          purpose: { type: Type.STRING, enum: PURPOSES },
          steps: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                pict: { type: Type.STRING, enum: PICTS },
                text: { type: Type.STRING, description: "One short instruction, max 14 words" },
              },
              required: ["pict", "text"],
            },
          },
          cautions: { type: Type.ARRAY, items: { type: Type.STRING } },
          evidence: {
            type: Type.ARRAY,
            description: "Numbers of the evidence lines that support this use",
            items: { type: Type.INTEGER },
          },
        },
        required: ["title", "purpose", "steps", "cautions", "evidence"],
      },
    },
  },
  required: ["summary", "uses"],
};

// Checked against each suggestion's title and steps (not its cautions, which may rightly mention children or pets).
const UNSAFE =
  /\b(drink|swallow|eat|ingest|oral|mouth|give (it )?to|feed|baby|livestock|fish tank|pesticide|insecticide|repel|rodent|rats?|snakes?|inject|wound|skin|eyes?|drinking water|purif|dose|treat (a|an|the)? ?(person|patient|fever|pain))\b/i;

// Answers from a full (non-lite) model are reused for the same ingredients, so results stay consistent.
const g = globalThis as unknown as { __reuseResearchV2?: Map<string, Research> };
const answers = (g.__reuseResearchV2 ??= new Map());

const REVIEW_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    verdicts: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          index: { type: Type.INTEGER },
          keep: { type: Type.BOOLEAN },
          reason: { type: Type.STRING, description: "One short sentence" },
        },
        required: ["index", "keep", "reason"],
      },
    },
  },
  required: ["verdicts"],
};

/**
 * Second opinion on each suggestion, asked as a sceptical reviewer: would it damage anything, does it
 * actually work with the amount in a pack, and is it better than soap, water or what's already at home?
 * Anything that fails is dropped. If the review itself fails, nothing is kept (safe default).
 */
async function review(
  ai: NonNullable<ReturnType<typeof getGemini>>,
  name: string,
  ingredients: string[],
  uses: AiUse[],
) {
  if (!uses.length) return uses;
  try {
    const res = await generate(
      ai,
      {
        contents: `You are a sceptical home-chemistry reviewer. A student has "${name}" (${ingredients.join(", ")}) as sold in a pharmacy pack. Someone suggested these household uses:
${uses.map((u, i) => `[${i}] ${u.title}: ${u.steps.map((s) => s.text).join(" ")}`).join("\n")}

For each, keep it only if ALL are true:
- It works with the amount in a normal pack, despite fillers, sugar coating, colours or flavours.
- It won't damage the thing it's used on (e.g. a hygroscopic liquid causing rust, a dye staining, an acid etching stone).
- It is clearly better than plain soap, water or common kitchen items for that job.
- A student could do it safely in a hostel room.
Be strict: when in doubt, drop it.`,
        config: { responseMimeType: "application/json", responseSchema: REVIEW_SCHEMA, temperature: 0 },
      },
      15_000,
    );
    const verdicts =
      (JSON.parse(res.text ?? "{}") as { verdicts?: { index: number; keep: boolean; reason: string }[] }).verdicts ??
      [];
    const dropped = verdicts.filter((v) => !v.keep);
    if (dropped.length)
      console.info(
        `[reuse-research] review dropped for ${name}: ${dropped.map((v) => `${uses[v.index]?.title} (${v.reason})`).join(" | ")}`,
      );
    return uses.filter((_, i) => verdicts.some((v) => v.index === i && v.keep));
  } catch {
    return [];
  }
}

export async function POST(req: Request) {
  const body = (await req.json()) as {
    name: string;
    form?: string;
    category?: string;
    ingredients?: { name: string; mg?: number }[];
  };
  if (!body.name) return Response.json({ error: "Medicine name missing." }, { status: 400 });

  // Logged by brand name only: look its ingredients up in the medicine database, so the rules and
  // PubChem see what is actually in it (e.g. "Brufen" → ibuprofen, which is then ruled out).
  let resolved: Research["ingredients"];
  if (!body.ingredients?.length) {
    const match = matchMedicine(body.name, undefined, body.form);
    if ((match.status === "exact" || match.status === "likely") && match.best?.composition.length) {
      resolved = ingredientsOf(match.best);
      body.ingredients = resolved;
    }
  }
  const withIngredients = (r: Research) => (resolved ? { ...r, ingredients: resolved } : r);

  const plan = planFor(body);
  const allowed = plan.researchable;
  if (!allowed.length) {
    return Response.json({
      research: withIngredients({
        at: Date.now(),
        status: "done",
        uses: [],
        summary: plan.note ?? "No safe home use.",
      }),
    });
  }

  const ingredients = (body.ingredients?.length ? body.ingredients.map((i) => i.name) : [body.name]).slice(0, 4);
  const key =
    ingredients
      .map((i) => i.toLowerCase().trim())
      .sort()
      .join("+") +
    "|" +
    allowed.join(",") +
    "|" +
    (body.form ?? "");
  const known = answers.get(key);
  if (known) return Response.json({ research: withIngredients({ ...known, at: Date.now() }) });
  const evidence = (await Promise.all(ingredients.map(pubchemUses))).filter((e): e is NonNullable<typeof e> =>
    Boolean(e?.uses.length),
  );
  if (!evidence.length) {
    return Response.json({
      research: withIngredients({
        at: Date.now(),
        status: "done",
        uses: [],
        summary: body.ingredients?.length
          ? "PubChem lists no household uses for its ingredients, so return it."
          : "Its ingredients aren't known, so it can't be researched. Add them on the Medicines page, or return it.",
      }),
    });
  }

  const lines: { ingredient: string; quote: string; url: string }[] = [];
  for (const e of evidence) for (const u of e.uses) lines.push({ ingredient: e.ingredient, quote: u, url: e.url });
  const numbered = lines.map((l, i) => `[${i + 1}] (${l.ingredient}) ${l.quote}`).join("\n");

  const ai = getGemini();
  if (!ai) return missingKeyResponse();
  try {
    const res = await generate(
      ai,
      {
        contents: `A college student in India has a medicine they no longer need: "${body.name}"${body.form ? ` (${body.form})` : ""}, ingredients: ${ingredients.join(", ")}.
Below is evidence from PubChem about what these chemicals are used for. Decide whether the student could realistically and safely use THIS PRODUCT (tablets/syrup/cream as packaged, small amounts) for a ${allowed.join(", ")} purpose.${plan.limits.length ? `\nAlready ruled out: ${plan.limits.map((l) => l.reason).join(" ")}` : ""}${plan.uses.length ? `\nAlready known (don't repeat): ${plan.uses.map((u) => u.title).join("; ")}.` : ""}

Strict rules:
- Only uses directly supported by an evidence line. Cite the line numbers.
- Only purpose ${allowed.join(", ")}. A danger to children or pets is a storage warning, not a reason to reject an otherwise good use. Nothing swallowed, nothing on skin, eyes or wounds, nothing for people or animals, no pesticides or pest control, no drinking-water treatment, no medical use.
- Industrial uses (dyes, manufacturing, tanning, lab reagent) don't count: a student can't do them with a strip of tablets.
- Be realistic about tiny amounts and fillers in tablets. If the benefit would be negligible, return no uses.
- An empty list is the correct, expected answer for most medicines.
- Steps: 2 to 4, each one short instruction with the closest picture.

Evidence:
${numbered}`,
        config: { responseMimeType: "application/json", responseSchema: SCHEMA, temperature: 0 },
      },
      15_000, // backups answer in a few seconds; a model that takes longer is stuck
    );
    const parsed = JSON.parse(res.text ?? "{}") as {
      summary?: string;
      uses?: (Omit<AiUse, "evidence"> & { evidence: number[] })[];
    };
    const candidates: AiUse[] = (parsed.uses ?? [])
      .filter((u) => allowed.includes(u.purpose))
      .filter((u) => !UNSAFE.test([u.title, ...u.steps.map((s) => s.text)].join(" ")))
      .map((u) => ({
        ...u,
        steps: u.steps.slice(0, 4).filter((s) => PICTS.includes(s.pict)),
        cautions: u.cautions.slice(0, 3),
        evidence: [...new Set(u.evidence)]
          .map((n) => lines[n - 1])
          .filter(Boolean)
          .slice(0, 3),
      }))
      .filter((u) => u.evidence.length > 0 && u.steps.length > 0)
      .slice(0, 2);
    const uses = await review(ai, body.name, ingredients, candidates);
    const summary = uses.length
      ? (parsed.summary ?? "")
      : "No practical, safe household use found for this medicine. Return it.";
    const proposed = parsed.uses ?? [];
    if (proposed.length !== uses.length)
      console.info(
        `[reuse-research] ${body.name}: kept ${uses.length} of ${proposed.length}; removed: ${proposed
          .filter((u) => !uses.some((k) => k.title === u.title))
          .map((u) => u.title)
          .join(" | ")}`,
      );
    const research: Research = { at: Date.now(), status: "done", uses, summary, model: res.modelVersion };
    if (res.modelVersion && !/lite/i.test(res.modelVersion)) answers.set(key, research);
    return Response.json({ research: withIngredients(research), proposed: proposed.length });
  } catch (err) {
    return Response.json(
      {
        research: {
          at: Date.now(),
          status: "error",
          uses: [],
          summary: "",
          error: errorMessage(err),
        } satisfies Research,
      },
      { status: 502 },
    );
  }
}
