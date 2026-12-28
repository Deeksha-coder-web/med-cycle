import { timingSafeEqual } from "node:crypto";

function matchesPin(received: unknown, expected: string) {
  if (typeof received !== "string") return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Local demonstration reviewer gate. Production should use an authenticated clinician identity provider. */
export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const request = body as { action?: unknown; pin?: unknown; reviewerName?: unknown; registration?: unknown; attested?: unknown; reason?: unknown };
  const expected = process.env.DOCTOR_PIN;
  if (!expected)
    return Response.json({ error: "Professional review is not configured. Set DOCTOR_PIN on the server." }, { status: 503 });
  if (!matchesPin(request?.pin, expected)) return Response.json({ error: "Reviewer PIN was not accepted." }, { status: 401 });
  if (typeof request.reviewerName !== "string" || !request.reviewerName.trim() || typeof request.registration !== "string" || !request.registration.trim())
    return Response.json({ error: "Reviewer name and professional registration are required." }, { status: 400 });
  if (request.action === "reject") {
    if (typeof request.reason !== "string" || !request.reason.trim())
      return Response.json({ error: "Give a reason so the patient knows what needs clarification." }, { status: 400 });
    return Response.json({ rejectedAt: Date.now(), reviewerName: request.reviewerName.trim().slice(0, 100), registration: request.registration.trim().slice(0, 80), reason: request.reason.trim().slice(0, 500) });
  }
  if (request.action !== "verify") return Response.json({ error: "Choose verify or reject." }, { status: 400 });
  if (request.attested !== true)
    return Response.json({ error: "Reviewer must attest that they checked the original prescription." }, { status: 400 });
  return Response.json({ verifiedAt: Date.now(), reviewerName: request.reviewerName.trim().slice(0, 100), registration: request.registration.trim().slice(0, 80) });
}
