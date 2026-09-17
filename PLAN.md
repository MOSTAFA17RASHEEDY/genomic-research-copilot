# Genomic Research Copilot — Build Plan

A separate, standalone project (not part of Bio Pipeline Dashboard): a
scientist asks a question about a gene or variant, an agent searches real
PubMed literature and ClinVar, and answers with visible citations back to
the real sources. Also runs as a real MCP server. This file tracks phases
so work can resume in a new session without re-deriving context.

## Decisions locked in
- **Everything free, no exceptions**: Google Gemini API free tier for both
  chat and embeddings (one key, no OpenAI/paid model), LanceDB (embedded,
  local, no server/signup) for the vector store, NCBI E-utilities (free)
  for PubMed + ClinVar. No cloud hosting — everything runs on the user's
  laptop. If anything would require payment, stop and say so instead of
  substituting a paid service.
- **UI design**: already generated via Stitch, saved in
  `stitch_genomic_evidence_copilot/`. `editorial_scientific_rigor/DESIGN.md`
  is the design system source of truth (light "editorial scientific
  publishing" theme — Source Serif 4 / IBM Plex Sans / JetBrains Mono,
  forest-green `#1F6F5C` verified / ochre `#C08A2E` attention / brick
  `#A6402E` alert accents, zero border-radius, hairline rules, no shadows).
  5 reference screens: query screen, answer + evidence screen, agent
  reasoning trace, query history, security & audit log. **Copy will be
  adapted** in Phase 5 to drop fictional flourishes the mockups show
  (SOC-2/HIPAA badges, cryptographic Merkle roots, "42 submissions"
  exactness) since this is a portfolio project, not an accredited clinical
  system — the visual system and citation/evidence layout stay as designed.
- **No npm workspaces**: tried it first (root `package.json` with
  `workspaces: ["server"]`), but `npm install` failed with
  `EISDIR ... syscall symlink` — a known Windows npm bug creating the
  workspace symlink, happens even from native PowerShell (not just Git
  Bash), not fixable without admin/Developer Mode. Fixed by dropping
  workspaces entirely: `server/` (and later `web/`) are independent npm
  projects with their own `package.json`/`node_modules`, same pattern
  as `Bio Pipeline Dashboard`'s `backend/`/`frontend/`.
- **Gemini model names**: the model landscape has moved since general
  training knowledge (now well into the Gemini 3.x family as of
  2026-09-17). Verified live against the actual key via
  `GET /v1beta/models`: using `gemini-flash-latest` (an alias that tracks
  Google's current recommended flash model, so this doesn't go stale
  again) for chat, and `gemini-embedding-001` for embeddings
  (`text-embedding-004` is retired/404).
- **Gemini latency**: `@langchain/google-genai`'s underlying SDK
  (`@google/generative-ai`, legacy package) had one very slow cold-start
  call (~95s) then normal ones (~13s), while raw `fetch`/`curl` to the
  same endpoint were consistently ~8-13s. Not a proxy issue (none set).
  Treated as free-tier cold-start variance, not a bug — MCP tool calls in
  the dev test client use a 120s timeout instead of the 60s default to
  give it room.

## Phase 0 — Design review
- [x] Read `stitch_genomic_evidence_copilot/editorial_scientific_rigor/DESIGN.md`
      (colors, typography, layout, component specs) and looked at all 5
      screen mockups (query screen, answer+evidence, reasoning trace,
      query history, audit log) to understand the citation/trust-label
      system before writing any backend code that needs to produce
      compatible data (trust labels: verified/attention/alert map to
      confirmed/conflicting/limited evidence from the spec).
- [x] Looked at `Bio Pipeline Dashboard/README.md` + `PLAN.md` for the
      documentation style/tone to match ("learning project" framing,
      architecture diagram, per-layer READMEs, phase-based build log).

## Phase 1 — Project scaffold + MCP fundamentals
- [x] `git init` at project root (was not a repo yet).
- [x] `server/` scaffolded: TypeScript, ESM (`"type": "module"`),
      `tsx` for dev/direct execution, `tsc` for builds.
- [x] Installed `@modelcontextprotocol/sdk`, `langchain`,
      `@langchain/core`, `@langchain/langgraph`, `@langchain/google-genai`,
      `zod`, `dotenv`.
- [x] `server/src/lib/config.ts` — loads `.env` from the project root
      (not `server/.env`) via `dotenv`, validates `GEMINI_API_KEY` is
      present, reads optional `NCBI_API_KEY`.
- [x] `server/src/lib/gemini.ts` — Gemini chat model factory
      (`gemini-flash-latest`, temperature 0) + the embedding model name
      constant for Phase 3.
- [x] `server/src/tools/ask-gemini.ts` — first MCP tool: takes a
      `question` string (zod-validated), sends it straight to Gemini, no
      retrieval. Exists purely to prove the wiring; superseded in
      relevance once Phase 2/3 add the real evidence tools.
- [x] `server/src/mcp-server.ts` — the actual MCP server
      (`McpServer` + `StdioServerTransport`), registers `ask_gemini`.
      Logs status to **stderr** only, never stdout (stdout is the
      JSON-RPC protocol channel over stdio — anything else written there
      corrupts it).
- [x] `server/src/dev-test-client.ts` — dev-only smoke test: spawns the
      MCP server as a real subprocess (same way Claude Desktop/Code
      would), connects an MCP `Client` over stdio, calls `listTools()`
      then `callTool("ask_gemini", ...)`, prints the result.
- [x] **Confirmed working end to end** (`npm run test:tool` inside
      `server/`): client connects, lists `['ask_gemini']`, calls it, gets
      back a real Gemini answer through the full MCP protocol round trip.
- [x] `.env.example` at project root documents `GEMINI_API_KEY` (required)
      and `NCBI_API_KEY`/`NCBI_TOOL_NAME`/`NCBI_CONTACT_EMAIL` (optional,
      for Phase 2). `.env` itself is gitignored.

## Phase 2 — Real data tools (not started)
- [ ] PubMed search/fetch tool via NCBI E-utilities (`esearch`/`efetch`).
- [ ] ClinVar lookup tool via NCBI E-utilities.
- [ ] Both registered as real MCP tools with proper zod input schemas.
- [ ] Respect NCBI rate limits (3/sec without a key, 10/sec with one).

## Phase 3 — Agentic RAG (not started)
- [ ] Embed retrieved literature passages with `gemini-embedding-001`,
      store/query in LanceDB (`server/data/lancedb/`, gitignored).
- [ ] LangGraph flow: retrieve -> verify against ClinVar -> synthesize
      answer with numbered citations.
- [ ] Each citation carries a trust label: confirmed / conflicting /
      limited evidence (matches the Stitch design's verified/attention/
      alert system).

## Phase 4 — Securing the pipeline (not started)
- [ ] Wrap retrieved document content as clearly-untrusted data, detect/
      strip embedded instructions before they reach the model (indirect
      prompt injection defense).
- [ ] Least-privilege scoping per tool.
- [ ] Input/output validation and sanitization.
- [ ] Basic rate limiting.
- [ ] Log every tool call + blocked/flagged security event (feeds the
      audit log screen in Phase 5).

## Phase 5 — Real UI + polish (not started)
- [ ] React/Tailwind frontend built from the Stitch screens, wired to the
      backend/agent.
- [ ] `README.md` (what it is, architecture, how to run, confirm it's
      free) matching `Bio Pipeline Dashboard`'s style.
- [ ] Confirm the whole thing runs locally at zero cost and works as a
      real MCP server (e.g. pluggable into Claude Desktop config).
