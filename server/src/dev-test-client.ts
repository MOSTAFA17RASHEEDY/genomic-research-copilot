import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

// Dev-only smoke test: spawns our own MCP server as a subprocess (exactly
// like Claude Desktop/Code would) and calls each tool over the real MCP
// protocol, to prove the whole pipe works end to end for every tool:
// this process -> MCP client -> stdio -> MCP server -> real API -> back.
//
// Run with: npm run test:tool
async function main() {
  const transport = new StdioClientTransport({
    command: process.execPath, // current node binary
    args: ["--import", "tsx", "src/mcp-server.ts"],
    env: {
      ...(process.env as Record<string, string>),
    },
  });

  const client = new Client({ name: "dev-test-client", version: "0.1.0" });
  await client.connect(transport);

  console.log("Connected to MCP server. Listing tools...");
  const { tools } = await client.listTools();
  console.log(
    "Tools available:",
    tools.map((t) => t.name),
  );

  // Gemini's free tier can be slow on a cold first request (observed ~95s
  // once, ~13s normally) — give every call more room than the 60s default.
  const timeout = { timeout: 120_000 };

  console.log("\n=== ask_gemini ===");
  const geminiResult = await client.callTool(
    {
      name: "ask_gemini",
      arguments: { question: "In one short sentence, what does the gene BRCA1 do?" },
    },
    undefined,
    timeout,
  );
  console.log(JSON.stringify(geminiResult, null, 2));

  console.log("\n=== pubmed_search ===");
  const pubmedResult = await client.callTool(
    {
      name: "pubmed_search",
      arguments: { query: "BRCA1 pathogenic variant breast cancer risk", maxResults: 1 },
    },
    undefined,
    timeout,
  );
  console.log(JSON.stringify(pubmedResult, null, 2));

  console.log("\n=== clinvar_lookup ===");
  const clinvarResult = await client.callTool(
    {
      name: "clinvar_lookup",
      arguments: { query: "BRCA1 c.68_69delAG", maxResults: 2 },
    },
    undefined,
    timeout,
  );
  console.log(JSON.stringify(clinvarResult, null, 2));

  console.log("\n=== research_query (full agent) ===");
  const researchResult = await client.callTool(
    {
      name: "research_query",
      arguments: { question: "Is BRCA1 c.68_69delAG pathogenic?" },
    },
    undefined,
    timeout,
  );
  console.log(JSON.stringify(researchResult, null, 2));

  console.log("\n=== audit_log ===");
  const auditResult = await client.callTool(
    { name: "audit_log", arguments: { limit: 10 } },
    undefined,
    timeout,
  );
  console.log(JSON.stringify(auditResult, null, 2));

  await client.close();
}

main().catch((error) => {
  console.error("Test client failed:", error);
  process.exit(1);
});
