import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { config } from "./config.js";

// Free-tier Gemini model for text generation. Using the "-latest" alias
// instead of a pinned version (e.g. "gemini-2.5-flash") so this keeps
// working as Google retires older dated models — checked against the
// live ListModels API for this key on 2026-09-17.
// See README for free-tier rate limits (this is the only LLM used anywhere
// in this project).
export const GEMINI_CHAT_MODEL = "gemini-flash-latest";

// Free-tier Gemini embedding model, used later (Phase 3) for RAG over
// PubMed passages stored in LanceDB. "text-embedding-004" was retired;
// "gemini-embedding-001" is the current stable embedding model.
export const GEMINI_EMBEDDING_MODEL = "gemini-embedding-001";

export function createGeminiChatModel(): ChatGoogleGenerativeAI {
  return new ChatGoogleGenerativeAI({
    apiKey: config.geminiApiKey,
    model: GEMINI_CHAT_MODEL,
    temperature: 0,
  });
}
