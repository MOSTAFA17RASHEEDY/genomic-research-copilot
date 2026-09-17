import * as lancedb from "@lancedb/lancedb";
import { GeminiEmbeddings } from "./gemini-embeddings.js";
import { config } from "./config.js";
import type { PubmedArticleResult } from "../tools/pubmed-search.js";

// Local embedded vector store (no server, no signup, no cost) — persists
// to disk so previously-researched articles stay searchable across runs
// and build up a growing local knowledge base as the user asks more
// questions, instead of re-embedding the same abstracts every time.
// Path comes from config (see config.ts for why it's not simply inside
// this project folder — FAT32/NTFS filesystem constraint on Windows).
const DB_PATH = config.lancedbPath;
const TABLE_NAME = "pubmed_passages";

export interface PassageRow {
  pmid: string;
  title: string;
  journal: string;
  year: string;
  authors: string;
  doi: string;
  url: string;
  text: string;
  vector: number[];
  [key: string]: unknown;
}

export interface RetrievedPassage {
  pmid: string;
  title: string;
  journal: string;
  year: string;
  authors: string[];
  doi?: string;
  url: string;
  text: string;
  distance: number;
}

let dbPromise: ReturnType<typeof lancedb.connect> | undefined;
function getDb() {
  if (!dbPromise) dbPromise = lancedb.connect(DB_PATH);
  return dbPromise;
}

// Each PubMed abstract is embedded as one passage (title + abstract).
// At this project's scale (a handful of articles per question) splitting
// abstracts into smaller chunks wouldn't meaningfully improve retrieval —
// they're already focused, single-topic units.
function toPassageText(article: PubmedArticleResult): string {
  return `${article.title}\n\n${article.abstract}`;
}

/** Embeds and stores any of the given articles not already in the store. */
export async function upsertArticles(articles: PubmedArticleResult[], apiKey?: string): Promise<void> {
  if (articles.length === 0) return;
  const embeddings = new GeminiEmbeddings(apiKey);
  const db = await getDb();
  const tableNames = await db.tableNames();
  const tableExists = tableNames.includes(TABLE_NAME);

  let newArticles = articles;
  if (tableExists) {
    const table = await db.openTable(TABLE_NAME);
    const pmidList = articles.map((a) => `'${a.pmid}'`).join(",");
    const existing = await table.query().where(`pmid IN (${pmidList})`).select(["pmid"]).toArray();
    const existingPmids = new Set(existing.map((row) => String(row.pmid)));
    newArticles = articles.filter((a) => !existingPmids.has(a.pmid));
  }
  if (newArticles.length === 0) return;

  const vectors = await embeddings.embedDocuments(newArticles.map(toPassageText));
  const rows: PassageRow[] = newArticles.map((article, i) => ({
    pmid: article.pmid,
    title: article.title,
    journal: article.journal,
    year: String(article.year),
    authors: article.authors.join(", "),
    doi: article.doi ?? "",
    url: article.url,
    text: toPassageText(article),
    vector: vectors[i],
  }));

  if (tableExists) {
    const table = await db.openTable(TABLE_NAME);
    await table.add(rows);
  } else {
    await db.createTable(TABLE_NAME, rows);
  }
}

/** Finds the passages most semantically relevant to a question. */
export async function searchRelevantPassages(question: string, k: number, apiKey?: string): Promise<RetrievedPassage[]> {
  const db = await getDb();
  const tableNames = await db.tableNames();
  if (!tableNames.includes(TABLE_NAME)) return [];

  const embeddings = new GeminiEmbeddings(apiKey);
  const table = await db.openTable(TABLE_NAME);
  const queryVector = await embeddings.embedQuery(question);
  const rows = await table.vectorSearch(queryVector).distanceType("cosine").limit(k).toArray();

  return rows.map((row: Record<string, unknown>) => ({
    pmid: String(row.pmid),
    title: String(row.title),
    journal: String(row.journal),
    year: String(row.year),
    authors: String(row.authors)
      .split(", ")
      .filter(Boolean),
    doi: row.doi ? String(row.doi) : undefined,
    url: String(row.url),
    text: String(row.text),
    distance: Number(row._distance),
  }));
}
