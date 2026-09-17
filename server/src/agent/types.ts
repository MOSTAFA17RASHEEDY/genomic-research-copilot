// Trust labels match the Stitch UI design's citation system exactly
// (verified/attention/alert accents in the design system):
// - confirmed: strong, consistent evidence (e.g. ClinVar expert-panel/
//   multi-submitter consensus, or a large well-designed study).
// - conflicting: sources disagree (e.g. ClinVar submitters disagree, or
//   one study contradicts another cited here).
// - limited_evidence: real evidence, but weak on its own (small cohort,
//   single submitter, preliminary/exploratory findings).
export type TrustLabel = "confirmed" | "conflicting" | "limited_evidence";

export interface Citation {
  n: number;
  sourceType: "pubmed" | "clinvar";
  id: string; // PMID or ClinVar accession
  title: string;
  url: string;
  trustLabel: TrustLabel;
  trustReason: string;
  quote: string;
}

// Distinguishes *why* an answer has no citations, so the UI can respond
// appropriately instead of showing an alarming "no evidence" banner for
// every non-grounded case:
// - "grounded": a real evidence-backed answer with citations.
// - "no_evidence": a genuine research question, but PubMed/ClinVar came
//   back empty — the "no answer without evidence" refusal.
// - "declined": not a research question at all (off-topic, blocked
//   input, or just a conversational aside like "thanks"/"ok") — this is
//   a normal, not-alarming reply, not a failed search.
export type AnswerType = "grounded" | "no_evidence" | "declined";

export interface SynthesizedAnswer {
  answer: string;
  citations: Citation[];
  hasEvidence: boolean;
  answerType: AnswerType;
}

// One real, measured step of the agent's execution — this is what the
// "Agent Reasoning Trace" UI reads from. Every field here is something
// that actually happened during this run, not a fabricated metric.
export interface TraceStep {
  step: string; // node name, e.g. "planQuery"
  label: string; // human-readable label, e.g. "Query Planning & Scope Check"
  startedAt: string; // ISO timestamp
  durationMs: number;
  summary: string; // what actually happened, e.g. "Found 8 PubMed articles"
}
