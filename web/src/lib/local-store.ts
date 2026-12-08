import type { AuditEvent, QueryHistoryEntry, QueryHistorySummary, ResearchResult } from "./types";

// Each visitor's query history and audit log live here, in their own
// browser (localStorage), not on the server. The server is stateless so
// it can run on serverless hosting with no database: it sends back each
// answer and the audit events each request produced, and this file keeps
// them. A side effect worth having: no one else can ever see them, and
// clearing site data in the browser erases them for good.

const HISTORY_STORAGE_KEY = "genomic-research-copilot:history";
const AUDIT_STORAGE_KEY = "genomic-research-copilot:audit-log";

// localStorage holds roughly 5 MB per site. A turn with its citations and
// trace is a few KB, so these caps keep well inside that; the oldest
// entries are dropped first.
const MAX_HISTORY_ENTRIES = 300;
const MAX_AUDIT_EVENTS = 500;

function readList<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeList<T>(key: string, list: T[], max: number): void {
  let kept = list.slice(-max);
  // If storage is full, keep halving the oldest part away until it fits.
  // Private browsing or blocked storage fails every time: give up quietly
  // then; the app still works, it just won't remember.
  while (kept.length > 0) {
    try {
      localStorage.setItem(key, JSON.stringify(kept));
      return;
    } catch {
      kept = kept.slice(Math.ceil(kept.length / 2));
    }
  }
}

export function getConversationTurns(conversationId: string): QueryHistoryEntry[] {
  return readList<QueryHistoryEntry>(HISTORY_STORAGE_KEY)
    .filter((e) => e.conversationId === conversationId)
    .sort((a, b) => a.turnIndex - b.turnIndex);
}

export function saveTurn(question: string, result: ResearchResult): QueryHistoryEntry {
  const entries = readList<QueryHistoryEntry>(HISTORY_STORAGE_KEY);
  const entry: QueryHistoryEntry = {
    id: result.historyId,
    conversationId: result.conversationId,
    turnIndex: entries.filter((e) => e.conversationId === result.conversationId).length,
    timestamp: new Date().toISOString(),
    question,
    answer: result.answer,
    trace: result.trace,
  };
  writeList(HISTORY_STORAGE_KEY, [...entries, entry], MAX_HISTORY_ENTRIES);
  return entry;
}

/** One row per conversation (its first turn), newest first. */
export function getHistorySummaries(limit: number): QueryHistorySummary[] {
  return readList<QueryHistoryEntry>(HISTORY_STORAGE_KEY)
    .filter((e) => e.turnIndex === 0)
    .slice(-limit)
    .reverse()
    .map((e) => ({
      id: e.id,
      conversationId: e.conversationId,
      turnIndex: e.turnIndex,
      timestamp: e.timestamp,
      question: e.question,
      answerPreview: e.answer.answer.slice(0, 200),
      citationCount: e.answer.citations.length,
      hasEvidence: e.answer.hasEvidence,
    }));
}

export function saveAuditEvents(events: AuditEvent[] | undefined): void {
  if (!events || events.length === 0) return;
  const existing = readList<AuditEvent>(AUDIT_STORAGE_KEY);
  writeList(AUDIT_STORAGE_KEY, [...existing, ...events], MAX_AUDIT_EVENTS);
}

/** Newest first. */
export function getAuditEvents(limit: number): AuditEvent[] {
  return readList<AuditEvent>(AUDIT_STORAGE_KEY).slice(-limit).reverse();
}
