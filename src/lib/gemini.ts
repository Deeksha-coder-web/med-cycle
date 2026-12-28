import "server-only";
import { GoogleGenAI, type GenerateContentParameters } from "@google/genai";

export const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
/**
 * Tried in order when the main model is overloaded or too slow. The newest models are often
 * "experiencing high demand", while slightly older ones answer in a second or two.
 * Override with GEMINI_FALLBACK_MODELS=model-a,model-b in .env.local.
 */
export const GEMINI_FALLBACK_MODELS = (
  process.env.GEMINI_FALLBACK_MODELS || "gemini-3-flash-preview,gemini-flash-lite-latest,gemini-3.1-flash-lite"
)
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);

let client: GoogleGenAI | null = null;

export function getGemini(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  client ??= new GoogleGenAI({ apiKey });
  return client;
}

export function missingKeyResponse() {
  return Response.json(
    {
      error:
        "The AI features aren't set up yet. Add GEMINI_API_KEY to .env.local (get a free key at https://aistudio.google.com/apikey), then restart the app.",
    },
    { status: 503 },
  );
}

export function errorMessage(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  if (/API key not valid|API_KEY_INVALID/i.test(msg))
    return "Gemini rejected the API key. Check GEMINI_API_KEY in .env.local.";
  if (/UNAVAILABLE|high demand|overloaded|503|timed? ?out|aborted/i.test(msg))
    return "Google's AI service is busy right now. Wait a moment and try again.";
  if (/quota|RESOURCE_EXHAUSTED|429/i.test(msg)) return "Gemini's rate limit was hit. Wait a minute and try again.";
  return "The AI request failed: " + msg.slice(0, 300);
}

/** Errors worth retrying on the fallback model: overload, rate limits, timeouts, network drops. */
function isTransient(err: unknown) {
  const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err);
  return /UNAVAILABLE|high demand|overloaded|503|429|RESOURCE_EXHAUSTED|AbortError|TimeoutError|aborted|timed? ?out|fetch failed|ECONNRESET/i.test(
    msg,
  );
}

type Params = Omit<GenerateContentParameters, "model">;

/**
 * Models that just failed (out of quota, overloaded or hanging) are tried last for a while, so
 * every request doesn't wait for the same timeout again. Kept across hot reloads.
 */
const g = globalThis as unknown as { __geminiCooldown?: Map<string, number> };
const cooldown = (g.__geminiCooldown ??= new Map());
const COOL_MS = { quota: 15 * 60_000, busy: 30 * 60_000 };

function cool(model: string, err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  cooldown.set(model, Date.now() + (/quota|RESOURCE_EXHAUSTED|429/i.test(msg) ? COOL_MS.quota : COOL_MS.busy));
}

const cooling = (model: string) => (cooldown.get(model) ?? 0) > Date.now();

/** Runs `call` on the main model; if it is busy or slow, runs it again on the fallback model. */
async function withFallback<T>(
  params: Params,
  timeoutMs: number,
  call: (p: GenerateContentParameters) => Promise<T>,
): Promise<T> {
  const all = [...new Set([GEMINI_MODEL, ...GEMINI_FALLBACK_MODELS])];
  // Healthy models first, in the usual order; recently failed ones only as a last resort.
  const models = [...all.filter((m) => !cooling(m)), ...all.filter(cooling)];
  let last: unknown;
  for (const model of models) {
    try {
      const result = await call({
        ...params,
        model,
        config: { ...params.config, abortSignal: AbortSignal.timeout(timeoutMs) },
      });
      cooldown.delete(model);
      if (model !== GEMINI_MODEL) console.info(`[gemini] answered by fallback ${model}`);
      if (result && typeof result === "object" && "modelVersion" in result && !result.modelVersion)
        Object.assign(result, { modelVersion: model });
      return result;
    } catch (err) {
      last = err;
      if (!isTransient(err)) throw err;
      cool(model, err);
      console.warn(
        `[gemini] ${model} unavailable (${err instanceof Error ? err.message.slice(0, 80) : err}); trying next model.`,
      );
    }
  }
  throw last;
}

export function generate(ai: GoogleGenAI, params: Params, timeoutMs = 25_000) {
  return withFallback(params, timeoutMs, (p) => ai.models.generateContent(p));
}

/** Single-model, single-request path for prescription images; never resends sensitive images as fallback. */
export function generatePrimary(ai: GoogleGenAI, params: Params, timeoutMs = 25_000) {
  return ai.models.generateContent({
    ...params,
    model: GEMINI_MODEL,
    config: { ...params.config, abortSignal: AbortSignal.timeout(timeoutMs) },
  });
}

/** Streaming version. The timeout covers only the wait for the stream to start. */
export function generateStream(ai: GoogleGenAI, params: Params, timeoutMs = 20_000) {
  return withFallback(params, timeoutMs, async (p) => {
    const signal = p.config?.abortSignal;
    const config = { ...p.config };
    delete config.abortSignal;
    const started = ai.models.generateContentStream({ ...p, config });
    if (!signal) return started;
    return await Promise.race([
      started,
      new Promise<never>((_, reject) =>
        signal.addEventListener("abort", () => reject(new Error("timed out")), { once: true }),
      ),
    ]);
  });
}
