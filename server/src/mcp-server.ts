import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { askGeminiHandler, askGeminiToolConfig } from "./tools/ask-gemini.js";
import { pubmedSearchHandler, pubmedSearchToolConfig } from "./tools/pubmed-search.js";
import { clinvarLookupHandler, clinvarLookupToolConfig } from "./tools/clinvar-lookup.js";
import { researchQueryHandler, researchQueryToolConfig } from "./tools/research-query.js";

// This file is the actual MCP server: it speaks the MCP protocol over
// stdio, so it can be launched directly by Claude Desktop/Code or any
// other MCP client. Run it with `npm run mcp`, or point an MCP client's
// config at `node dist/mcp-server.js` after `npm run build`.

const server = new McpServer({
  name: "genomic-research-copilot",
  version: "0.1.0",
});

server.registerTool("ask_gemini", askGeminiToolConfig, askGeminiHandler);
server.registerTool("pubmed_search", pubmedSearchToolConfig, pubmedSearchHandler);
server.registerTool("clinvar_lookup", clinvarLookupToolConfig, clinvarLookupHandler);
server.registerTool("research_query", researchQueryToolConfig, researchQueryHandler);

async function main() {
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
