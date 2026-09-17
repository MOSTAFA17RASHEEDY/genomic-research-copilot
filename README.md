# Genomic Research Copilot

A small portfolio project: ask a question about a gene or genetic variant,
and an agent searches real PubMed literature and real ClinVar records,
then answers with visible, numbered citations back to the exact sources —
never an answer without evidence. It also runs as a real MCP server, so
Claude Desktop or Claude Code can use the same tools directly.

This is a **learning project**, not a clinical or diagnostic tool — nothing
here should inform an actual medical decision. But the pieces are real: real
PubMed/ClinVar data (via NCBI's public E-utilities API), a real LangGraph
agent, a real local vector database, and real defenses against prompt
injection — nothing here is mocked or simulated.

## Architecture

```
┌─────────────┐   ask question   ┌──────────────────┐   MCP (stdio)   ┌──────────────────┐
│   React     │ ────────────────▶│  HTTP bridge      │◀───────────────│  Claude Desktop/  │
│   UI        │◀──────────────── │  (http-server.ts) │                 │  Code, or any     │
│  (web/)     │  answer+citations│                    │                 │  MCP client        │
└─────────────┘                  └─────────┬─────────┘                 └─────────┬─────────┘
                                            │                                     │
                                            ▼                                     ▼
                                  ┌──────────────────────────────────────────────────┐
                                  │            LangGraph agent (server/src/agent/)     │
                                  │   planQuery → retrieveEvidence → synthesize        │
                                  └──────┬───────────────┬────────────────┬───────────┘
                                         │               │                │
                                         ▼               ▼                ▼
                                 ┌───────────────┐ ┌─────────────┐ ┌──────────────┐
                                 │ NCBI E-utils  │ │  LanceDB    │ │ Gemini API   │
                                 │ PubMed+ClinVar│ │ (local      │ │ (chat +      │
                                 │ (free, live)  │ │  vector db) │ │  embeddings) │
                                 └───────────────┘ └─────────────┘ └──────────────┘
```

The HTTP bridge and the MCP server (`mcp-server.ts`) are two separate,
independent entry points into the exact same agent and tools — no logic is
duplicated between them. Only one server process is a "real" MCP server
(stdio JSON-RPC); the HTTP bridge exists purely because a browser can't
speak that protocol directly.

Two independent projects, each with its own `package.json` (not an npm
workspace — see `PLAN.md` for why: a Windows/FAT32 issue with npm's
workspace symlinks):

| Layer | What it is | Details |
|---|---|---|
| [`server/`](server) | Node/TypeScript: the agent, MCP server, and HTTP bridge | LangGraph agent, MCP SDK, LanceDB, NCBI + Gemini clients |
| [`web/`](web) | React + TypeScript UI | Vite, Tailwind v4, design system from `stitch_genomic_evidence_copilot/` |

`PLAN.md` is the build log — every phase, decision, and real bug hit along
the way (including a genuine LangGraph fan-in bug found only through
browser testing), kept for anyone picking this project back up later.

## Quick start

**1. Get a free Gemini API key** at https://aistudio.google.com/apikey
(Google account, no payment info needed). Copy `.env.example` to `.env` in
the project root and paste it in as `GEMINI_API_KEY`.

*(Optional)* Get a free NCBI API key at
https://www.ncbi.nlm.nih.gov/account/settings/ → API Key Management to
raise the PubMed/ClinVar rate limit from 3 to 10 requests/second — the app
works fine without one, just a bit slower under heavy use. Add it as
`NCBI_API_KEY` in `.env`.

**2. Install dependencies** (each project separately):
```bash
cd server && npm install
cd ../web && npm install
```

**3. Run it as a web app** — two processes:
```bash
cd server && npm run http   # → http://localhost:4300
cd web && npm run dev       # → http://localhost:5173 (or next free port)
```
Open the frontend URL, ask a question like *"Is BRCA1 c.68_69delAG
pathogenic?"*, and watch it search real PubMed/ClinVar data live.

**4. Run it as a real MCP server** instead (for Claude Desktop/Code):
```bash
cd server && npm run mcp
```
Or point an MCP client's config directly at it, e.g. in Claude Desktop's
`claude_desktop_config.json`:
```json
{
  "mcpServers": {
    "genomic-research-copilot": {
      "command": "npx",
      "args": ["tsx", "/absolute/path/to/server/src/mcp-server.ts"],
      "env": { "GEMINI_API_KEY": "your-key-here" }
    }
  }
}
```
This exposes `research_query` (the main tool), plus `pubmed_search`,
`clinvar_lookup`, `ask_gemini`, `audit_log`, `query_history`, and
`query_history_detail` individually.

## What it actually does

1. **Plan** — a small Gemini call reads the question, checks it's actually
   about a gene/variant (declines politely otherwise), and pulls out the
   gene symbol, variant, and a focused PubMed search query.
2. **Retrieve** — searches real PubMed (via NCBI E-utilities) and embeds
   the abstracts with Gemini's embedding model into a local LanceDB vector
   store, so they can be ranked by actual semantic relevance to the
   question rather than just PubMed's own keyword ranking. Looks up the
   gene/variant in real ClinVar at the same time.
3. **Synthesize** — a second Gemini call writes an answer using *only* the
   retrieved sources, with inline `[1]`, `[2]` citation markers. Every
   citation carries a trust label — `confirmed` / `conflicting` /
   `limited_evidence` — computed deterministically from ClinVar's own
   review-status star rating where available, or the model's judgment
   (disclosed as such) for literature. If nothing relevant is found, it
   says so instead of guessing.

Along the way: retrieved content is scanned for prompt-injection attempts
and redacted before it reaches the model (not just labeled "untrusted" and
hoped for the best); direct jailbreak attempts against the agent itself are
blocked before any API call is spent on them; every tool call and security
event is logged to a local audit trail; and each tool is rate-limited to
protect the free API quotas from a runaway loop.

(Full plain-language walkthrough of both the design and the code, phase by
phase, is in `PLAN.md` — this README stays terse on purpose.)

## Tech stack

- **Agent**: LangChain.js + LangGraph, Google Gemini (chat + embeddings,
  free tier only)
- **MCP server**: official `@modelcontextprotocol/sdk`
- **Vector store**: LanceDB (embedded, local, no server/signup)
- **Literature/variant data**: NCBI E-utilities (PubMed + ClinVar), free,
  live, no scraping
- **HTTP bridge**: Express
- **Frontend**: React, TypeScript, Vite, Tailwind CSS v4, React Router

## Confirming it's free

Everything runs locally on your own machine — no cloud hosting, no paid
infrastructure anywhere:
- **Gemini**: free-tier API key only. The default model is a "-latest"
  alias tracking Google's current lite-tier flash model, chosen
  specifically because it has a much higher free daily request limit than
  the newest preview models (see `PLAN.md` for the quota numbers actually
  hit during testing).
- **NCBI E-utilities**: free and public; no key required (an optional free
  key just raises the rate limit).
- **LanceDB**: embedded, runs as a local file store — no server, no
  account, no cost.
- **No other service is called anywhere in this codebase.**
