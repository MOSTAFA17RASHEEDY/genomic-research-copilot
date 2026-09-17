// Mirrors server/src/agent/types.ts and the audit-log/query-history event
// shapes — kept in sync by hand since web/ and server/ are separate npm
// projects (see PLAN.md for why: FAT32/npm-workspaces issue on Windows).

export type TrustLabel = "confirmed" | "conflicting" | "limited_evidence";

export interface Citation {
  n: number;
  sourceType: "pubmed" | "clinvar";
  id: string;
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

export interface TraceStep {
  step: string;
  label: string;
  startedAt: string;
  durationMs: number;
  summary: string;
}

export interface ResearchResult {
  answer: SynthesizedAnswer;
  trace: TraceStep[];
  historyId: string;
}

export type AuditEventType = "tool_call" | "security_flag" | "rate_limited";
export type AuditStatus = "ok" | "error" | "blocked" | "redacted";

export interface AuditEvent {
  id: string;
  timestamp: string;
  type: AuditEventType;
  tool: string;
  status: AuditStatus;
  message: string;
  durationMs?: number;
  details?: Record<string, unknown>;
}

export interface QueryHistorySummary {
  id: string;
  timestamp: string;
  question: string;
  answerPreview: string;
  citationCount: number;
  hasEvidence: boolean;
}

export interface QueryHistoryEntry {
  id: string;
  timestamp: string;
  question: string;
  answer: SynthesizedAnswer;
  trace: TraceStep[];
}
