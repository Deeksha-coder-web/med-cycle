import { cdscoCheck, cdscoCoverage } from "@/lib/cdsco";
import { ingredientsOf, matchMedicine } from "@/lib/meddb";

/**
 * Checks one medicine against CDSCO's banned-combination list and the last 12 months of
 * "not of standard quality" and spurious drug alerts. Local data only: nothing leaves the server.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    name?: string;
    batch?: string;
    form?: string;
    ingredients?: string[];
    /** Strength of each ingredient in mg, same order, when known. */
    mg?: number[];
  } | null;
  if (!body?.name?.trim()) return Response.json({ error: "Medicine name needed" }, { status: 400 });

  let ingredients = (body.ingredients ?? []).filter(Boolean);
  let mg = body.mg;
  let fromDatabase = false;
  if (!ingredients.length) {
    const match = matchMedicine(body.name, undefined, body.form);
    if ((match.status === "exact" || match.status === "likely") && match.best?.composition.length) {
      const found = ingredientsOf(match.best);
      ingredients = found.map((i) => i.name);
      mg = found.every((i) => i.mg) ? found.map((i) => i.mg!) : undefined;
      fromDatabase = true;
    }
  }
  const result = cdscoCheck({ name: body.name, batch: body.batch?.trim(), form: body.form, ingredients, mg });
  return Response.json({
    ...result,
    ingredients,
    fromDatabase,
    batchChecked: !!body.batch?.trim(),
    coverage: cdscoCoverage(),
  });
}
