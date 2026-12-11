import type { Research } from "./reuse";
import type { Medicine } from "./types";

/** Ask the server to research other household uses for a medicine (PubChem evidence + Gemini, safety-filtered). */
export async function researchMedicine(m: Medicine): Promise<Research> {
  try {
    const res = await fetch("/api/reuse-research", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: m.name, form: m.form, category: m.category, ingredients: m.ingredients }),
    });
    const json = await res.json();
    return (
      json.research ?? {
        at: Date.now(),
        status: "error",
        uses: [],
        summary: "",
        error: json.error ?? "Research failed.",
      }
    );
  } catch {
    return { at: Date.now(), status: "error", uses: [], summary: "", error: "No connection." };
  }
}
