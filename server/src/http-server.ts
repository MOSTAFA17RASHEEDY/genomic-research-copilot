import express from "express";
import { withAudit } from "./lib/tool-wrapper.js";
import { loadPersistedEvents, getRecentEvents } from "./lib/audit-log.js";
import { loadPersistedQueries, getRecentQueries, getQueryById } from "./lib/query-history.js";
import { runResearchQuery } from "./tools/research-query.js";
import { config } from "./lib/config.js";

// This is a thin HTTP bridge for the browser frontend (web/) — browsers
// can't speak MCP's stdio JSON-RPC protocol directly, so this exposes the
// exact same underlying functions (runResearchQuery, the audit log, query
// history) as plain REST endpoints instead of duplicating any logic.
// The real MCP server is mcp-server.ts; this is a separate process with
// its own independent rate-limit windows (in-memory, per-process — an
// acceptable tradeoff for a local single-user tool, not a shared-state
// server), but both share the same on-disk audit log / query history
// files, so history and audit entries from either surface show up in both.

const app = express();
app.use(express.json());

// Permissive CORS is fine here: this only ever binds to localhost, has
// no auth/session state, and serves no multi-tenant data — the whole
// threat model a strict CORS policy defends against doesn't apply to a
// single-user local tool.
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") {
    res.sendStatus(204);
    return;
  }
  next();
});

const researchHandler = withAudit(
  "research_query_http",
  { maxRequests: 8, windowMs: 60_000 },
  async ({ question }: { question: string }) => {
    const result = await runResearchQuery(question);
    return {
      content: [{ type: "text" as const, text: JSON.stringify(result) }],
      structuredContent: { ...result },
    };
  },
);

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.post("/api/research", async (req, res) => {
  const question = typeof req.body?.question === "string" ? req.body.question : "";
  if (!question.trim()) {
    res.status(400).json({ error: "Missing or empty 'question' field." });
    return;
  }
  try {
    const result = await researchHandler({ question });
    if (result.isError) {
      res.status(429).json({ error: result.content[0]?.text ?? "Request failed." });
      return;
    }
    res.json(result.structuredContent);
  } catch (error) {
    console.error("POST /api/research failed:", error);
    res.status(500).json({ error: error instanceof Error ? error.message : "Internal error." });
  }
});

app.get("/api/audit-log", (req, res) => {
  const limit = Number(req.query.limit) || 100;
  res.json({ events: getRecentEvents(limit) });
});

app.get("/api/history", (req, res) => {
  const limit = Number(req.query.limit) || 50;
  res.json({ queries: getRecentQueries(limit) });
});

app.get("/api/history/:id", (req, res) => {
  const entry = getQueryById(req.params.id);
  if (!entry) {
    res.status(404).json({ error: `No query history entry found with id "${req.params.id}".` });
    return;
  }
  res.json(entry);
});

async function main() {
  await loadPersistedEvents();
  await loadPersistedQueries();
  app.listen(config.httpPort, () => {
    console.error(`genomic-research-copilot HTTP bridge listening on http://localhost:${config.httpPort}`);
  });
}

main().catch((error) => {
  console.error("Fatal error starting HTTP server:", error);
  process.exit(1);
});
