import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

// Dev-only smoke test: spawns our own MCP server as a subprocess (exactly
// like Claude Desktop/Code would) and calls the `ask_gemini` tool over the
// real MCP protocol, to prove the whole pipe works end to end:
// this process -> MCP client -> stdio -> MCP server -> Gemini API -> back.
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

  console.log("\nCalling ask_gemini...");
  const result = await client.callTool(
    {
      name: "ask_gemini",
      arguments: {
        question: "In one short sentence, what does the gene BRCA1 do?",
      },
    },
    undefined,
    // Gemini's free tier can be slow on a cold first request (observed
    // ~95s once, ~13s normally) — give it more room than the 60s default.
    { timeout: 120_000 },
  );

  console.log("\n--- Gemini response via MCP tool call ---");
  console.log(JSON.stringify(result, null, 2));

  await client.close();
}

main().catch((error) => {
  console.error("Test client failed:", error);
  process.exit(1);
});
