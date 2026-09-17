import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { askGeminiHandler, askGeminiToolConfig } from "./tools/ask-gemini.js";
import { pubmedSearchHandler, pubmedSearchToolConfig } from "./tools/pubmed-search.js";
import { clinvarLookupHandler, clinvarLookupToolConfig } from "./tools/clinvar-lookup.js";
import { researchQueryHandler, researchQueryToolConfig } from "./tools/research-query.js";
import { auditLogHandler, auditLogToolConfig } from "./tools/audit-log.js";
import {
  queryHistoryHandler,
  queryHistoryToolConfig,
  queryHistoryDetailHandler,
  queryHistoryDetailToolConfig,
} from "./tools/query-history.js";
import { withAudit } from "./lib/tool-wrapper.js";
import { loadPersistedEvents } from "./lib/audit-log.js";
import { loadPersistedQueries } from "./lib/query-history.js";
import { checkRequiredEnv } from "./lib/config.js";

// This file is the actual MCP server: it speaks the MCP protocol over
// stdio, so it can be launched directly by Claude Desktop/Code or any
// other MCP client. Run it with `npm run mcp`, or point an MCP client's
// config at `node dist/mcp-server.js` after `npm run build`.
//
// Unlike http-server.ts (which is meant to be publishable, bring-your-
// own-key), this is a local single-user tool — there's no per-request
// visitor to ask for a key, so it needs its own from .env.
checkRequiredEnv("GEMINI_API_KEY");

const server = new McpServer({
  name: "genomic-research-copilot",
  version: "0.1.0",
});

// Every tool is rate-limited and every call is logged (see
// lib/tool-wrapper.ts, lib/rate-limiter.ts, lib/audit-log.ts). Limits are
// per-tool, in requests per minute — this is a single-user local tool, so
// these exist to protect the free Gemini/NCBI quotas from a runaway loop,
// not to police multiple users.
server.registerTool(
  "ask_gemini",
  askGeminiToolConfig,
  withAudit("ask_gemini", { maxRequests: 15, windowMs: 60_000 }, askGeminiHandler),
);
server.registerTool(
  "pubmed_search",
  pubmedSearchToolConfig,
  withAudit("pubmed_search", { maxRequests: 20, windowMs: 60_000 }, pubmedSearchHandler),
);
server.registerTool(
  "clinvar_lookup",
  clinvarLookupToolConfig,
  withAudit("clinvar_lookup", { maxRequests: 20, windowMs: 60_000 }, clinvarLookupHandler),
);
server.registerTool(
  "research_query",
  researchQueryToolConfig,
  // Lower limit: this is the composite tool (a Gemini call, PubMed calls,
  // a ClinVar call, and a second Gemini call, all per invocation), so it
  // burns through the free-tier daily quota fastest.
  withAudit("research_query", { maxRequests: 8, windowMs: 60_000 }, researchQueryHandler),
);
server.registerTool(
  "audit_log",
  auditLogToolConfig,
  // Cheap, local, read-only — generous limit.
  withAudit("audit_log", { maxRequests: 60, windowMs: 60_000 }, auditLogHandler),
);
server.registerTool(
  "query_history",
  queryHistoryToolConfig,
  withAudit("query_history", { maxRequests: 60, windowMs: 60_000 }, queryHistoryHandler),
);
server.registerTool(
  "query_history_detail",
  queryHistoryDetailToolConfig,
  withAudit("query_history_detail", { maxRequests: 60, windowMs: 60_000 }, queryHistoryDetailHandler),
);

async function main() {
  await loadPersistedEvents();
  await loadPersistedQueries();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // Nothing is written to stdout here on purpose: stdout is the MCP
  // protocol channel over stdio, so any stray console.log would corrupt
  // the JSON-RPC stream. Status goes to stderr instead.
  console.error("genomic-research-copilot MCP server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error starting MCP server:", error);
  process.exit(1);
});
