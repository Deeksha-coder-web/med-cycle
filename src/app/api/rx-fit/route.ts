import { Type, type Schema } from "@google/genai";
import { errorMessage, generate, getGemini, missingKeyResponse } from "@/lib/gemini";

/**
 * Does each medicine make sense for the diagnosis? MedCycle sends the evidence it has
 * (ingredients and "used for" from the medicine database) and Gemini judges the fit.
 * Advisory only: doctors often add medicines for side effects, prevention or other conditions.
 */

const SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    medicines: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          index: { type: Type.INTEGER },
          verdict: {
            type: Type.STRING,
            enum: ["treats", "supports", "unclear", "unusual"],
            description:
              "treats = directly treats the diagnosis or its symptoms; supports = common add-on (stomach protection, vitamins, probiotic with antibiotic, symptom relief); unclear = not enough information (unknown medicine or no diagnosis); unusual = no plausible link, worth asking the doctor",
          },
          reason: {
            type: Type.STRING,
            description: "One plain sentence, max 22 words, for a student. Name what the medicine does.",
          },
        },
        required: ["index", "verdict", "reason"],
      },
    },
  },
  required: ["medicines"],
};

interface In {
  diagnosis?: string;
  complaints?: string;
  medicines: { name: string; ingredients?: string; use?: string; dosing?: string }[];
}

export async function POST(req: Request) {
  const ai = getGemini();
  if (!ai) return missingKeyResponse();
  const body = (await req.json()) as In;
  if (!body.medicines?.length) return Response.json({ error: "No medicines to check." }, { status: 400 });

  const list = body.medicines
    .slice(0, 15)
    .map(
      (m, i) =>
        `${i}. ${m.name.slice(0, 80)}` +
        (m.ingredients ? ` | contains: ${m.ingredients.slice(0, 160)}` : " | ingredients unknown") +
        (m.use ? ` | database says: ${m.use.slice(0, 220)}` : "") +
        (m.dosing ? ` | dosing: ${m.dosing.slice(0, 60)}` : ""),
    )
    .join("\n");

  try {
    const res = await generate(
      ai,
      {
        contents: `You are a careful pharmacist in India checking that a prescription is internally consistent, to help a student understand it. You are NOT second-guessing the doctor.
Diagnosis written on the prescription: ${body.diagnosis?.slice(0, 200) || "not written"}
${body.complaints ? `Complaints: ${body.complaints.slice(0, 200)}\n` : ""}Medicines (with evidence from MedCycle's medicine database where available):
${list}

For each medicine, say whether it fits the diagnosis. Remember common Indian prescribing: a PPI (pantoprazole, rabeprazole, omeprazole) with antibiotics or painkillers protects the stomach (supports); vitamins, iron, calcium and probiotics are common add-ons (supports); paracetamol for fever or pain (treats or supports). Use "unusual" only when there is genuinely no plausible link. If the ingredients are unknown, use "unclear" and say the name wasn't recognised. Prefer the database evidence over your own memory when they differ.`,
        config: { responseMimeType: "application/json", responseSchema: SCHEMA, temperature: 0 },
      },
      15_000,
    );
    return Response.json(JSON.parse(res.text ?? "{}"));
  } catch (err) {
    return Response.json({ error: errorMessage(err) }, { status: 502 });
  }
}
