import "server-only";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { Type, type Schema } from "@google/genai";
import { generate, getGemini } from "./gemini";
import type { RxReading } from "./types";

/**
 * Reads the parts of a prescription a certificate needs: the doctor (name, registration number,
 * contact printed on the letterhead), the patient, the date and the diagnosis.
 */
const SCHEMA: Schema = {
  type: Type.OBJECT,
  properties: {
    isPrescription: { type: Type.BOOLEAN, description: "true only if this is a doctor's prescription or clinic note" },
    doctorName: { type: Type.STRING },
    reg: {
      type: Type.STRING,
      description:
        "Doctor's medical registration number exactly as printed (e.g. KMC 12345, Reg. No. 54321). Empty if none.",
    },
    clinic: { type: Type.STRING, description: "Clinic or hospital name" },
    email: { type: Type.STRING, description: "Email address printed on it, exactly. Empty if none." },
    phone: {
      type: Type.STRING,
      description: "The doctor's or clinic's phone/mobile number printed on it, exactly. Empty if none.",
    },
    date: {
      type: Type.STRING,
      description: "Date of the prescription as YYYY-MM-DD. Indian dates are day/month/year. Empty if unreadable.",
    },
    patientName: { type: Type.STRING, description: "Patient's name as written" },
    diagnosis: { type: Type.STRING, description: "Diagnosis or complaint written by the doctor, if any" },
  },
  required: ["isPrescription"],
};

const g = globalThis as unknown as { __rxCertV2?: Map<string, { reading: RxReading; model?: string }> };
const cache = (g.__rxCertV2 ??= new Map());

export function parseImage(dataUrl: unknown) {
  const m = typeof dataUrl === "string" ? /^data:(image\/(jpeg|png|webp));base64,(.+)$/.exec(dataUrl) : null;
  if (!m) return null;
  const bytes = Buffer.from(m[3], "base64");
  if (bytes.length > 6_000_000) return null;
  return {
    mime: m[1],
    ext: m[2] === "jpeg" ? "jpg" : m[2],
    base64: m[3],
    bytes,
    hash: createHash("sha256").update(bytes).digest("hex"),
  };
}

const clean = (s: unknown, n = 120) => (typeof s === "string" && s.trim() ? s.trim().slice(0, n) : undefined);

/** Normalise an Indian mobile number for WhatsApp; undefined if it isn't one. */
function mobile(s?: string) {
  const d = (s ?? "").replace(/[^\d+]/g, "");
  const m = /^(?:\+?91|0)?([6-9]\d{9})$/.exec(d);
  return m ? `+91${m[1]}` : undefined;
}

export async function readRx(
  img: NonNullable<ReturnType<typeof parseImage>>,
): Promise<{ reading: RxReading; model?: string }> {
  const known = cache.get(img.hash);
  if (known) return known;
  const ai = getGemini();
  if (!ai) throw new Error("The AI isn't set up (no Gemini key), so the prescription can't be read.");
  const res = await generate(
    ai,
    {
      contents: [
        {
          role: "user",
          parts: [
            { inlineData: { mimeType: img.mime, data: img.base64 } },
            {
              text: "Read this prescription (often handwritten, from an Indian clinic) for a sick-leave request. Copy names, the registration number, email and phone exactly as printed. Do not guess anything that isn't there: leave it empty.",
            },
          ],
        },
      ],
      config: { responseMimeType: "application/json", responseSchema: SCHEMA, temperature: 0 },
    },
    25_000,
  );
  const j = JSON.parse(res.text ?? "{}") as Record<string, unknown>;
  const email = clean(j.email);
  const reading: RxReading = {
    isPrescription: j.isPrescription === true,
    doctorName: clean(j.doctorName, 80),
    // "KMC Reg. No. 99887" → "KMC 99887" (the certificate adds "Reg. No." itself)
    reg:
      clean(j.reg, 40)
        ?.replace(/\b(reg(istration)?|regd)\.?\s*(no|number)?\.?\s*[:.-]?\s*/gi, "")
        .replace(/\s+/g, " ")
        .trim() || undefined,
    clinic: clean(j.clinic),
    email: email && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email) ? email : undefined,
    phone: mobile(clean(j.phone, 30)),
    date: clean(j.date, 10),
    patientName: clean(j.patientName, 80),
    diagnosis: clean(j.diagnosis, 160),
  };
  const out = { reading, model: res.modelVersion };
  cache.set(img.hash, out);
  return out;
}

const DIR = path.join(process.cwd(), ".data", "rx");

export async function saveRxImage(id: string, img: NonNullable<ReturnType<typeof parseImage>>) {
  await mkdir(DIR, { recursive: true });
  const file = `${id}.${img.ext}`;
  await writeFile(path.join(DIR, file), img.bytes);
  return file;
}

/** The stored prescription photo as a data URL, for the doctor's review page and the leave application. */
export async function rxImageUrl(file?: string) {
  if (!file || !/^[\w-]+\.(jpg|png|webp)$/.test(file)) return undefined;
  try {
    const b = await readFile(path.join(DIR, file));
    const mime = file.endsWith(".png") ? "image/png" : file.endsWith(".webp") ? "image/webp" : "image/jpeg";
    return `data:${mime};base64,${b.toString("base64")}`;
  } catch {
    return undefined;
  }
}
