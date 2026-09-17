import type { AuditEvent, QueryHistoryEntry, QueryHistorySummary, ResearchResult } from "./types";

// Requests go to /api/* — Vite's dev proxy (vite.config.ts) forwards
// these to the local HTTP bridge (server/src/http-server.ts) so there's
// never a hardcoded backend URL or CORS setup needed in dev.

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, init);
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || `Request to ${path} failed (${response.status}).`);
  }
  return response.json() as Promise<T>;
}

export function runResearch(question: string): Promise<ResearchResult> {
  return request<ResearchResult>("/api/research", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
  });
}

export function fetchAuditLog(limit = 100): Promise<{ events: AuditEvent[] }> {
  return request(`/api/audit-log?limit=${limit}`);
}

export function fetchHistory(limit = 50): Promise<{ queries: QueryHistorySummary[] }> {
  return request(`/api/history?limit=${limit}`);
}

export function fetchHistoryEntry(id: string): Promise<QueryHistoryEntry> {
  return request(`/api/history/${id}`);
}
