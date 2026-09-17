import { z } from "zod";
import { getRecentEvents } from "../lib/audit-log.js";

export const auditLogInputSchema = {
  limit: z
    .number()
    .int()
    .min(1)
    .max(500)
    .default(50)
    .describe("Maximum number of recent events to return, most recent first (1-500, default 50)."),
};

export const auditLogToolConfig = {
  title: "Security & Audit Log",
  description:
    "Returns recent tool-call and security events: every tool invocation (ok/error), every rate-limit " +
    "block, and every prompt-injection detection (blocked input or redacted retrieved content). " +
    "Least-privilege by design: this tool only reads the local, already-collected log — it makes no " +
    "network calls and cannot trigger any other tool or action.",
  inputSchema: auditLogInputSchema,
};

export async function auditLogHandler({ limit }: { limit: number }) {
  const events = getRecentEvents(limit);
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify({ eventCount: events.length, events }, null, 2),
      },
    ],
    structuredContent: { eventCount: events.length, events },
  };
}
