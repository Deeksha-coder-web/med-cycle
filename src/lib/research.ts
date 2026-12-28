import type { Research } from "./reuse";
import type { Medicine } from "./types";

// One research request per medicine at a time, even if the Medicines page and Treatment lab both ask.
const inflight = new Map<string, Promise<Research>>();

/** Ask the server to research other household uses for a medicine (PubChem evidence + Gemini, safety-filtered). */
export function researchMedicine(m: Medicine): Promise<Research> {
  const running = inflight.get(m.id);
  if (running) return running;
  const job = run(m).finally(() => inflight.delete(m.id));
  inflight.set(m.id, job);
  return job;
}

async function run(m: Medicine): Promise<Research> {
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

/** Store a research result on the medicine, filling in ingredients the database found. */
export function withResearch(m: Medicine, research: Research): Medicine {
  const { ingredients, ...rest } = research;
  return {
    ...m,
    research: rest,
    ...(!m.ingredients?.length && ingredients?.length && { ingredients, ingredientsSource: "database" as const }),
  };
}
