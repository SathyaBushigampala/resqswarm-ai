import { GoogleGenAI } from "@google/genai";
import { createHash } from "crypto";
import { z } from "zod";

const DEFAULT_MODEL = process.env.GEMINI_MODEL || "gemini-4-hydrogen";

// In-memory LRU-like cache (bounded to 100 entries) to prevent redundant AI calls on identical payloads
const responseCache = new Map<string, { data: unknown; model: string }>();

function getCacheKey(namespace: string, promptPayload: unknown): string {
  const hash = createHash("sha256")
    .update(`${namespace}:${JSON.stringify(promptPayload)}`)
    .digest("hex");
  return hash;
}

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  return Boolean(key && key.trim().length > 10 && !key.includes("your_gemini"));
}

export async function runStructuredGeminiTask<T>(params: {
  namespace: string;
  prompt: string;
  jsonSchema: Record<string, unknown>;
  zodSchema: z.ZodType<T>;
  cachePayload: unknown;
}): Promise<{ ok: true; data: T; model: string } | { ok: false; error: string }> {
  if (!isGeminiConfigured()) {
    return {
      ok: false,
      error: "GEMINI_API_KEY not configured; using deterministic engine.",
    };
  }

  const cacheKey = getCacheKey(params.namespace, params.cachePayload);
  const cached = responseCache.get(cacheKey);
  if (cached) {
    const parsedCached = params.zodSchema.safeParse(cached.data);
    if (parsedCached.success) {
      return { ok: true, data: parsedCached.data, model: cached.model };
    }
  }

  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  const ai = new GoogleGenAI({ apiKey });

  try {
    const interaction = await ai.interactions.create({
      model: DEFAULT_MODEL,
      input: params.prompt,
      store: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: params.jsonSchema,
      },
    });

    const rawText = interaction.output_text;
    if (!rawText) {
      return { ok: false, error: "Empty response from Gemini Interactions API." };
    }

    const jsonData: unknown = JSON.parse(rawText);
    const validated = params.zodSchema.safeParse(jsonData);
    if (!validated.success) {
      return {
        ok: false,
        error: `Gemini output failed schema validation: ${validated.error.issues[0]?.message ?? "invalid structure"}`,
      };
    }

    if (responseCache.size >= 100) {
      const oldestKey = responseCache.keys().next().value;
      if (oldestKey) responseCache.delete(oldestKey);
    }
    responseCache.set(cacheKey, { data: validated.data, model: DEFAULT_MODEL });

    return { ok: true, data: validated.data, model: DEFAULT_MODEL };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gemini request failed";
    // Redact anything resembling an API key if present in error strings
    const safeMsg = message.replace(/AIza[0-9A-Za-z_-]{20,}/g, "[REDACTED]");
    return { ok: false, error: safeMsg };
  }
}
