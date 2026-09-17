import express, { type Request } from "express";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { withAudit } from "./lib/tool-wrapper.js";
import { checkAndConsume } from "./lib/rate-limiter.js";
import { logEvent, loadPersistedEvents, getRecentEvents } from "./lib/audit-log.js";
import { loadPersistedQueries, getRecentQueries, getQueryById, getConversation } from "./lib/query-history.js";
import { runResearchQuery, streamResearchQuery, type ResearchQueryOptions } from "./tools/research-query.js";
import { config, MissingApiKeyError } from "./lib/config.js";
import { askGeminiToolConfig } from "./tools/ask-gemini.js";
import { pubmedSearchToolConfig } from "./tools/pubmed-search.js";
import { clinvarLookupToolConfig } from "./tools/clinvar-lookup.js";
import { researchQueryToolConfig } from "./tools/research-query.js";
import { auditLogToolConfig } from "./tools/audit-log.js";
import { queryHistoryToolConfig, queryHistoryDetailToolConfig } from "./tools/query-history.js";

// This is a thin HTTP bridge for the browser frontend (web/) — browsers
// can't speak MCP's stdio JSON-RPC protocol directly, so this exposes the
// exact same underlying functions (runResearchQuery, the audit log, query
// history) as plain REST endpoints instead of duplicating any logic.
// The real MCP server is mcp-server.ts; this is a separate process with
// its own independent rate-limit windows (in-memory, per-process — an
// acceptable tradeoff for a local single-user tool, not a shared-state
// server), but both share the same on-disk audit log / query history
// files, so history and audit entries from either surface show up in both
// — scoped per visitor (see below), so that sharing is invisible to them.
//
// This server is meant to be publishable: every visitor brings their own
// free Gemini API key (X-Gemini-Api-Key header, set via the web app's
// Settings page, never persisted server-side) rather than sharing one
// server-side key. X-Client-Id (a random id the browser generates once
// and keeps in localStorage — not a real account, just "this browser")
// scopes each visitor's query history and audit log to themselves, so
// one visitor never sees another's questions or activity.

const app = express();
app.use(express.json());

// Permissive CORS is fine here: there's no session/cookie auth to steal
// (the API key travels in a header the visitor's own browser attaches,
// same-origin or not, and is never stored server-side), and every
// response is already scoped to the caller's own X-Client-Id — a
// stricter CORS policy wouldn't add meaningful protection for this
// specific design, just friction for a page embedding this API from
// another origin.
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

function requestContext(req: Request): ResearchQueryOptions {
  const geminiApiKey = req.header("X-Gemini-Api-Key") || undefined;
  const clientId = req.header("X-Client-Id") || undefined;
  return { geminiApiKey, clientId };
}

const RESEARCH_RATE_LIMIT = { maxRequests: 8, windowMs: 60_000 };

const researchHandler = withAudit(
  "research_query_http",
  RESEARCH_RATE_LIMIT,
  async ({ question, conversationId, geminiApiKey, clientId }: { question: string } & ResearchQueryOptions) => {
    const result = await runResearchQuery(question, { conversationId, geminiApiKey, clientId });
    return {
      content: [{ type: "text" as const, text: JSON.stringify(result) }],
      structuredContent: { ...result },
    };
  },
);

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, requiresApiKey: !config.geminiApiKey });
});

app.post("/api/research", async (req, res) => {
  const question = typeof req.body?.question === "string" ? req.body.question : "";
  const conversationId = typeof req.body?.conversationId === "string" ? req.body.conversationId : undefined;
  if (!question.trim()) {
    res.status(400).json({ error: "Missing or empty 'question' field." });
    return;
  }
  try {
    const result = await researchHandler({ question, conversationId, ...requestContext(req) });
    if (result.isError) {
      res.status(429).json({ error: result.content[0]?.text ?? "Request failed." });
      return;
    }
    res.json(result.structuredContent);
  } catch (error) {
    if (error instanceof MissingApiKeyError) {
      res.status(400).json({ error: error.message, needsApiKey: true });
      return;
    }
    console.error("POST /api/research failed:", error);
    res.status(500).json({ error: error instanceof Error ? error.message : "Internal error." });
  }
});

// Streaming version of /api/research: emits a Server-Sent Event as each
// agent step actually finishes (real progress — "PubMed Search & Index
// completed in 4.4s", not a fake progress bar) and a final "done" event
// with the full answer. Rate-limited/audited the same way as the plain
// endpoint, just done by hand here since withAudit is shaped around a
// single McpToolResult return value, not a stream.
app.post("/api/research/stream", async (req, res) => {
  const question = typeof req.body?.question === "string" ? req.body.question : "";
  const conversationId = typeof req.body?.conversationId === "string" ? req.body.conversationId : undefined;
  const { geminiApiKey, clientId } = requestContext(req);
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
    res.status(429).json({ error: `Rate limit exceeded. Try again in ${retrySeconds}s.` });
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
    const result = await streamResearchQuery(question, { conversationId, geminiApiKey, clientId }, (step) =>
      send("step", step),
    );
    send("done", result);
    logEvent({
      type: "tool_call",
      tool: "research_query_http_stream",
      status: "ok",
      durationMs: Date.now() - start,
      message: "research_query_http_stream completed",
      clientId,
    });
  } catch (error) {
    logEvent({
      type: "tool_call",
      tool: "research_query_http_stream",
      status: "error",
      durationMs: Date.now() - start,
      message: `research_query_http_stream threw: ${error instanceof Error ? error.message : String(error)}`,
      clientId,
    });
    send("error", { error: error instanceof Error ? error.message : "Internal error." });
  } finally {
    res.end();
  }
});

app.get("/api/audit-log", (req, res) => {
  const limit = Number(req.query.limit) || 100;
  const { clientId } = requestContext(req);
  res.json({ events: getRecentEvents(limit, clientId) });
});

app.get("/api/history", (req, res) => {
  const limit = Number(req.query.limit) || 50;
  const { clientId } = requestContext(req);
  res.json({ queries: getRecentQueries(limit, clientId) });
});

app.get("/api/history/:id", (req, res) => {
  const { clientId } = requestContext(req);
  const entry = getQueryById(req.params.id, clientId);
  if (!entry) {
    res.status(404).json({ error: `No query history entry found with id "${req.params.id}".` });
    return;
  }
  res.json(entry);
});

app.get("/api/conversation/:id", (req, res) => {
  const { clientId } = requestContext(req);
  const turns = getConversation(req.params.id, clientId);
  if (turns.length === 0) {
    res.status(404).json({ error: `No conversation found with id "${req.params.id}".` });
    return;
  }
  res.json({ conversationId: req.params.id, turns });
});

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

const here = path.dirname(fileURLToPath(import.meta.url));
const mcpServerPath = path.resolve(here, "mcp-server.ts");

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

async function main() {
  await loadPersistedEvents();
  await loadPersistedQueries();
  app.listen(config.httpPort, () => {
    console.error(`genomic-research-copilot HTTP bridge listening on http://localhost:${config.httpPort}`);
    if (!config.geminiApiKey) {
      console.error("No server-side GEMINI_API_KEY set — running in bring-your-own-key mode (visitors use Settings).");
    }
  });
}

main().catch((error) => {
  console.error("Fatal error starting HTTP server:", error);
  process.exit(1);
});
