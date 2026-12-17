import { interactionsFor } from "@/lib/ddi";
import type { MedInput } from "@/lib/ddimatch";

/** Checks a list of medicines against each other (and alcohol) using DDInter. Local data only. */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { medicines?: MedInput[] } | null;
  const meds = (body?.medicines ?? [])
    .filter((m) => m && typeof m.name === "string" && m.name.trim())
    .slice(0, 40)
    .map((m) => ({
      id: String(m.id ?? m.name),
      name: m.name.trim(),
      form: m.form,
      ingredients: (m.ingredients ?? []).filter((i) => typeof i === "string" && i.trim()),
    }));
  return Response.json(interactionsFor(meds));
}
