import { appendFile, mkdir, readFile } from "node:fs/promises";
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { config } from "./config.js";

// Every tool call and every security-relevant event (blocked input,
// redacted content, rate limit hit) is logged here. Where it goes depends
// on the surface:
//
// - Local / MCP: persisted as JSONL on disk (same NTFS-safe location as
//   LanceDB, see config.ts) so history survives restarts, plus an
//   in-memory ring buffer for fast reads. The MCP audit_log tool reads it.
// - HTTP bridge (web app): each request collects its own events (see
//   collectAuditEvents) and returns them to the visitor's browser, which
//   keeps that visitor's audit log in localStorage. The server never has
//   to store or serve one visitor's activity to anyone.
// - Stateless mode (Vercel): nothing is written to disk; every event is
//   also printed to stderr as one JSON line, which the host keeps as its
//   runtime logs, so the deployer still sees security events.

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
  // Which visitor this event belongs to (HTTP bridge, X-Client-Id header)
  // — undefined for local/MCP usage, where there's no visitor concept.
  clientId?: string;
}

const MAX_IN_MEMORY = 500;
const buffer: AuditEvent[] = [];
let writeQueue: Promise<void> = Promise.resolve();
let dirEnsured = false;

// The events logged during the current HTTP request, if any. Async
// context follows the request through every await, including the agent's
// nodes, so a security flag raised deep inside synthesize still lands in
// the right visitor's list without threading an argument through.
const requestEvents = new AsyncLocalStorage<AuditEvent[]>();

/** Runs fn and collects every event it logs, for returning to the caller. */
export function collectAuditEvents<T>(events: AuditEvent[], fn: () => T): T {
  return requestEvents.run(events, fn);
}

async function ensureDir(): Promise<void> {
  if (dirEnsured) return;
  await mkdir(path.dirname(config.auditLogPath), { recursive: true });
  dirEnsured = true;
}

// Truncate long free-text fields (e.g. a redacted PubMed abstract) before
// persisting — the log is for auditing what happened, not for storing
// full copies of retrieved documents.
function truncate(value: unknown, max = 300): unknown {
  if (typeof value === "string" && value.length > max) return `${value.slice(0, max)}… (truncated)`;
  return value;
}

export function logEvent(event: Omit<AuditEvent, "id" | "timestamp">): AuditEvent {
  const full: AuditEvent = {
    // Random, not a counter: events from different serverless instances
    // end up side by side in one browser's log and must not collide.
    id: randomUUID(),
    timestamp: new Date().toISOString(),
    ...event,
    details: event.details
      ? Object.fromEntries(Object.entries(event.details).map(([k, v]) => [k, truncate(v)]))
      : undefined,
  };

  requestEvents.getStore()?.push(full);

  if (config.stateless) {
    // stderr, not stdout: stdout is reserved for the MCP protocol.
    console.error(`[audit] ${JSON.stringify(full)}`);
    return full;
  }

  buffer.push(full);
  if (buffer.length > MAX_IN_MEMORY) buffer.shift();

  // Fire-and-forget, but serialized so concurrent tool calls don't
  // interleave partial writes. Never let a logging failure break the
  // tool call it's logging — stderr only, matching mcp-server.ts's rule
  // that stdout is reserved for the MCP protocol.
  writeQueue = writeQueue
    .then(async () => {
      await ensureDir();
      await appendFile(config.auditLogPath, `${JSON.stringify(full)}\n`, "utf8");
    })
    .catch((err) => console.error("audit-log: failed to persist event:", err));

  return full;
}

// clientId undefined -> only the shared "no client" bucket (local/MCP
// usage), never everyone's data — a caller has to actually present a
// clientId to see that client's own entries. See AuditEvent.clientId.
export function getRecentEvents(limit = 100, clientId?: string): AuditEvent[] {
  return buffer
    .filter((e) => e.clientId === clientId)
    .slice(-limit)
    .reverse();
}

/** Loads persisted history from disk into the in-memory buffer (call once at startup). */
export async function loadPersistedEvents(): Promise<void> {
  if (config.stateless) return;
  try {
    const text = await readFile(config.auditLogPath, "utf8");
    const lines = text.split("\n").filter(Boolean).slice(-MAX_IN_MEMORY);
    for (const line of lines) {
      try {
        buffer.push(JSON.parse(line) as AuditEvent);
      } catch {
        // Skip a corrupt line rather than fail startup over it.
      }
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
      console.error("audit-log: failed to load persisted history:", err);
    }
  }
}
