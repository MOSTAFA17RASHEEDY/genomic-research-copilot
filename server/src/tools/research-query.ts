import { z } from "zod";
import { researchAgent } from "../agent/graph.js";
import { saveQuery } from "../lib/query-history.js";
import type { SynthesizedAnswer, TraceStep } from "../agent/types.js";

export const researchQueryInputSchema = {
  question: z
    .string()
    .min(1)
    .max(500)
    .describe(
      "A question about a gene or genetic variant, e.g. " +
        '"Is BRCA1 c.68_69delAG pathogenic?" or "What does TP53 do?".',
    ),
};

export const researchQueryToolConfig = {
  title: "Genomic Evidence Research",
  description:
    "Answers a question about a gene or genetic variant by searching real PubMed literature and ClinVar, " +
    "then synthesizing a grounded answer with numbered citations back to the real sources. Every citation " +
    "carries a trust label (confirmed / conflicting / limited_evidence). Never answers without evidence — " +
    "if no PubMed/ClinVar records are found, says so instead of guessing. This is the main tool: it runs the " +
    "full retrieve -> verify -> synthesize pipeline in one call, using pubmed_search and clinvar_lookup " +
    "internally plus a local LanceDB vector index for semantic relevance ranking.",
  inputSchema: researchQueryInputSchema,
};

export interface ResearchQueryResult {
  answer: SynthesizedAnswer;
  trace: TraceStep[];
  historyId: string;
}

/**
 * Runs the full agent and records the result in query history — shared
 * by both the MCP tool handler below and the HTTP bridge (web/'s
 * backend), so there's exactly one place this happens rather than
 * duplicated logic per entry point.
 */
export async function runResearchQuery(question: string): Promise<ResearchQueryResult> {
  const result = await researchAgent.invoke({ question });
  const answer = result.finalAnswer;

  if (!answer) {
    throw new Error("Agent finished without producing an answer (this is a bug, not a normal 'no evidence' case).");
  }

  const historyEntry = saveQuery(question, answer, result.trace);
  return { answer, trace: result.trace, historyId: historyEntry.id };
}

export async function researchQueryHandler({ question }: { question: string }) {
  const { answer } = await runResearchQuery(question);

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
