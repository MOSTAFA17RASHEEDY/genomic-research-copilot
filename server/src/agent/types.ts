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

export interface SynthesizedAnswer {
  answer: string;
  citations: Citation[];
  hasEvidence: boolean;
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
