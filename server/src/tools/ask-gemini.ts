import { z } from "zod";
import { HumanMessage } from "@langchain/core/messages";
import { createGeminiChatModel } from "../lib/gemini.js";
import { sanitizeUserText, scanForInjection } from "../lib/prompt-injection.js";
import { logEvent } from "../lib/audit-log.js";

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
  const sanitized = sanitizeUserText(question);

  // Least-privilege note: this tool has no retrieval/grounding and no
  // memory of prior calls, so it's the most exposed surface for someone
  // to try direct jailbreak phrasing straight at the model. Block obvious
  // attempts before they ever reach Gemini, rather than relying only on
  // the model's own judgment.
  const scan = scanForInjection(sanitized);
  if (scan.flagged) {
    logEvent({
      type: "security_flag",
      tool: "ask_gemini",
      status: "blocked",
      message: `Blocked question matching known injection/override phrasing: ${scan.matches.join(", ")}`,
      details: { question: sanitized },
    });
    return {
      content: [
        {
          type: "text" as const,
          text: "This question was blocked: it matches known prompt-injection/override phrasing.",
        },
      ],
      isError: true,
    };
  }

  const model = createGeminiChatModel();
  const response = await model.invoke([new HumanMessage(sanitized)]);
  const text = typeof response.content === "string" ? response.content : JSON.stringify(response.content);

  return {
    content: [
      {
        type: "text" as const,
        text,
      },
    ],
  };
}
