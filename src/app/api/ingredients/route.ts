import { Type, type Schema } from "@google/genai";
import { errorMessage, generate, getGemini, missingKeyResponse } from "@/lib/gemini";

const SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    known: { type: Type.BOOLEAN, description: "False if you don't recognise this medicine" },
    ingredients: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING, description: "Generic name in lowercase, e.g. paracetamol" },
          mg: { type: Type.NUMBER, description: "mg per tablet/capsule, if known" },
        },
        required: ["name"],
      },
    },
  },
  required: ["known", "ingredients"],
};

/** Looks up the active ingredients of a brand not in the built-in list. */
export async function POST(req: Request) {
  const ai = getGemini();
  if (!ai) return missingKeyResponse();
  const { name, strength } = (await req.json()) as { name?: string; strength?: string };
  if (!name?.trim()) return Response.json({ error: "Enter a medicine name." }, { status: 400 });
  try {
    const res = await generate(ai, {
      contents: `List the active ingredients (generic names, lowercase) and mg per unit of this medicine sold in India: "${name.slice(0, 80)}"${strength ? ` (${strength.slice(0, 30)})` : ""}. If it is a combination, list every ingredient. If you are not confident what it is, set known to false and return an empty list. Do not guess.`,
      config: { responseMimeType: "application/json", responseSchema: SCHEMA, temperature: 0 },
    });
    return Response.json(JSON.parse(res.text ?? "{}"));
  } catch (err) {
    return Response.json({ error: errorMessage(err) }, { status: 502 });
  }
}
