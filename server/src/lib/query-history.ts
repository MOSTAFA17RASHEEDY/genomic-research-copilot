import { appendFile, mkdir, readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { config } from "./config.js";
import type { SynthesizedAnswer, TraceStep } from "../agent/types.js";

// Backs the "Query History" screen: every research_query call (question +
// full answer + reasoning trace), persisted as JSONL under the same
// NTFS-safe location as the audit log and LanceDB, so past research is
// still there after a restart. Also backs follow-up chat: entries that
// belong to the same conversation share a conversationId, in turnIndex
// order, so a whole thread can be reloaded and continued.
//
// clientId scopes entries to the visitor who made them (HTTP bridge,
// X-Client-Id header) — undefined for local/MCP usage. Ids are random
// (not sequential) so they can't be enumerated/guessed, and lookups also
// check the requester's clientId actually matches before returning
// anything: two defenses, since this data (real questions someone asked)
// is exactly what a public multi-visitor deployment must not leak
// between visitors.

export interface QueryHistoryEntry {
  id: string;
  conversationId: string;
  turnIndex: number;
  timestamp: string;
  question: string;
  answer: SynthesizedAnswer;
  trace: TraceStep[];
  clientId?: string;
}

export interface QueryHistorySummary {
  id: string;
  conversationId: string;
  turnIndex: number;
  timestamp: string;
  question: string;
  answerPreview: string;
  citationCount: number;
  hasEvidence: boolean;
}

const MAX_IN_MEMORY = 500;
const entries: QueryHistoryEntry[] = [];
let writeQueue: Promise<void> = Promise.resolve();
let dirEnsured = false;

async function ensureDir(): Promise<void> {
  if (dirEnsured) return;
  await mkdir(path.dirname(config.queryHistoryPath), { recursive: true });
  dirEnsured = true;
}

/**
 * Saves a turn. Pass `conversationId` to append a follow-up to an
 * existing thread (turnIndex is computed automatically); omit it to
 * start a new conversation (the entry becomes its own conversationId).
 */
export function saveQuery(
  question: string,
  answer: SynthesizedAnswer,
  trace: TraceStep[],
  conversationId?: string,
  clientId?: string,
): QueryHistoryEntry {
  const id = randomUUID();
  const turnIndex = conversationId ? getConversation(conversationId, clientId).length : 0;
  const entry: QueryHistoryEntry = {
    id,
    conversationId: conversationId ?? id,
    turnIndex,
    timestamp: new Date().toISOString(),
    question,
    answer,
    trace,
    clientId,
  };

  entries.push(entry);
  if (entries.length > MAX_IN_MEMORY) entries.shift();

  writeQueue = writeQueue
    .then(async () => {
      await ensureDir();
      await appendFile(config.queryHistoryPath, `${JSON.stringify(entry)}\n`, "utf8");
    })
    .catch((err) => console.error("query-history: failed to persist entry:", err));

  return entry;
}

// clientId undefined -> only the shared "no client" bucket, never
// everyone's history — see the file header.
export function getRecentQueries(limit = 50, clientId?: string): QueryHistorySummary[] {
  // Only the first turn of each conversation shows up in the list — a
  // conversation is one row in history, opened to see the full thread.
  const firstTurns = entries.filter((e) => e.turnIndex === 0 && e.clientId === clientId);
  return firstTurns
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

/** Returns the entry only if it belongs to this clientId. */
export function getQueryById(id: string, clientId?: string): QueryHistoryEntry | undefined {
  return entries.find((e) => e.id === id && e.clientId === clientId);
}

/** All turns of a conversation belonging to this clientId, in order. */
export function getConversation(conversationId: string, clientId?: string): QueryHistoryEntry[] {
  return entries
    .filter((e) => e.conversationId === conversationId && e.clientId === clientId)
    .sort((a, b) => a.turnIndex - b.turnIndex);
}

/** Loads persisted history from disk into memory (call once at startup). */
export async function loadPersistedQueries(): Promise<void> {
  try {
    const text = await readFile(config.queryHistoryPath, "utf8");
    const lines = text.split("\n").filter(Boolean).slice(-MAX_IN_MEMORY);
    for (const line of lines) {
      try {
        const entry = JSON.parse(line) as QueryHistoryEntry;
        // Backward-compat for entries written before conversation support.
        entry.conversationId ??= entry.id;
        entry.turnIndex ??= 0;
        entries.push(entry);
      } catch {
        // Skip a corrupt line rather than fail startup over it.
      }
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
      console.error("query-history: failed to load persisted history:", err);
    }
  }
}
