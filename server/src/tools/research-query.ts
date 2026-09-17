import { z } from "zod";
import { researchAgent } from "../agent/graph.js";
import { saveQuery, getConversation } from "../lib/query-history.js";
import type { SynthesizedAnswer, TraceStep } from "../agent/types.js";
import type { ConversationTurn } from "../agent/state.js";

export const researchQueryInputSchema = {
  question: z
    .string()
    .min(1)
    .max(500)
    .describe(
      "A question about a gene or genetic variant, e.g. " +
        '"Is BRCA1 c.68_69delAG pathogenic?" or "What does TP53 do?".',
    ),
  conversationId: z
    .string()
    .optional()
    .describe("Optional: id of an existing conversation to continue as a follow-up. Omit to start a new one."),
};

export const researchQueryToolConfig = {
  title: "Genomic Evidence Research",
  description:
    "Answers a question about a gene or genetic variant by searching real PubMed literature and ClinVar, " +
    "then synthesizing a grounded answer with numbered citations back to the real sources. Every citation " +
    "carries a trust label (confirmed / conflicting / limited_evidence). Never answers without evidence — " +
    "if no PubMed/ClinVar records are found, says so instead of guessing. This is the main tool: it runs the " +
    "full retrieve -> verify -> synthesize pipeline in one call, using pubmed_search and clinvar_lookup " +
    "internally plus a local LanceDB vector index for semantic relevance ranking. Pass conversationId to ask " +
    "a follow-up that can reference the previous question/answer (e.g. \"what about its penetrance?\").",
  inputSchema: researchQueryInputSchema,
};

export interface ResearchQueryResult {
  answer: SynthesizedAnswer;
  trace: TraceStep[];
  historyId: string;
  conversationId: string;
}

export interface ResearchQueryOptions {
  conversationId?: string;
  /** The visitor's own key (HTTP bridge) — falls back to the server's .env key if unset. */
  geminiApiKey?: string;
  /** Scopes this run's history/audit entries to one visitor — see query-history.ts / audit-log.ts. */
  clientId?: string;
}

function buildConversationHistory(conversationId: string | undefined, clientId: string | undefined): ConversationTurn[] {
  if (!conversationId) return [];
  return getConversation(conversationId, clientId).map((entry) => ({
    question: entry.question,
    answer: entry.answer.answer,
  }));
}

/**
 * Runs the full agent and records the result in query history — shared
 * by both the MCP tool handler below and the HTTP bridge (web/'s
 * backend), so there's exactly one place this happens rather than
 * duplicated logic per entry point.
 */
export async function runResearchQuery(question: string, options: ResearchQueryOptions = {}): Promise<ResearchQueryResult> {
  const { conversationId, geminiApiKey, clientId } = options;
  const conversationHistory = buildConversationHistory(conversationId, clientId);
  const result = await researchAgent.invoke({ question, conversationHistory, geminiApiKey, clientId });
  const answer = result.finalAnswer;

  if (!answer) {
    throw new Error("Agent finished without producing an answer (this is a bug, not a normal 'no evidence' case).");
  }

  const historyEntry = saveQuery(question, answer, result.trace, conversationId, clientId);
  return { answer, trace: result.trace, historyId: historyEntry.id, conversationId: historyEntry.conversationId };
}

/**
 * Same as runResearchQuery, but calls `onStep` as each agent node
 * finishes (real progress, not a simulated loader) instead of waiting
 * for the whole run. Used by the HTTP bridge's SSE endpoint.
 */
export async function streamResearchQuery(
  question: string,
  options: ResearchQueryOptions,
  onStep: (step: TraceStep) => void,
): Promise<ResearchQueryResult> {
  const { conversationId, geminiApiKey, clientId } = options;
  const conversationHistory = buildConversationHistory(conversationId, clientId);
  // Two stream modes at once: "custom" delivers each TraceStep the moment
  // it's actually produced (via config.writer() inside the nodes — see
  // nodes.ts), even mid-node (e.g. PubMed and ClinVar both report inside
  // the single retrieveEvidence node); "updates" delivers each node's
  // full return value once it completes, which is how we detect
  // finalAnswer. Each yielded item is a [mode, payload] tuple.
  const stream = await researchAgent.stream(
    { question, conversationHistory, geminiApiKey, clientId },
    { streamMode: ["updates", "custom"] },
  );

  let answer: SynthesizedAnswer | undefined;
  const trace: TraceStep[] = [];

  for await (const [mode, payload] of stream as AsyncIterable<
    ["custom", TraceStep] | ["updates", Record<string, Partial<{ finalAnswer: SynthesizedAnswer }>>]
  >) {
    if (mode === "custom") {
      trace.push(payload);
      onStep(payload);
    } else {
      for (const nodeUpdate of Object.values(payload)) {
        if (nodeUpdate.finalAnswer) answer = nodeUpdate.finalAnswer;
      }
    }
  }

  if (!answer) {
    throw new Error("Agent finished without producing an answer (this is a bug, not a normal 'no evidence' case).");
  }

  const historyEntry = saveQuery(question, answer, trace, conversationId, clientId);
  return { answer, trace, historyId: historyEntry.id, conversationId: historyEntry.conversationId };
}

export async function researchQueryHandler({ question, conversationId }: { question: string; conversationId?: string }) {
  const { answer } = await runResearchQuery(question, { conversationId });

  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(answer, null, 2),
      },
    ],
    structuredContent: { ...answer },
  };
}
