import type { Research } from "./reuse";
import type { Medicine } from "./types";

// One research request per medicine at a time, even if the Medicines page and Treatment lab both ask.
const inflight = new Map<string, Promise<Research>>();

/** Ask Gemini for chemistry research on the medicine and its printed composition. */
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
      body: JSON.stringify({
        name: m.name, form: m.form, strength: m.strength, expiry: m.expiry,
        labelIngredients: m.packScan?.compositionAsPrinted,
      }),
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
