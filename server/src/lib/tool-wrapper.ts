import { checkAndConsume } from "./rate-limiter.js";
import { logEvent } from "./audit-log.js";

interface McpToolResult {
  content: { type: "text"; text: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
  [key: string]: unknown;
}

/**
 * Wraps an MCP tool handler with rate limiting and audit logging. Every
 * call is logged (ok/error/blocked), and calls beyond the per-tool limit
 * are rejected before the handler ever runs — no network/LLM calls spent
 * on a request we're refusing.
 */
export function withAudit<A>(
  toolName: string,
  limits: { maxRequests: number; windowMs: number },
  handler: (args: A) => Promise<McpToolResult>,
): (args: A) => Promise<McpToolResult> {
  return async (args: A) => {
    const rateLimit = checkAndConsume(toolName, limits.maxRequests, limits.windowMs);
    if (!rateLimit.allowed) {
      const retrySeconds = Math.ceil((rateLimit.retryAfterMs ?? 0) / 1000);
      logEvent({
        type: "rate_limited",
        tool: toolName,
        status: "blocked",
        message: `Rate limit exceeded for ${toolName} (max ${limits.maxRequests} per ${limits.windowMs / 1000}s)`,
        details: { retryAfterMs: rateLimit.retryAfterMs },
      });
      return {
        content: [
          {
            type: "text" as const,
            text: `Rate limit exceeded for ${toolName}. Try again in ${retrySeconds}s.`,
          },
        ],
        isError: true,
      };
    }

    const start = Date.now();
    try {
      const result = await handler(args);
      logEvent({
        type: "tool_call",
        tool: toolName,
        status: result.isError ? "error" : "ok",
        durationMs: Date.now() - start,
        message: result.isError ? `${toolName} returned an error result` : `${toolName} completed`,
      });
      return result;
    } catch (error) {
      logEvent({
        type: "tool_call",
        tool: toolName,
        status: "error",
        durationMs: Date.now() - start,
        message: `${toolName} threw: ${error instanceof Error ? error.message : String(error)}`,
      });
      throw error;
    }
  };
}
