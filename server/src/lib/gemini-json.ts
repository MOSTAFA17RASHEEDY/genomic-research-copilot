import { resolveGeminiApiKey } from "./config.js";
import { GEMINI_CHAT_MODEL } from "./gemini.js";

// Direct REST call for structured JSON output, for the same reason
// gemini-embeddings.ts uses REST directly: this needs Gemini's native
// `responseSchema` constrained-decoding feature (verified live against
// the API), which is simplest to drive precisely over REST rather than
// through a general-purpose chat wrapper.
const GENERATE_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_CHAT_MODEL}:generateContent`;

// Free-tier Gemini calls occasionally get a transient 429 (quota burst) or
// 503 (model overloaded) — both are worth one retry before giving up,
// since the next attempt often succeeds.
async function fetchWithRetry(body: unknown, apiKey: string, retries = 2): Promise<Response> {
  let lastResponse: Response | undefined;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const response = await fetch(`${GENERATE_URL}?key=${apiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (response.ok) return response;
    lastResponse = response;
    if (response.status !== 429 && response.status !== 503) break;
    if (attempt < retries) await new Promise((resolve) => setTimeout(resolve, 2000 * (attempt + 1)));
  }
  return lastResponse!;
}

/**
 * Calls Gemini with a JSON schema (Gemini's OpenAPI-subset format, e.g.
 * `{ type: "OBJECT", properties: {...}, required: [...] }`) and returns
 * the parsed, schema-conforming response. `apiKey` is the caller's
 * per-request visitor key (falls back to the server's own .env key for
 * local single-user runs — see config.resolveGeminiApiKey).
 */
export async function generateStructured<T>(prompt: string, responseSchema: object, apiKey?: string): Promise<T> {
  const resolvedKey = resolveGeminiApiKey(apiKey);
  const response = await fetchWithRetry(
    {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema,
        temperature: 0,
      },
    },
    resolvedKey,
  );

  if (!response.ok) {
    throw new Error(`Gemini generateContent failed (${response.status}): ${await response.text()}`);
  }

  const data = (await response.json()) as {
    candidates?: { content: { parts: { text?: string }[] } }[];
  };
  const text = data.candidates?.[0]?.content.parts.map((p) => p.text ?? "").join("");
  if (!text) throw new Error(`Gemini returned no content: ${JSON.stringify(data)}`);
  return JSON.parse(text) as T;
}
