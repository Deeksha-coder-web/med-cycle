import { matchPackMedicine } from "@/lib/medicineMatching";

/** Ingredient lookups must come from an exact local catalogue match, never a language-model guess. */
export async function POST(req: Request) {
  let body: { name?: unknown; strength?: unknown; form?: unknown; manufacturer?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Send valid medicine details." }, { status: 400 });
  }
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";
  if (!name) return Response.json({ error: "Enter a medicine name." }, { status: 400 });
  const match = matchPackMedicine({
    name,
    strength: typeof body.strength === "string" ? body.strength.slice(0, 50) : undefined,
    form: typeof body.form === "string" ? body.form.slice(0, 50) : undefined,
    manufacturer: typeof body.manufacturer === "string" ? body.manufacturer.slice(0, 100) : undefined,
  });
  const candidate = match.status === "verified-database-match" ? match.candidates?.[0] : undefined;
  const ingredients = candidate?.composition.map((item) => ({
    name: item.name,
    mg: Number(item.strength.match(/\d+(?:\.\d+)?/)?.[0]) || undefined,
  })) ?? [];
  return Response.json({
    known: Boolean(candidate && ingredients.length),
    ingredients,
    match,
  });
}
