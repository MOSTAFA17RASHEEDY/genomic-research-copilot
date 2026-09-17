import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { resolveGeminiApiKey } from "./config.js";

// Free-tier Gemini model for text generation. "gemini-flash-latest"
// (checked 2026-09-17) currently resolves to a brand-new preview model
// (gemini-3.8-flash) that hit a 20-requests-PER-DAY free quota almost
// immediately during testing — too tight for an agent that makes several
// calls per question. "gemini-flash-lite-latest" resolves to
// gemini-3.5-flash-lite, which (like lite-tier models generally) gets a
// much higher free-tier daily limit, so that's used instead. Also: this
// key's project can no longer use older dated models at all (e.g.
// "gemini-2.5-flash" now 404s with "no longer available to new users"),
// so an alias that tracks Google's current lite model is the safest bet
// against both retirement and quota surprises. See README for the actual
// rate-limit tradeoffs (this is the only LLM used anywhere in this project).
export const GEMINI_CHAT_MODEL = "gemini-flash-lite-latest";

// Free-tier Gemini embedding model, used later (Phase 3) for RAG over
// PubMed passages stored in LanceDB. "text-embedding-004" was retired;
// "gemini-embedding-001" is the current stable embedding model.
export const GEMINI_EMBEDDING_MODEL = "gemini-embedding-001";

export function createGeminiChatModel(apiKey?: string): ChatGoogleGenerativeAI {
  return new ChatGoogleGenerativeAI({
    apiKey: resolveGeminiApiKey(apiKey),
    model: GEMINI_CHAT_MODEL,
    temperature: 0,
  });
}
