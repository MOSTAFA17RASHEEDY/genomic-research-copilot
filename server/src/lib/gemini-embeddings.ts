import { Embeddings, type EmbeddingsParams } from "@langchain/core/embeddings";
import { config } from "./config.js";
import { GEMINI_EMBEDDING_MODEL } from "./gemini.js";

// Direct REST calls instead of @langchain/google-genai's embeddings class:
// verified live that its documented `taskType` support is explicitly
// scoped to the old "embedding-001" model, and we need RETRIEVAL_DOCUMENT
// vs RETRIEVAL_QUERY task types on "gemini-embedding-001" for good
// retrieval quality (a passage and a question about it should embed
// differently). Confirmed this REST shape works directly against the API.
const EMBED_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_EMBEDDING_MODEL}`;

// 768 instead of the model's full 3072 dimensions: plenty of quality for
// this project's scale, and a quarter of the storage/compute in LanceDB.
const OUTPUT_DIMENSIONALITY = 768;

type GeminiTaskType = "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY";

interface EmbedContentResponse {
  embedding: { values: number[] };
}

interface BatchEmbedContentsResponse {
  embeddings: { values: number[] }[];
}

async function embedOne(text: string, taskType: GeminiTaskType): Promise<number[]> {
  const response = await fetch(`${EMBED_URL}:embedContent?key=${config.geminiApiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      content: { parts: [{ text }] },
      taskType,
      outputDimensionality: OUTPUT_DIMENSIONALITY,
    }),
  });
  if (!response.ok) {
    throw new Error(`Gemini embedContent failed (${response.status}): ${await response.text()}`);
  }
  const data = (await response.json()) as EmbedContentResponse;
  return data.embedding.values;
}

async function embedBatch(texts: string[], taskType: GeminiTaskType): Promise<number[][]> {
  if (texts.length === 0) return [];
  const response = await fetch(`${EMBED_URL}:batchEmbedContents?key=${config.geminiApiKey}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      requests: texts.map((text) => ({
        model: `models/${GEMINI_EMBEDDING_MODEL}`,
        content: { parts: [{ text }] },
        taskType,
        outputDimensionality: OUTPUT_DIMENSIONALITY,
      })),
    }),
  });
  if (!response.ok) {
    throw new Error(`Gemini batchEmbedContents failed (${response.status}): ${await response.text()}`);
  }
  const data = (await response.json()) as BatchEmbedContentsResponse;
  return data.embeddings.map((e) => e.values);
}

// Gemini's batch endpoint accepts many requests per call, but we keep
// batches modest to stay well inside free-tier payload/latency limits.
const BATCH_SIZE = 20;

export class GeminiEmbeddings extends Embeddings {
  constructor(params: EmbeddingsParams = {}) {
    super(params);
  }

  async embedQuery(text: string): Promise<number[]> {
    return embedOne(text, "RETRIEVAL_QUERY");
  }

  async embedDocuments(documents: string[]): Promise<number[][]> {
    const results: number[][] = [];
    for (let i = 0; i < documents.length; i += BATCH_SIZE) {
      const batch = documents.slice(i, i + BATCH_SIZE);
      results.push(...(await embedBatch(batch, "RETRIEVAL_DOCUMENT")));
    }
    return results;
  }
}
