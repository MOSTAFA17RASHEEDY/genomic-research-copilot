import { z } from "zod";
import { getRecentQueries, getQueryById } from "../lib/query-history.js";

export const queryHistoryInputSchema = {
  limit: z
    .number()
    .int()
    .min(1)
    .max(200)
    .default(20)
    .describe("Maximum number of past queries to return, most recent first (1-200, default 20)."),
};

export const queryHistoryToolConfig = {
  title: "Query History",
  description:
    "Returns a summary of past research_query questions asked in this session/installation (question, " +
    "answer preview, citation count). Read-only, local only — no network calls.",
  inputSchema: queryHistoryInputSchema,
};

export async function queryHistoryHandler({ limit }: { limit: number }) {
  const queries = getRecentQueries(limit);
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify({ queryCount: queries.length, queries }, null, 2),
      },
    ],
    structuredContent: { queryCount: queries.length, queries },
  };
}

export const queryHistoryDetailInputSchema = {
  id: z.string().min(1).describe("The query history entry id (from query_history's results)."),
};

export const queryHistoryDetailToolConfig = {
  title: "Query History Detail",
  description: "Returns the full stored answer and reasoning trace for one past query, by id.",
  inputSchema: queryHistoryDetailInputSchema,
};

export async function queryHistoryDetailHandler({ id }: { id: string }) {
  const entry = getQueryById(id);
  if (!entry) {
    return {
      content: [{ type: "text" as const, text: `No query history entry found with id "${id}".` }],
      isError: true,
    };
  }
  return {
    content: [{ type: "text" as const, text: JSON.stringify(entry, null, 2) }],
    structuredContent: { ...entry },
  };
}
