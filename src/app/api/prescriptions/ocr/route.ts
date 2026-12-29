import { exactNameCandidates, matchMedicine, normalizeName, type MedEntry } from "@/lib/meddb";
import { analyseItem } from "@/lib/rxanalyse";
import { readLine } from "@/lib/rxrules";
import type { PrescriptionData, PrescriptionItem } from "@/lib/types";

const KIND: Record<string, string> = {
  tablet: "pill", capsule: "pill", syrup: "liquid", suspension: "liquid", drops: "liquid",
  solution: "liquid", injection: "injection", cream: "topical", ointment: "topical", gel: "topical",
};

function parseOcr(text: string): PrescriptionData {
  const medicines: PrescriptionItem[] = [];
  const seen = new Set<string>();
  const groupedLines: string[] = [];
  for (const line of text.split(/\r?\n/).map((value) => value.trim()).filter(Boolean)) {
    if (/^(name|hospital|hospital\s*no\.?|age|sex|date|client|patient\s*name)\b/i.test(line)) continue;
    const decoded = readLine(line);
    const explicitDose = /\b(\d+(?:\.\d+)?|1\/2|½|¼)\s*(tablets?|tabs?|capsules?|caps?|ml|drops?)\b/i.exec(line);
    const partialName = decoded.nameText.replace(explicitDose?.[0] ?? "", " ").replace(/^[^\p{L}\p{N}]+/u, "").trim();
    if (partialName.length < 2 && groupedLines.length) groupedLines[groupedLines.length - 1] += ` ${line}`;
    else if (partialName.length >= 2) groupedLines.push(line);
  }
  for (const raw of groupedLines) {
    const decoded = readLine(raw);
    const dosageMatch = /\b(\d+(?:\.\d+)?|1\/2|½|¼)\s*(tablets?|tabs?|capsules?|caps?|ml|drops?)\b/i.exec(raw);
    let name = decoded.nameText.replace(/^[^\p{L}\p{N}]+/u, "").trim();
    if (dosageMatch) name = name.replace(dosageMatch[0], " ").replace(/\s+/g, " ").trim();
    let strength = decoded.strength?.value;
    // Many Indian brands print a bare strength after the name (for example “Dolo 650”).
    const trailingStrength = /^(.*?)(?:\s+)(\d{2,5}(?:\.\d+)?)\s*$/.exec(name);
    if (!strength && trailingStrength) {
      name = trailingStrength[1].trim();
      strength = trailingStrength[2];
    }
    if (name.length < 2) continue;
    const key = `${name.toLowerCase()}|${raw.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const medicine: PrescriptionItem = {
      name,
      nameAsWritten: name,
      normalizedName: "",
      raw,
      strength,
      strengthAsWritten: strength,
      form: decoded.form?.value,
      dosage: dosageMatch?.[0],
      dosageAsWritten: dosageMatch?.[0],
      frequency: decoded.frequency?.value,
      frequencyAsWritten: decoded.frequency?.from,
      durationDays: decoded.durationDays?.value,
      durationAsWritten: decoded.durationDays?.from,
      foodInstructionsAsWritten: decoded.meal?.from,
      instructions: decoded.meal?.value,
      unreadableFields: [],
      fieldStatus: {
        medicineName: "extracted",
        strength: strength ? "extracted" : "unreadable",
        form: decoded.form ? "extracted" : "not-present",
        dosage: dosageMatch ? "extracted" : "unreadable",
        frequency: decoded.frequency ? "extracted" : "unreadable",
        duration: decoded.durationDays ? "extracted" : "unreadable",
        foodInstructions: decoded.meal ? "extracted" : "not-present",
      },
    };
    medicines.push(medicine);
  }
  return { medicines, originalTranscription: text };
}

function strengthNumbers(value?: string) {
  return (value?.match(/\d+(?:\.\d+)?/g) ?? []).sort();
}

function compatibleStrength(candidate: MedEntry, strength?: string) {
  if (!strength) return true;
  const wanted = strengthNumbers(strength);
  if (!wanted.length) return true;
  const brandNumbers = normalizeName(candidate.name).filter((word) => /^\d/.test(word)).sort();
  const compositionNumbers = candidate.composition.flatMap((item) => strengthNumbers(item.strength)).sort();
  if (wanted.join(",") === compositionNumbers.join(",") || wanted.join(",") === brandNumbers.join(",")) return true;
  // Combination brands often print their total strength; the catalogue lists each active separately.
  return wanted.length === 1 && candidate.composition.length > 1 &&
    candidate.composition.every((item) => /mg\b/i.test(item.strength)) &&
    Number(wanted[0]) === candidate.composition.reduce((sum, item) => sum + Number(strengthNumbers(item.strength)[0] ?? 0), 0);
}

export function matchOcrMedicine(
  medicine: PrescriptionItem,
  exactCandidates: typeof exactNameCandidates = exactNameCandidates,
  fuzzyMatcher: typeof matchMedicine = matchMedicine,
) {
  const name = (medicine.nameAsWritten || medicine.name || "").trim();
  if (!name) return { status: "not-found" as const, reason: "OCR did not find a medicine name." };
  try {
    const exact = exactCandidates(name);
    const possible = exact.filter((entry) => {
      const sameForm = !medicine.form || !entry.form || (KIND[medicine.form] ?? medicine.form) === (KIND[entry.form] ?? entry.form);
      return sameForm && compatibleStrength(entry, medicine.strengthAsWritten || medicine.strength);
    });
    const unique = possible.filter((entry, index) => possible.findIndex((other) => other.name === entry.name) === index);
    if (unique.length === 1) {
      return { status: "reliable" as const, candidate: unique[0].name, reason: "OCR medicine name matches the catalogue text, with all available strength and form details compatible." };
    }
    if (unique.length > 1) {
      return { status: "ambiguous" as const, candidates: unique.slice(0, 5).map((entry) => entry.name), reason: "More than one catalogue entry agrees with the OCR text; no medicine was selected." };
    }
    const result = fuzzyMatcher(name, medicine.strengthAsWritten || medicine.strength, medicine.form);
    const candidates = exact.length ? exact : [result.best, ...result.alternatives].filter((entry): entry is MedEntry => Boolean(entry));
    return { status: candidates.length ? "ambiguous" as const : "not-found" as const, candidates: candidates.slice(0, 5).map((entry) => entry.name), reason: candidates.length ? "The medicine name or its available strength/form details do not uniquely agree with an exact catalogue record." : "No matching medicine was found in the local catalogue." };
  } catch {
    return { status: "unavailable" as const, reason: "The local medicine catalogue could not be loaded." };
  }
}

export async function POST(request: Request) {
  let body: unknown;
  try { body = await request.json(); } catch { return Response.json({ error: "Send valid JSON." }, { status: 400 }); }
  const input = body as { text?: unknown; medicines?: unknown };
  if (typeof input?.text !== "string" || input.text.length > 40_000)
    return Response.json({ error: "Send transcription text up to 40,000 characters." }, { status: 400 });
  const data: PrescriptionData = Array.isArray(input.medicines)
    ? { originalTranscription: input.text, medicines: input.medicines.slice(0, 40).filter((item): item is PrescriptionItem => Boolean(item && typeof item === "object")) }
    : parseOcr(input.text);
  const databaseMatches = data.medicines.map((medicine) => ({ medicineName: medicine.name, ...matchOcrMedicine(medicine) }));
  const allReliable = data.medicines.length > 0 && databaseMatches.every((match) => match.status === "reliable");
  data.medicines = data.medicines.map((medicine, index) => {
    const match = databaseMatches[index];
    const status = match.status;
    medicine.databaseMatch = {
      status,
      candidate: "candidate" in match ? match.candidate : undefined,
      candidates: "candidates" in match ? match.candidates : undefined,
      reason: match.reason,
    };
    if (status === "reliable" && "candidate" in match) {
      medicine.normalizedName = match.candidate;
      medicine.fieldStatus = { ...medicine.fieldStatus, medicineName: "database-match" };
    } else if (medicine.nameAsWritten || medicine.name) {
      medicine.fieldStatus = { ...medicine.fieldStatus, medicineName: "uncertain" };
    }
    return medicine;
  });
  return Response.json({ data, databaseMatches, analysis: data.medicines.map(analyseItem), reliable: allReliable });
}
