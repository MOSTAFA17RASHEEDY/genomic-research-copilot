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

// LanceDB is an optional dependency: its native binary is ~300 MB, too big
// for a serverless function, so it is absent on Vercel, where stateless
// mode never uses it. So it's loaded on first use, by a module name held
// in a variable: neither TypeScript nor Vercel's bundler follows that,
// which lets this file compile without LanceDB installed and keeps the
// binary out of the serverless bundle. The small types below cover just
// the calls this file makes.
type Row = Record<string, unknown>;
interface LanceQuery {
  where(filter: string): LanceQuery;
  select(columns: string[]): LanceQuery;
  toArray(): Promise<Row[]>;
}
interface LanceVectorQuery {
  distanceType(type: "cosine"): LanceVectorQuery;
  limit(k: number): LanceVectorQuery;
  toArray(): Promise<Row[]>;
}
interface LanceTable {
  query(): LanceQuery;
  vectorSearch(vector: number[]): LanceVectorQuery;
  add(rows: Row[]): Promise<unknown>;
}
interface LanceConnection {
  tableNames(): Promise<string[]>;
  openTable(name: string): Promise<LanceTable>;
  createTable(name: string, rows: Row[]): Promise<LanceTable>;
}
const LANCEDB_MODULE = "@lancedb/lancedb";

let dbPromise: Promise<LanceConnection> | undefined;
function getDb(): Promise<LanceConnection> {
  if (!dbPromise) {
    dbPromise = (import(LANCEDB_MODULE) as Promise<{ connect(uri: string): Promise<LanceConnection> }>).then(
      (lancedb) => lancedb.connect(DB_PATH),
      (err) => {
        dbPromise = undefined;
        throw new Error(
          `LanceDB isn't installed (${err instanceof Error ? err.message : String(err)}). ` +
            "Run `npm install` in server/ to get it, or set STATELESS=1 to rank abstracts in memory instead.",
        );
      },
    );
  }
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

function cosineDistance(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denominator = Math.sqrt(normA) * Math.sqrt(normB);
  return denominator === 0 ? 1 : 1 - dot / denominator;
}

/**
 * Stateless alternative to upsertArticles + searchRelevantPassages, for
 * hosts with no persistent disk (see config.stateless): embeds just this
 * question's articles and ranks them by cosine distance in memory. Same
 * ranking and result shape; the only loss is the shared index that grows
 * across questions, so each question embeds its own handful of abstracts.
 */
export async function rankPassagesInMemory(
  articles: PubmedArticleResult[],
  question: string,
  k: number,
  apiKey?: string,
): Promise<RetrievedPassage[]> {
  if (articles.length === 0) return [];
  const embeddings = new GeminiEmbeddings(apiKey);
  const [vectors, queryVector] = await Promise.all([
    embeddings.embedDocuments(articles.map(toPassageText)),
    embeddings.embedQuery(question),
  ]);
  return articles
    .map((article, i) => ({
      pmid: article.pmid,
      title: article.title,
      journal: article.journal,
      year: String(article.year),
      authors: article.authors,
      doi: article.doi,
      url: article.url,
      text: toPassageText(article),
      distance: cosineDistance(queryVector, vectors[i]),
    }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, k);
}
