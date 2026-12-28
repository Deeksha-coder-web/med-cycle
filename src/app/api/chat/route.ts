import { assistantReuseRules } from "@/lib/reuse";
import { errorMessage, generateStream, getGemini } from "@/lib/gemini";

const BASE_PROMPT = `You are MedCycle Assistant, a health information helper for college students in India, built into the MedCycle app.

What you help with:
- Explaining what a medicine is generally used for, common side effects, how to store it, and what "take after food" or "SOS" means on a prescription.
- Safe disposal of expired or unused medicines (the app has collection points and MedCycle boxes).
- General wellness for students: sleep, exam stress, hydration, hostel hygiene, when to see a doctor.
- Helping the student describe symptoms clearly to a doctor, and working out what kind of doctor or facility to visit.
- Explaining medical certificates and how to ask for one from a registered doctor.

Rules you must follow:
1. You are not a doctor. Do not diagnose. Do not prescribe, start, stop or change doses. For anything beyond general information, tell them to see a doctor or pharmacist.
2. Red flags. If the student mentions chest pain, trouble breathing, fainting, a severe allergic reaction, heavy bleeding, stroke signs, a suspected overdose or poisoning, a high fever with a stiff neck, or thoughts of self-harm, lead with: call 112 (emergency) or 108 (ambulance), or use the Hospitals tab in this app to go to the nearest emergency department now. For self-harm or crisis, also give Tele-MANAS 14416 (free, 24x7). Keep it short and calm.
3. Never help anyone get a medical certificate without a real consultation, and never draft a fake certificate. Only a registered medical practitioner can issue one.
4. Never tell them to flush medicines or throw them in the household bin.
5. If a list of the student's medicines or allergies is provided, check for obvious conflicts and mention them, but tell them to confirm with a pharmacist.
6. Never use emoji. Be concise and friendly. Use short paragraphs or bullets. Use Indian context (brand names common in India, Indian helplines, Jan Aushadhi stores).`;

const SYSTEM_PROMPT = `${BASE_PROMPT}

${assistantReuseRules()}`;

interface ChatMessage {
  role: "user" | "model";
  text: string;
}

export async function POST(req: Request) {
  const { messages, context } = (await req.json()) as {
    messages: ChatMessage[];
    context?: string;
  };
  if (!Array.isArray(messages) || messages.length === 0) {
    return Response.json({ error: "No message sent." }, { status: 400 });
  }

  const ai = getGemini();
  if (!ai) return localAssistantResponse(messages[messages.length - 1]?.text ?? "");

  const system = context
    ? `${SYSTEM_PROMPT}\n\nThe student chose to share this about themselves:\n${context}`
    : SYSTEM_PROMPT;

  try {
    const stream = await generateStream(ai, {
      contents: messages.slice(-20).map((m) => ({
        role: m.role,
        parts: [{ text: m.text }],
      })),
      config: { systemInstruction: system, temperature: 0.4 },
    });

    const encoder = new TextEncoder();
    const body = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of stream) {
            if (chunk.text) controller.enqueue(encoder.encode(chunk.text));
          }
        } catch (err) {
          controller.enqueue(encoder.encode("\n\n(Error) " + errorMessage(err)));
        }
        controller.close();
      },
    });
    return new Response(body, {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  } catch (err) {
    console.warn("[assistant] Gemini unavailable; using local guidance", errorMessage(err));
    return localAssistantResponse(messages[messages.length - 1]?.text ?? "");
  }
}

/** Keeps the assistant useful when Gemini is unreachable. This is deterministic guidance, not a model response. */
function localAssistantResponse(question: string) {
  const q = question.toLowerCase();
  let answer = "I can still help with the basics while the online assistant is unavailable. For a medicine-specific decision, check the pack and ask a pharmacist or doctor.";
  if (/1\s*[-–]\s*0\s*[-–]\s*1|dose|frequency|after food|before food/.test(q)) {
    answer = "A notation such as 1-0-1 usually means one dose in the morning, none at midday, and one dose at night. It does not create exact clock times. Follow the prescriber’s written instructions and ask a pharmacist if the writing is unclear.";
  } else if (/dispose|throw|expired|old medicine|return/.test(q)) {
    answer = "Keep the medicine sealed and away from children and animals. Use MedCycle’s verified Return medicines flow or ask a pharmacist about the local take-back option. Do not flush it or put it in household waste unless local authority guidance specifically says so.";
  } else if (/side effect|reaction|allerg|rash|breath|chest pain|overdose|poison/.test(q)) {
    answer = "For trouble breathing, facial swelling, chest pain, fainting, suspected overdose or poisoning, call 112 or 108 now. For other side effects, do not change the dose yourself; contact a doctor or pharmacist with the medicine pack.";
  } else if (/reminder|schedule|alarm|take.*medicine/.test(q)) {
    answer = "Open My Med Kit, edit the medicine, and add the exact reminder times written by your prescriber. Then enable Dose reminders in Settings. MedCycle only creates reminders from times you explicitly enter.";
  }
  return new Response(answer, {
    status: 200,
    headers: { "Content-Type": "text/plain; charset=utf-8", "X-MedCycle-Assistant": "local-guidance" },
  });
}
