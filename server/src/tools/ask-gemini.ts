import { z } from "zod";
import { HumanMessage } from "@langchain/core/messages";
import { createGeminiChatModel } from "../lib/gemini.js";

export const askGeminiInputSchema = {
  question: z
    .string()
    .min(1)
    .max(2000)
    .describe("A short question to ask the Gemini model directly (no retrieval, no tools)."),
};

export const askGeminiToolConfig = {
  title: "Ask Gemini",
  description:
    "Sends a question straight to the Gemini free-tier model and returns its answer. " +
    "This is a wiring-check tool for Phase 1 only — it does not look at PubMed or ClinVar " +
    "and carries no citations, unlike the real evidence tools added in later phases.",
  inputSchema: askGeminiInputSchema,
};

export async function askGeminiHandler({ question }: { question: string }) {
  const model = createGeminiChatModel();
  const response = await model.invoke([new HumanMessage(question)]);
  const text =
    typeof response.content === "string"
      ? response.content
      : JSON.stringify(response.content);

  return {
    content: [
      {
        type: "text" as const,
        text,
      },
    ],
  };
}
