import { config as loadDotenv } from "dotenv";
import { fileURLToPath } from "node:url";
import path from "node:path";
import os from "node:os";

// .env lives at the project root (one level above server/), not inside server/.
const here = path.dirname(fileURLToPath(import.meta.url));
const rootEnvPath = path.resolve(here, "../../../.env");
loadDotenv({ path: rootEnvPath });

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Missing required environment variable ${name}. Copy .env.example to .env at the project root and fill it in.`,
    );
  }
  return value;
}

/**
 * checkRequiredEnv(name) — call this from an entry point (mcp-server.ts)
 * that truly needs a server-side key. http-server.ts deliberately does
 * NOT require GEMINI_API_KEY at startup: it's meant to be publishable
 * with no server-side key at all, where every visitor brings their own
 * (see web/src/pages/SettingsPage.tsx) — config.geminiApiKey is then only
 * a local-dev convenience fallback, not a requirement.
 */
export function checkRequiredEnv(name: string): void {
  requireEnv(name);
}

/** Thrown when neither a per-request key nor a server fallback key exists. */
export class MissingApiKeyError extends Error {
  constructor() {
    super("No Gemini API key available. Add your free key in Settings, or set GEMINI_API_KEY on the server.");
    this.name = "MissingApiKeyError";
  }
}

/**
 * Every Gemini call in the app goes through this: a per-request visitor
 * key (from the HTTP bridge's X-Gemini-Api-Key header) always wins; the
 * server's own .env key is only a local-dev fallback. Throws a clear,
 * user-facing error instead of silently sending `undefined` to the API.
 */
export function resolveGeminiApiKey(requestApiKey?: string): string {
  const key = requestApiKey || config.geminiApiKey;
  if (!key) throw new MissingApiKeyError();
  return key;
}

// LanceDB needs a real NTFS-style filesystem for its atomic manifest
// commits (hard-link/rename semantics) — it fails with a cryptic
// "Incorrect function (os error 1)" on FAT32/exFAT. Defaulting to
// LOCALAPPDATA (always NTFS on a normal Windows install) sidesteps this
// regardless of which drive/filesystem the project itself lives on.
// Override with LANCEDB_PATH if you want it somewhere specific.
function appDataBase(): string {
  return process.env.LOCALAPPDATA || path.join(os.homedir(), ".local", "share");
}

function defaultLancedbPath(): string {
  return path.join(appDataBase(), "genomic-research-copilot", "lancedb");
}

function defaultAuditLogPath(): string {
  return path.join(appDataBase(), "genomic-research-copilot", "audit-log.jsonl");
}

function defaultQueryHistoryPath(): string {
  return path.join(appDataBase(), "genomic-research-copilot", "query-history.jsonl");
}

export const config = {
  // Optional here on purpose — see checkRequiredEnv() above. Per-request
  // visitor keys (HTTP bridge) take precedence over this everywhere it's
  // used; this is only a fallback for local single-user runs.
  geminiApiKey: process.env.GEMINI_API_KEY || undefined,
  ncbiApiKey: process.env.NCBI_API_KEY || undefined,
  ncbiToolName: process.env.NCBI_TOOL_NAME || "genomic-research-copilot",
  ncbiContactEmail: process.env.NCBI_CONTACT_EMAIL || undefined,
  lancedbPath: process.env.LANCEDB_PATH || defaultLancedbPath(),
  auditLogPath: process.env.AUDIT_LOG_PATH || defaultAuditLogPath(),
  queryHistoryPath: process.env.QUERY_HISTORY_PATH || defaultQueryHistoryPath(),
  httpPort: Number(process.env.HTTP_PORT || 4300),
  // Stateless mode, for serverless hosting (Vercel sets VERCEL=1 on its
  // own; STATELESS=1 forces it locally for testing). A serverless
  // function has no writable, persistent disk, so in this mode nothing is
  // ever written to disk: no LanceDB index (abstracts are ranked in
  // memory per question instead, see vector-store.ts) and no audit-log
  // file (events go to stderr, which the host keeps as its runtime logs,
  // and back to the visitor's browser with each response).
  stateless: process.env.VERCEL === "1" || process.env.STATELESS === "1",
};
