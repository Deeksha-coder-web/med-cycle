import type { MedCategory, MedForm, Medicine } from "./types";
import { expiryState } from "./utils";

export type Verdict = "keep" | "consult" | "dispose";

export interface Guidance {
  verdict: Verdict;
  headline: string;
  reason: string;
  steps: string[];
  never: string[];
}

const FORM_STEPS: Record<MedForm, string[]> = {
  tablet: [
    "Leave tablets in their original strip or bottle. Don't pop them out.",
    "Cross out your name and personal details on any label.",
    "Drop the whole strip at a MedCycle box or collection point.",
  ],
  capsule: [
    "Leave capsules in their original strip or bottle.",
    "Cross out your name and personal details on any label.",
    "Drop the whole strip at a MedCycle box or collection point.",
  ],
  syrup: [
    "Close the cap tightly and tape it shut so it can't leak.",
    "Put the bottle in a zip-lock bag.",
    "Hand it in at a collection point. Liquids need separate treatment.",
  ],
  drops: ["Close the cap tightly and put the bottle in a small zip-lock bag.", "Hand it in at a collection point."],
  cream: [
    "Close the tube tightly. Don't squeeze out what's left.",
    "Drop it at a collection point with your other medicines.",
  ],
  inhaler: [
    "Inhalers are pressurised. Never puncture them or throw them in a fire.",
    "Return them to a pharmacy or collection point that accepts inhalers.",
  ],
  injection: [
    "Put used needles or syringes in a hard plastic bottle with a screw cap (a sharps container).",
    'Tape the lid shut and label it "SHARPS".',
    "Hand it to a hospital or clinic's biomedical waste desk. Most collection boxes don't accept sharps.",
  ],
  other: [
    "Keep it in its original packaging.",
    "Hand it in at a collection point and ask staff how it should be sorted.",
  ],
};

const NEVER_COMMON = [
  "Use a drug take-back point where one is available. Do not flush or place medicines in household waste unless official guidance for that exact medicine says to.",
  "Don't give prescription medicines to friends or roommates.",
];

const CDSCO_FLUSH_INGREDIENTS = [
  "fentanyl", "fentanyl citrate", "morphine sulfate", "buprenorphine", "buprenorphine hydrochloride",
  "methylphenidate", "meperidine hydrochloride", "diazepam", "hydromorphone hydrochloride",
  "methadone hydrochloride", "hydrocodone bitartrate", "tapentadol", "oxymorphone hydrochloride",
  "oxycodone", "oxycodone hydrochloride", "sodium oxybate", "tramadol",
];

export const DISPOSAL_SOURCES = [
  { label: "CDSCO guidance on disposal of expired/unused drugs (2025)", url: "https://cdsco.gov.in/opencms/resources/UploadCDSCOWeb/2018/UploadPublic_NoticesFiles/Guidance%20document%20on%20disposal.pdf" },
  { label: "WHO: Safe management of pharmaceutical waste", url: "https://www.who.int/publications/i/item/9789240106710" },
];

const CATEGORY_NOTES: Partial<Record<MedCategory, string>> = {
  antibiotic:
    "Antibiotics in soil and water help create drug-resistant bacteria, so never flush them or throw them in the bin, even mixed with waste.",
  controlled: "This medicine can be misused. Dispose of it quickly and don't leave it where others can find it.",
  chronic: "Don't stop long-term medicines on your own. Ask your doctor first.",
};

export function guidanceFor(
  med: Pick<Medicine, "form" | "category" | "expiry" | "status"> & Partial<Pick<Medicine, "name" | "ingredients">>,
  stillPrescribed: boolean,
): Guidance {
  const exp = expiryState(med.expiry);
  const ingredientNames = (med.ingredients ?? []).map((ingredient) => ingredient.name.toLowerCase().replace(/\b(ip|bp|usp)\b/g, "").replace(/\s+/g, " ").trim());
  const productName = med.name?.toLowerCase().replace(/\b(ip|bp|usp)\b/g, "").replace(/\s+/g, " ").trim() ?? "";
  if (exp === "expired" || !stillPrescribed) {
    const listedIngredient = [...ingredientNames, productName].find((name) => CDSCO_FLUSH_INGREDIENTS.includes(name));
    if (listedIngredient) return {
      verdict: "dispose",
      headline: "CDSCO public flush list match — verify the ingredient",
      reason: `CDSCO Annexure D currently lists ${listedIngredient} for public flushing to prevent accidental exposure. Verify the active ingredient on the original pack and follow the linked current guidance.`,
      steps: ["Confirm the active ingredient on the original pack against the current CDSCO Annexure D list."],
      never: ["Do not use the medicine. Do not rely on a brand-name-only or uncertain match."],
    };
  }
  const note = CATEGORY_NOTES[med.category];
  const never = [...NEVER_COMMON];
  if (med.form === "inhaler") never.push("Don't puncture inhaler canisters or burn them.");
  if (med.form === "injection") never.push("Don't put loose needles in any bin. Waste-pickers can get injured.");

  if (exp === "expired") {
    return {
      verdict: "dispose",
      headline: "Expired: dispose of it safely",
      reason: "Expired or unused medicines should be taken to an authorized drug take-back point where one is available. Ask a pharmacist or State/UT Drugs Control office if local instructions are unclear." + (note ? " " + note : ""),
      steps: FORM_STEPS[med.form],
      never,
    };
  }
  if (stillPrescribed) {
    return {
      verdict: "keep",
      headline: "Keep using it as prescribed",
      reason:
        (exp === "soon"
          ? "It expires soon. Check you'll finish it in time, or ask your pharmacist about a fresh pack. "
          : "") +
        "Store it somewhere cool and dry, away from sunlight." +
        (note ? " " + note : ""),
      steps: [],
      never: [],
    };
  }
  if (med.category === "chronic" || med.category === "antibiotic") {
    return {
      verdict: "consult",
      headline: "Ask your doctor or pharmacist first",
      reason:
        med.category === "antibiotic"
          ? "Stopping an antibiotic course early can make infections come back stronger. Check with your doctor before you stop or throw it away."
          : "Don't stop long-term medicines on your own. Check with your doctor, then dispose of any leftovers below.",
      steps: FORM_STEPS[med.form],
      never,
    };
  }
  return {
    verdict: "dispose",
    headline: "No longer needed: take it back",
    reason:
      "Leftover medicines at home can be taken by mistake or misused, and they pollute water if thrown away. Returning them keeps them out of the environment." +
      (note ? " " + note : ""),
    steps: FORM_STEPS[med.form],
    never,
  };
}

export const LAST_RESORT = [
  "If no take-back point is accessible, ask a pharmacist or your State/UT Drugs Control office for local instructions. Keep medicines sealed and away from children and animals while waiting.",
  "CDSCO Annexure D names a limited set of active ingredients for flushing by the public. Verify the active ingredient and current official list before following that exception.",
  "Do not use expired or unwanted medicine on people, animals, plants, household surfaces or utensils.",
];

export interface CollectionPoint {
  id: string;
  name: string;
  kind: "MedCycle box" | "Pharmacy" | "Hospital desk";
  lat: number;
  lng: number;
  accepting: boolean;
  accepts?: string[];
  hours?: string;
  boxId?: string;
}
