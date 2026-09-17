import type { AuditEvent, McpInfo, QueryHistoryEntry, QueryHistorySummary, ResearchResult, TraceStep } from "./types";
import { getApiKey, getOrCreateClientId } from "./client-context";

// Requests go to /api/* — Vite's dev proxy (vite.config.ts) forwards
// these to the local HTTP bridge (server/src/http-server.ts) so there's
// never a hardcoded backend URL or CORS setup needed in dev.

// Every request carries the visitor's own Gemini key (if they've set one
// in Settings) and their anonymous client id, so the backend can use
// their key and scope their history/audit data to them — see
// client-context.ts and server/src/http-server.ts.
function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = { "X-Client-Id": getOrCreateClientId() };
  const apiKey = getApiKey();
  if (apiKey) headers["X-Gemini-Api-Key"] = apiKey;
  return headers;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { ...init, headers: { ...authHeaders(), ...init?.headers } });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || `Request to ${path} failed (${response.status}).`);
  }
  return response.json() as Promise<T>;
}

export function runResearch(question: string, conversationId?: string): Promise<ResearchResult> {
  return request<ResearchResult>("/api/research", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, conversationId }),
  });
}

/**
 * Streaming version: calls onStep as each agent node actually finishes
 * (real progress, not a fake timer), then resolves with the final result.
 * Returns an abort() function in case the caller navigates away early.
 */
export function streamResearch(
  question: string,
  conversationId: string | undefined,
  onStep: (step: TraceStep) => void,
): { result: Promise<ResearchResult>; abort: () => void } {
  const controller = new AbortController();

  const result = (async () => {
    const response = await fetch("/api/research/stream", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders() },
      body: JSON.stringify({ question, conversationId }),
      signal: controller.signal,
    });
    if (!response.ok || !response.body) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.error || `Streaming request failed (${response.status}).`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let finalResult: ResearchResult | undefined;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split("\n\n");
      buffer = frames.pop() ?? "";
      for (const frame of frames) {
        if (!frame.trim()) continue;
        const lines = frame.split("\n");
        const event = lines.find((l) => l.startsWith("event:"))?.slice(6).trim();
        const dataLine = lines.find((l) => l.startsWith("data:"))?.slice(5).trim();
        if (!dataLine) continue;
        const data = JSON.parse(dataLine);
        if (event === "step") onStep(data as TraceStep);
        else if (event === "done") finalResult = data as ResearchResult;
        else if (event === "error") throw new Error(data.error ?? "Streaming request failed.");
      }
    }

    if (!finalResult) throw new Error("Stream ended without a result.");
    return finalResult;
  })();

  return { result, abort: () => controller.abort() };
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

export function fetchConversation(id: string): Promise<{ conversationId: string; turns: QueryHistoryEntry[] }> {
  return request(`/api/conversation/${id}`);
}

export function fetchMcpInfo(): Promise<McpInfo> {
  return request("/api/mcp-info");
}

export function checkHealth(): Promise<{ ok: boolean; requiresApiKey: boolean }> {
  return request("/api/health");
}
