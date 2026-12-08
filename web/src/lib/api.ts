import type { AuditEvent, McpInfo, QueryHistoryEntry, QueryHistorySummary, ResearchResult, TraceStep } from "./types";
import { getApiKey, getOrCreateClientId } from "./client-context";
import { getAuditEvents, getConversationTurns, getHistorySummaries, saveAuditEvents, saveTurn } from "./local-store";

// Requests go to /api/* — Vite's dev proxy (vite.config.ts) forwards
// these to the local HTTP bridge (server/src/http-server.ts) so there's
// never a hardcoded backend URL or CORS setup needed in dev.

// Every request carries the visitor's own Gemini key (if they've set one
// in Settings) and their anonymous client id, which the backend uses for
// per-visitor rate limits — see client-context.ts and server/src/app.ts.
//
// Query history and the audit log are kept in this browser, not on the
// server (see local-store.ts): research responses carry the answer and
// that request's audit events, and this file saves both.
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
    saveAuditEvents(body.auditEvents);
    throw new Error(body.error || `Request to ${path} failed (${response.status}).`);
  }
  return response.json() as Promise<T>;
}

// The body the server needs for a question: earlier turns of the
// conversation go along with it, since the server keeps no history.
function researchBody(question: string, conversationId: string | undefined): string {
  const conversationHistory = conversationId
    ? getConversationTurns(conversationId).map((t) => ({ question: t.question, answer: t.answer.answer }))
    : [];
  return JSON.stringify({ question, conversationId, conversationHistory });
}

// Saves a finished turn and its audit events in this browser.
function recordResult(question: string, result: ResearchResult & { auditEvents?: AuditEvent[] }): ResearchResult {
  const { auditEvents, ...rest } = result;
  saveAuditEvents(auditEvents);
  saveTurn(question, rest);
  return rest;
}

export async function runResearch(question: string, conversationId?: string): Promise<ResearchResult> {
  const result = await request<ResearchResult & { auditEvents?: AuditEvent[] }>("/api/research", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: researchBody(question, conversationId),
  });
  return recordResult(question, result);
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
      body: researchBody(question, conversationId),
      signal: controller.signal,
    });
    if (!response.ok || !response.body) {
      const body = await response.json().catch(() => ({}));
      saveAuditEvents(body.auditEvents);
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
        else if (event === "done") finalResult = recordResult(question, data);
        else if (event === "error") {
          saveAuditEvents(data.auditEvents);
          throw new Error(data.error ?? "Streaming request failed.");
        }
      }
    }

    if (!finalResult) throw new Error("Stream ended without a result.");
    return finalResult;
  })();

  return { result, abort: () => controller.abort() };
}

// These read this browser's own storage (see local-store.ts). They stay
// async so the pages don't depend on where the data lives.
export async function fetchAuditLog(limit = 100): Promise<{ events: AuditEvent[] }> {
  return { events: getAuditEvents(limit) };
}

export async function fetchHistory(limit = 50): Promise<{ queries: QueryHistorySummary[] }> {
  return { queries: getHistorySummaries(limit) };
}

export async function fetchConversation(id: string): Promise<{ conversationId: string; turns: QueryHistoryEntry[] }> {
  const turns = getConversationTurns(id);
  if (turns.length === 0) throw new Error("This conversation isn't saved in this browser.");
  return { conversationId: id, turns };
}

export function fetchMcpInfo(): Promise<McpInfo> {
  return request("/api/mcp-info");
}

export function checkHealth(): Promise<{ ok: boolean; requiresApiKey: boolean }> {
  return request("/api/health");
}
