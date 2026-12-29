import { Type, type Schema } from "@google/genai";
import { identifyForeignBrands } from "@/lib/foreignbrands";
import { errorMessage, generate, getGemini, missingKeyResponse } from "@/lib/gemini";
import { analyseItem } from "@/lib/rxanalyse";
import { getPrescriptionVisionProvider } from "@/lib/prescriptionAiProvider";
import { safeParseModelJson } from "@/lib/prescriptionResponse";
import { matchPackMedicine } from "@/lib/medicineMatching";
import { pubchemChemicalReference } from "@/lib/pubchem";
import { normaliseExpiry } from "@/lib/utils";

const PACK_SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    name: { type: Type.STRING, description: "Brand name printed on the pack, or empty if unclear" },
    genericName: { type: Type.STRING, description: "Generic name only when visibly printed; otherwise empty" },
    strength: { type: Type.STRING },
    form: { type: Type.STRING, description: "Dosage form exactly as printed" },
    manufacturer: { type: Type.STRING },
    batch: { type: Type.STRING },
    manufacturingDate: { type: Type.STRING, description: "Manufacturing date exactly as printed or empty" },
    expiry: { type: Type.STRING, description: "Expiry exactly as printed, e.g. 08/2027; empty if unclear" },
    expiryConfidence: { type: Type.STRING, enum: ["high", "medium", "low", "not-assessed"], description: "Visual self-assessment only, not calibrated" },
    compositionAsPrinted: { type: Type.STRING, description: "Composition panel text verbatim, or empty if unreadable" },
    transcription: { type: Type.STRING, description: "Other relevant printed text, verbatim, without filling missing words" },
  },
  required: ["name", "genericName", "strength", "form", "manufacturer", "batch", "manufacturingDate", "expiry", "expiryConfidence", "compositionAsPrinted", "transcription"],
};

const packPrompt = (ocrText: string) => `Transcribe visible text from this medicine package into the requested JSON fields. This is transcription, not medicine identification.
Never infer or complete an unreadable brand, ingredient, strength, manufacturer, batch or date. Leave unclear fields empty. Do not identify active ingredients unless their names are explicitly visible in the composition panel; preserve that panel as compositionAsPrinted. Do not infer formulation from the shape of packaging. expiryConfidence is only a visual self-assessment and is not calibrated.
The following local OCR is a comparison aid, not ground truth. If it conflicts with the image or your reading, leave the affected field empty and explain both readings briefly in transcription:
<local_ocr>${ocrText.slice(0, 16000)}</local_ocr>
If the image is not a medicine package, return empty fields.`;

const MODES = new Set(["prescription", "pack"]);
const MAX_IMAGE_BASE64_LENGTH = 15_000_000;
const IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Send a valid JSON request with a photo." }, { status: 400 });
  }
  const request = body as { mode?: unknown; image?: unknown; consent?: unknown; ocrText?: unknown; provider?: unknown };
  const mode = request?.mode;
  const image = request?.image;
  if (typeof mode !== "string" || !MODES.has(mode) || typeof image !== "string")
    return Response.json({ error: "Choose prescription or pack mode and send a photo." }, { status: 400 });
  if (mode === "prescription" && request.consent !== true)
    return Response.json({ error: "Consent is required before sending a prescription image to Google Gemini." }, { status: 400 });

  const match = /^data:(image\/[\w+.-]+);base64,([A-Za-z0-9+/]+={0,2})$/.exec(image);
  if (!match || !IMAGE_MIME_TYPES.has(match[1]) || match[2].length > MAX_IMAGE_BASE64_LENGTH)
    return Response.json({ error: "Send a JPEG, PNG or WebP photo smaller than 11 MB." }, { status: 400 });

  try {
    if (mode === "prescription") {
      const provider = getPrescriptionVisionProvider(request.provider === "gemini" ? "gemini" : undefined);
      const result = await provider.transcribe(match[1], match[2]);
      // MedCycle's own checking step: rules + medicine database, per medicine.
      const analysis = result.data.medicines.map(analyseItem);
      const gemini = getGemini();
      // Brands sold outside India. Optional, so a busy AI service may not hold up the result.
      if (gemini) await Promise.race([
        identifyForeignBrands(gemini, analysis, result.data.medicines.map((medicine) => medicine.name)),
        new Promise((resolve) => setTimeout(resolve, 8_000)),
      ]);
      return Response.json({ ...result, analysis, provider: provider.id });
    }
    const ai = getGemini();
    if (!ai) return missingKeyResponse();
    const response = await generate(ai, {
      contents: [{ role: "user", parts: [{ inlineData: { mimeType: match[1], data: match[2] } }, { text: packPrompt(typeof request.ocrText === "string" ? request.ocrText : "") }] }],
      config: { responseMimeType: "application/json", responseSchema: PACK_SCHEMA, temperature: 0 },
    }, 25_000);
    const extracted = safeParseModelJson(response.text ?? "{}") as Record<string, unknown>;
    const rawExpiry = typeof extracted.expiry === "string" ? extracted.expiry.trim() : "";
    const normalizedExpiry = normaliseExpiry(rawExpiry);
    const data: Record<string, unknown> = {
      ...extracted,
      brandName: typeof extracted.name === "string" ? extracted.name : "",
      name: typeof extracted.name === "string" ? extracted.name : "",
      genericName: typeof extracted.genericName === "string" ? extracted.genericName : "",
      strength: typeof extracted.strength === "string" ? extracted.strength : "",
      form: typeof extracted.form === "string" ? extracted.form : "",
      manufacturer: typeof extracted.manufacturer === "string" ? extracted.manufacturer : "",
      batch: typeof extracted.batch === "string" ? extracted.batch : "",
      expiryAsRead: rawExpiry,
      expiry: normalizedExpiry,
      expiryStatus: !rawExpiry ? "unreadable" : normalizedExpiry ? "needs-confirmation" : "invalid",
      ingredients: [],
      excipients: { status: "unknown", names: [] },
      ocrText: typeof request.ocrText === "string" ? request.ocrText.slice(0, 16000) : "",
      packagingMaterial: "unknown",
    };
    const databaseMatch = matchPackMedicine({
      name: String(data.name), genericName: String(data.genericName), strength: String(data.strength),
      form: String(data.form), manufacturer: String(data.manufacturer),
    });
    const chemicalReferences: NonNullable<Awaited<ReturnType<typeof pubchemChemicalReference>>>[] = [];
    if (databaseMatch.status === "verified-database-match") {
      const candidate = databaseMatch.candidates?.[0];
      if (candidate) {
        const ingredients = candidate.composition.map((item) => ({ name: item.name, mg: Number(item.strength.match(/\d+(?:\.\d+)?/)?.[0]) || undefined }));
        data.ingredients = ingredients;
        const references = await Promise.all(ingredients.map((ingredient) => pubchemChemicalReference(ingredient.name)));
        chemicalReferences.push(...references.filter((reference): reference is NonNullable<typeof reference> => Boolean(reference)));
      }
    }
    const retrievedAt = new Date().toISOString();
    data.databaseMatch = databaseMatch;
    data.chemicalReferences = chemicalReferences.map((value) => ({
      ingredient: value.ingredient, source: value.source, retrievedAt: value.retrievedAt, cid: value.cid,
      synonyms: value.synonyms, molecularFormula: value.molecularFormula, molecularWeight: value.molecularWeight,
      iupacName: value.iupacName, inchiKey: value.inchiKey, url: value.url,
    }));
    data.sourceReferences = [
      { label: "Local Indian medicine catalogue (MIT dataset)", url: "https://github.com/junioralive/Indian-Medicine-Dataset", retrievedAt: databaseMatch.retrievedAt, role: "Candidate matching; not an official registry" },
      ...chemicalReferences.map((value) => ({ label: "PubChem PUG REST", url: value.url, retrievedAt: value.retrievedAt, role: "Chemical reference properties; not formulation or reuse approval" })),
      { label: "CDSCO new drugs approved", url: "https://cdscoonline.gov.in/CDSCO/soam/drug_data.jsp", retrievedAt, role: "Regulatory reference only; not a complete medicine catalogue" },
      { label: "ABDM Drug Registry", url: "https://drugregistry.abdm.gov.in/dr/v3", retrievedAt, role: "Official portal; current API contract/access not configured" },
      { label: "NRCeS Common Drug Codes for India", url: "https://www.nrces.in/services/national-releases", retrievedAt, role: "Catalogue release and package licence reference" },
    ];
    return Response.json({ data, model: response.modelVersion });
  } catch (error) {
    return Response.json({ error: errorMessage(error) }, { status: 502 });
  }
}
