import { Annotation } from "@langchain/langgraph";
import type { PubmedArticleResult } from "../tools/pubmed-search.js";
import type { ClinVarResult } from "../tools/clinvar-lookup.js";
import type { RetrievedPassage } from "../lib/vector-store.js";
import type { SynthesizedAnswer, TraceStep } from "./types.js";

export interface ConversationTurn {
  question: string;
  answer: string;
}

export const AgentState = Annotation.Root({
  question: Annotation<string>,

  // Optional: prior turns in the same conversation, provided by the
  // caller (not written by any node) so planQuery/synthesize can resolve
  // follow-up questions like "what about its penetrance?" in context.
  conversationHistory: Annotation<ConversationTurn[]>({ default: () => [], reducer: (_, b) => b }),

  // Caller-provided, not written by any node. geminiApiKey: the visitor's
  // own key (HTTP bridge) — falls back to the server's .env key if
  // unset, see lib/config.ts's resolveGeminiApiKey. clientId: scopes
  // this run's audit-log entries to the visitor who made the request, so
  // one visitor never sees another's activity in a public deployment.
  geminiApiKey: Annotation<string | undefined>({ default: () => undefined, reducer: (_, b) => b }),
  clientId: Annotation<string | undefined>({ default: () => undefined, reducer: (_, b) => b }),

  // Set by planQuery
  isGenomicsQuestion: Annotation<boolean>({ default: () => true, reducer: (_, b) => b }),
  pubmedQuery: Annotation<string>({ default: () => "", reducer: (_, b) => b }),
  gene: Annotation<string | undefined>({ default: () => undefined, reducer: (_, b) => b }),
  variant: Annotation<string | undefined>({ default: () => undefined, reducer: (_, b) => b }),

  // Set by retrieveLiterature
  pubmedArticles: Annotation<PubmedArticleResult[]>({ default: () => [], reducer: (_, b) => b }),

  // Set by retrieveRelevantPassages
  retrievedPassages: Annotation<RetrievedPassage[]>({ default: () => [], reducer: (_, b) => b }),

  // Set by verifyClinVar
  clinvarRecords: Annotation<ClinVarResult[]>({ default: () => [], reducer: (_, b) => b }),
  clinvarFallbackNotice: Annotation<string | undefined>({ default: () => undefined, reducer: (_, b) => b }),

  // Set by synthesize (or directly by planQuery, for an out-of-scope decline)
  finalAnswer: Annotation<SynthesizedAnswer | undefined>({ default: () => undefined, reducer: (_, b) => b }),

  // Appended to by every node (each returns one step). Concatenating
  // reducer, not overwrite, because retrieveLiterature and verifyClinVar
  // run in parallel and both add their own step in the same superstep.
  trace: Annotation<TraceStep[]>({ default: () => [], reducer: (a, b) => [...a, ...b] }),
});

export type AgentStateType = typeof AgentState.State;
