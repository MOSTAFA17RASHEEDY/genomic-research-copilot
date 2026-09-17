import { appendFile, mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { config } from "./config.js";
import type { SynthesizedAnswer, TraceStep } from "../agent/types.js";

// Backs the "Query History" screen: every research_query call (question +
// full answer + reasoning trace), persisted as JSONL under the same
// NTFS-safe location as the audit log and LanceDB, so past research is
// still there after a restart.

export interface QueryHistoryEntry {
  id: string;
  timestamp: string;
  question: string;
  answer: SynthesizedAnswer;
  trace: TraceStep[];
}

export interface QueryHistorySummary {
  id: string;
  timestamp: string;
  question: string;
  answerPreview: string;
  citationCount: number;
  hasEvidence: boolean;
}

const MAX_IN_MEMORY = 200;
const entries: QueryHistoryEntry[] = [];
let nextId = 1;
let writeQueue: Promise<void> = Promise.resolve();
let dirEnsured = false;

async function ensureDir(): Promise<void> {
  if (dirEnsured) return;
  await mkdir(path.dirname(config.queryHistoryPath), { recursive: true });
  dirEnsured = true;
}

export function saveQuery(question: string, answer: SynthesizedAnswer, trace: TraceStep[]): QueryHistoryEntry {
  const entry: QueryHistoryEntry = {
    id: String(nextId++),
    timestamp: new Date().toISOString(),
    question,
    answer,
    trace,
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

export function getRecentQueries(limit = 50): QueryHistorySummary[] {
  return entries
    .slice(-limit)
    .reverse()
    .map((e) => ({
      id: e.id,
      timestamp: e.timestamp,
      question: e.question,
      answerPreview: e.answer.answer.slice(0, 200),
      citationCount: e.answer.citations.length,
      hasEvidence: e.answer.hasEvidence,
    }));
}

export function getQueryById(id: string): QueryHistoryEntry | undefined {
  return entries.find((e) => e.id === id);
}

/** Loads persisted history from disk into memory (call once at startup). */
export async function loadPersistedQueries(): Promise<void> {
  try {
    const text = await readFile(config.queryHistoryPath, "utf8");
    const lines = text.split("\n").filter(Boolean).slice(-MAX_IN_MEMORY);
    for (const line of lines) {
      try {
        const entry = JSON.parse(line) as QueryHistoryEntry;
        entries.push(entry);
        const idNum = Number(entry.id);
        if (Number.isFinite(idNum) && idNum >= nextId) nextId = idNum + 1;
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
