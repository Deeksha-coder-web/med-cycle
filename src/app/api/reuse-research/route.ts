import { APPLICATION_EVIDENCE } from "@/lib/reuse";

/** LLMs and ingredient-only PubChem entries cannot authorize product reuse. */
export async function POST() {
  const now = Date.now();
  return Response.json({
    research: {
      at: now,
      status: "done",
      uses: [],
      summary: "No verified non-medical application is currently available for this formulation.",
      evidenceStatus: APPLICATION_EVIDENCE[0].evidenceQuality,
      sources: APPLICATION_EVIDENCE[0].sources.map((source) => ({ ...source, retrievedAt: new Date(now).toISOString() })),
    },
  });
}
