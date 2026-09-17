import { config as loadDotenv } from "dotenv";
import { fileURLToPath } from "node:url";
import path from "node:path";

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

export const config = {
  geminiApiKey: requireEnv("GEMINI_API_KEY"),
  ncbiApiKey: process.env.NCBI_API_KEY || undefined,
  ncbiToolName: process.env.NCBI_TOOL_NAME || "genomic-research-copilot",
  ncbiContactEmail: process.env.NCBI_CONTACT_EMAIL || undefined,
};
