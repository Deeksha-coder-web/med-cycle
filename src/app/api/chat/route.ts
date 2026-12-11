import { assistantReuseRules } from "@/lib/reuse";
import { errorMessage, generateStream, getGemini, missingKeyResponse } from "@/lib/gemini";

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
  const ai = getGemini();
  if (!ai) return missingKeyResponse();

  const { messages, context } = (await req.json()) as {
    messages: ChatMessage[];
    context?: string;
  };
  if (!Array.isArray(messages) || messages.length === 0) {
    return Response.json({ error: "No message sent." }, { status: 400 });
  }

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
    return Response.json({ error: errorMessage(err) }, { status: 502 });
  }
}
