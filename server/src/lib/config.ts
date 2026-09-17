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
  geminiApiKey: requireEnv("GEMINI_API_KEY"),
  ncbiApiKey: process.env.NCBI_API_KEY || undefined,
  ncbiToolName: process.env.NCBI_TOOL_NAME || "genomic-research-copilot",
  ncbiContactEmail: process.env.NCBI_CONTACT_EMAIL || undefined,
  lancedbPath: process.env.LANCEDB_PATH || defaultLancedbPath(),
  auditLogPath: process.env.AUDIT_LOG_PATH || defaultAuditLogPath(),
  queryHistoryPath: process.env.QUERY_HISTORY_PATH || defaultQueryHistoryPath(),
  httpPort: Number(process.env.HTTP_PORT || 4300),
};
