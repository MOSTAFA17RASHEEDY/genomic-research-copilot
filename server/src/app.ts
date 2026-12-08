import express, { type Request, type Response } from "express";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { withAudit } from "./lib/tool-wrapper.js";
import { checkAndConsume } from "./lib/rate-limiter.js";
import { logEvent, collectAuditEvents, type AuditEvent } from "./lib/audit-log.js";
import { redactInjectionAttempts } from "./lib/prompt-injection.js";
import { runResearchQuery, streamResearchQuery, type ResearchQueryOptions } from "./tools/research-query.js";
import type { ConversationTurn } from "./agent/state.js";
import { config, MissingApiKeyError } from "./lib/config.js";
import { askGeminiToolConfig } from "./tools/ask-gemini.js";
import { pubmedSearchToolConfig } from "./tools/pubmed-search.js";
import { clinvarLookupToolConfig } from "./tools/clinvar-lookup.js";
import { researchQueryToolConfig } from "./tools/research-query.js";
import { auditLogToolConfig } from "./tools/audit-log.js";
import { queryHistoryToolConfig, queryHistoryDetailToolConfig } from "./tools/query-history.js";

// The HTTP API behind the browser frontend (web/). Browsers can't speak
// MCP's stdio JSON-RPC protocol, so this exposes the same underlying
// functions as plain REST endpoints instead of duplicating any logic. The
// real MCP server is mcp-server.ts.
//
// This app is stateless toward visitors: it stores nothing about them.
// Each visitor's query history and audit log live in their own browser
// (localStorage). A research request carries the earlier turns of its
// conversation in its body, and every response carries the audit events
// that request produced, for the browser to add to its log. That is what
// lets it run on serverless hosting (Vercel) with no database, and it
// also means one visitor can never see another's questions: the server
// has nothing to show.
//
// Every visitor brings their own free Gemini API key (X-Gemini-Api-Key
// header, set on the web app's Settings page, never stored server-side).
// X-Client-Id is a random id the browser generates once; it only scopes
// rate limits and tags log lines now.
//
// Exported, not listened on here: http-server.ts listens for local runs,
// and Vercel imports this module directly as its Express entrypoint.

const app = express();
app.use(express.json({ limit: "200kb" }));

// Permissive CORS is fine here: there's no session/cookie auth to steal
// (the API key travels in a header the visitor's own browser attaches,
// and is never stored server-side), and the server holds no per-visitor
// data a cross-origin page could read.
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Gemini-Api-Key, X-Client-Id");
  if (req.method === "OPTIONS") {
    res.sendStatus(204);
    return;
  }
  next();
});

function requestContext(req: Request): Pick<ResearchQueryOptions, "geminiApiKey" | "clientId"> {
  const geminiApiKey = req.header("X-Gemini-Api-Key") || undefined;
  const clientId = req.header("X-Client-Id") || undefined;
  return { geminiApiKey, clientId };
}

// Rate limits are kept in memory, per process. On serverless hosting each
// instance has its own counters, so this caps a runaway loop rather than
// enforcing an exact global quota.
const RESEARCH_RATE_LIMIT = { maxRequests: 8, windowMs: 60_000 };

const MAX_HISTORY_TURNS = 10;
const MAX_HISTORY_QUESTION_CHARS = 500;
const MAX_HISTORY_ANSWER_CHARS = 4000;

/**
 * Earlier conversation turns now come from the browser, so they are
 * untrusted input that will be placed in the prompt: keep only well-formed
 * turns, cap their number and length, and redact injection phrasing the
 * same way retrieved literature is redacted (see prompt-injection.ts).
 */
function parseConversationHistory(raw: unknown, clientId: string | undefined): ConversationTurn[] {
  if (!Array.isArray(raw)) return [];
  const redactions: string[] = [];
  const turns = raw
    .slice(-MAX_HISTORY_TURNS)
    .filter(
      (t): t is ConversationTurn =>
        !!t && typeof t === "object" && typeof t.question === "string" && typeof t.answer === "string",
    )
    .map((t) => {
      const question = redactInjectionAttempts(t.question.slice(0, MAX_HISTORY_QUESTION_CHARS));
      const answer = redactInjectionAttempts(t.answer.slice(0, MAX_HISTORY_ANSWER_CHARS));
      redactions.push(...question.matches, ...answer.matches);
      return { question: question.text, answer: answer.text };
    });
  if (redactions.length > 0) {
    logEvent({
      type: "security_flag",
      tool: "research_query_http",
      status: "redacted",
      message: "Redacted injection phrasing found in conversation history sent by the browser.",
      details: { matches: redactions.join("; ") },
      clientId,
    });
  }
  return turns;
}

interface ResearchBody {
  question: string;
  conversationId: string | undefined;
  conversationHistory: ConversationTurn[];
}

function parseResearchBody(req: Request, clientId: string | undefined): ResearchBody {
  const body = req.body ?? {};
  return {
    question: typeof body.question === "string" ? body.question : "",
    conversationId: typeof body.conversationId === "string" ? body.conversationId : undefined,
    conversationHistory: parseConversationHistory(body.conversationHistory, clientId),
  };
}

const researchHandler = withAudit(
  "research_query_http",
  RESEARCH_RATE_LIMIT,
  async ({ question, ...options }: { question: string } & ResearchQueryOptions) => {
    const result = await runResearchQuery(question, { ...options, recordHistory: false });
    return {
      content: [{ type: "text" as const, text: JSON.stringify(result) }],
      structuredContent: { ...result },
    };
  },
);

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, requiresApiKey: !config.geminiApiKey });
});

app.post("/api/research", (req, res) => {
  const auditEvents: AuditEvent[] = [];
  return collectAuditEvents(auditEvents, () => handleResearch(req, res, auditEvents));
});

async function handleResearch(req: Request, res: Response, auditEvents: AuditEvent[]): Promise<void> {
  const context = requestContext(req);
  const { question, conversationId, conversationHistory } = parseResearchBody(req, context.clientId);
  if (!question.trim()) {
    res.status(400).json({ error: "Missing or empty 'question' field." });
    return;
  }
  try {
    const result = await researchHandler({ question, conversationId, conversationHistory, ...context });
    if (result.isError) {
      res.status(429).json({ error: result.content[0]?.text ?? "Request failed.", auditEvents });
      return;
    }
    res.json({ ...result.structuredContent, auditEvents });
  } catch (error) {
    if (error instanceof MissingApiKeyError) {
      res.status(400).json({ error: error.message, needsApiKey: true });
      return;
    }
    console.error("POST /api/research failed:", error);
    res.status(500).json({ error: error instanceof Error ? error.message : "Internal error.", auditEvents });
  }
}

// Streaming version of /api/research: emits a Server-Sent Event as each
// agent step actually finishes (real progress — "PubMed Search & Index
// completed in 4.4s", not a fake progress bar) and a final "done" event
// with the full answer. Rate-limited/audited the same way as the plain
// endpoint, just done by hand here since withAudit is shaped around a
// single McpToolResult return value, not a stream.
app.post("/api/research/stream", (req, res) => {
  const auditEvents: AuditEvent[] = [];
  return collectAuditEvents(auditEvents, () => handleResearchStream(req, res, auditEvents));
});

async function handleResearchStream(req: Request, res: Response, auditEvents: AuditEvent[]): Promise<void> {
  const { geminiApiKey, clientId } = requestContext(req);
  const { question, conversationId, conversationHistory } = parseResearchBody(req, clientId);
  if (!question.trim()) {
    res.status(400).json({ error: "Missing or empty 'question' field." });
    return;
  }
  if (!geminiApiKey && !config.geminiApiKey) {
    res.status(400).json({ error: new MissingApiKeyError().message, needsApiKey: true });
    return;
  }

  const rateLimitKey = clientId ? `research_query_http_stream:${clientId}` : "research_query_http_stream";
  const rateLimit = checkAndConsume(rateLimitKey, RESEARCH_RATE_LIMIT.maxRequests, RESEARCH_RATE_LIMIT.windowMs);
  if (!rateLimit.allowed) {
    const retrySeconds = Math.ceil((rateLimit.retryAfterMs ?? 0) / 1000);
    logEvent({
      type: "rate_limited",
      tool: "research_query_http_stream",
      status: "blocked",
      message: `Rate limit exceeded for research_query_http_stream`,
      details: { retryAfterMs: rateLimit.retryAfterMs },
      clientId,
    });
    res.status(429).json({ error: `Rate limit exceeded. Try again in ${retrySeconds}s.`, auditEvents });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  const send = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  const start = Date.now();
  try {
    const result = await streamResearchQuery(
      question,
      { conversationId, conversationHistory, geminiApiKey, clientId, recordHistory: false },
      (step) => send("step", step),
    );
    logEvent({
      type: "tool_call",
      tool: "research_query_http_stream",
      status: "ok",
      durationMs: Date.now() - start,
      message: "research_query_http_stream completed",
      clientId,
    });
    send("done", { ...result, auditEvents });
  } catch (error) {
    logEvent({
      type: "tool_call",
      tool: "research_query_http_stream",
      status: "error",
      durationMs: Date.now() - start,
      message: `research_query_http_stream threw: ${error instanceof Error ? error.message : String(error)}`,
      clientId,
    });
    send("error", { error: error instanceof Error ? error.message : "Internal error.", auditEvents });
  } finally {
    res.end();
  }
}

// Registered tool configs, so the "how to connect MCP" tab always lists
// the real, currently-registered tools rather than a hand-maintained
// duplicate list that can drift out of sync with mcp-server.ts.
const MCP_TOOLS = [
  { name: "research_query", ...researchQueryToolConfig },
  { name: "pubmed_search", ...pubmedSearchToolConfig },
  { name: "clinvar_lookup", ...clinvarLookupToolConfig },
  { name: "ask_gemini", ...askGeminiToolConfig },
  { name: "audit_log", ...auditLogToolConfig },
  { name: "query_history", ...queryHistoryToolConfig },
  { name: "query_history_detail", ...queryHistoryDetailToolConfig },
];

// The MCP server runs on the visitor's own machine from their own copy
// of the repo, so a deployed server's file path would mean nothing to
// them: show a placeholder there, and the real path when run locally.
const here = path.dirname(fileURLToPath(import.meta.url));
const mcpServerPath = config.stateless
  ? "/absolute/path/to/genomic-evidence-copilot/server/src/mcp-server.ts"
  : path.resolve(here, "mcp-server.ts");

app.get("/api/mcp-info", (_req, res) => {
  res.json({
    tools: MCP_TOOLS.map((t) => ({ name: t.name, title: t.title, description: t.description })),
    claudeDesktopConfig: {
      mcpServers: {
        "genomic-research-copilot": {
          command: "npx",
          args: ["tsx", mcpServerPath],
          env: { GEMINI_API_KEY: "your-key-here", NCBI_API_KEY: "optional" },
        },
      },
    },
    runCommand: "npm run mcp",
    serverPath: mcpServerPath,
  });
});

export default app;
