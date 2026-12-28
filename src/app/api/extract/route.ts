import { Type, type Schema } from "@google/genai";
import { errorMessage, generate, getGemini, missingKeyResponse } from "@/lib/gemini";
import { identifyForeignBrands } from "@/lib/foreignbrands";
import { analyseItem } from "@/lib/rxanalyse";
import type { PrescriptionData } from "@/lib/types";

const PRESCRIPTION_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    doctorName: { type: Type.STRING },
    clinic: { type: Type.STRING },
    date: { type: Type.STRING, description: "Prescription date as YYYY-MM-DD if readable" },
    patientName: { type: Type.STRING },
    diagnosis: { type: Type.STRING },
    medicines: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          raw: {
            type: Type.STRING,
            description:
              'The whole line for this medicine copied exactly as handwritten, character for character, keeping every abbreviation, number and symbol (e.g. "Ts Aliz (4mg) 1hs", "T. Augmtn 625 1-0-1 x5d p/c"). Do not expand, correct or reorder anything.',
          },
          name: { type: Type.STRING, description: "Medicine or brand name as written" },
          strength: { type: Type.STRING, description: "e.g. 500 mg" },
          form: { type: Type.STRING, description: "tablet, capsule, syrup, drops, cream, inhaler, injection" },
          dosage: { type: Type.STRING, description: "Amount per dose, e.g. 1 tablet, 5 ml" },
          frequency: { type: Type.STRING, description: "As written, e.g. 1-0-1, BD, TDS, SOS" },
          timesPerDay: { type: Type.INTEGER, description: "0 if only as needed (SOS)" },
          durationDays: { type: Type.INTEGER },
          instructions: { type: Type.STRING, description: "e.g. after food, at bedtime" },
        },
        required: ["name", "raw"],
      },
    },
    advice: { type: Type.STRING, description: "Other advice written by the doctor" },
    unreadable: { type: Type.STRING, description: "Anything you could not read confidently" },
  },
  required: ["medicines"],
};

const PACK_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    name: { type: Type.STRING, description: "Brand name printed on the pack" },
    strength: { type: Type.STRING },
    form: { type: Type.STRING, description: "tablet, capsule, syrup, drops, cream, inhaler, injection" },
    manufacturer: { type: Type.STRING },
    batch: { type: Type.STRING },
    expiry: { type: Type.STRING, description: "Expiry exactly as printed, e.g. 08/2027 or EXP AUG 2027" },
    category: {
      type: Type.STRING,
      description: "One of: general, antibiotic, painkiller, chronic, controlled, supplement, other",
    },
    ingredients: {
      type: Type.ARRAY,
      description: "Active ingredients printed on the pack (composition), generic names in lowercase",
      items: {
        type: Type.OBJECT,
        properties: { name: { type: Type.STRING }, mg: { type: Type.NUMBER, description: "mg per unit" } },
        required: ["name"],
      },
    },
  },
};

const PROMPTS = {
  prescription: `Read this medical prescription (it may be handwritten, typical of Indian clinics).
For every medicine, first copy its whole line exactly as written into "raw" (this is checked by other software, so do not tidy it), then extract dose, frequency and duration.
In "raw", keep durations exactly as written, including doctors' fractions: "5/7" (5 days), "1/52" (1 week), "1/12" (1 month). Never rewrite them as "5d".
A number followed by "mo", "m", "wk" or "d" is a duration (1mo = 1 month), not a strength. Expand common shorthand:
1-0-1 = twice a day (morning & night), 1-1-1 / TDS = three times, QDS = four times, BD = twice, OD / daily = once, HS / nocte = at bedtime, SOS / PRN = only when needed (timesPerDay 0), STAT = one dose straight away (timesPerDay 0), AC = before food, PC = after food, "c" with a bar = with.
List only medicines. Skip tests, procedures, plans, diagnoses, advice and notes (e.g. "Plan: FESS", "Temp chart", "CBC").
Do not guess: if a word is unclear, give your best reading and list it in "unreadable".
If the image is not a prescription, return an empty medicines list and explain in "unreadable".`,
  pack: `Read this photo of a medicine strip, box or bottle. Extract the details printed on it.
Report expiry exactly as printed. Read the composition ("Each tablet contains…") into ingredients.
If the photo is not a medicine pack, return empty fields.`,
};

export async function POST(req: Request) {
  const ai = getGemini();
  if (!ai) return missingKeyResponse();

  const { mode, image } = (await req.json()) as {
    mode: "prescription" | "pack";
    image: string;
  };
  const match = /^data:(image\/[\w+.-]+);base64,(.+)$/.exec(image ?? "");
  if (!match || !(mode in PROMPTS)) {
    return Response.json({ error: "Send a photo (JPEG or PNG)." }, { status: 400 });
  }

  try {
    const res = await generate(
      ai,
      {
        contents: [
          {
            role: "user",
            parts: [{ inlineData: { mimeType: match[1], data: match[2] } }, { text: PROMPTS[mode] }],
          },
        ],
        config: {
          responseMimeType: "application/json",
          responseSchema: mode === "prescription" ? PRESCRIPTION_SCHEMA : PACK_SCHEMA,
          temperature: 0, // as repeatable as possible: same photo, same reading
        },
      },
      mode === "pack" ? 10_000 : 25_000, // printed packs are quick to read; handwriting needs longer
    );
    const data = JSON.parse(res.text ?? "{}");
    if (mode !== "prescription") return Response.json({ data });
    // MedCycle's own checking step: rules + medicine database, per medicine.
    const analysis = ((data as PrescriptionData).medicines ?? []).map(analyseItem);
    const written = ((data as PrescriptionData).medicines ?? []).map((m) => m.name ?? "");
    await identifyForeignBrands(ai, analysis, written); // brands sold outside India
    return Response.json({ data, analysis, model: res.modelVersion });
  } catch (err) {
    return Response.json({ error: errorMessage(err) }, { status: 502 });
  }
}
