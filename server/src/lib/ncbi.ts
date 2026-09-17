import { XMLParser } from "fast-xml-parser";
import { config } from "./config.js";

// NCBI E-utilities: the free API behind PubMed and ClinVar search/fetch.
// Docs: https://www.ncbi.nlm.nih.gov/books/NBK25497/
const EUTILS_BASE = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils";

// NCBI's usage guidelines cap requests at 3/sec without an API key, or
// 10/sec with one. This is a plain client-side throttle (not a security
// feature) so we don't get IP-blocked for going over the free limit.
const MIN_INTERVAL_MS = config.ncbiApiKey ? 1000 / 10 : 1000 / 3;
let nextAvailableAt = 0;
let queue: Promise<void> = Promise.resolve();

function throttle(): Promise<void> {
  const run = queue.then(async () => {
    const now = Date.now();
    const waitMs = Math.max(0, nextAvailableAt - now);
    nextAvailableAt = Math.max(now, nextAvailableAt) + MIN_INTERVAL_MS;
    if (waitMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  });
  queue = run;
  return run;
}

function buildUrl(endpoint: string, params: Record<string, string | number | undefined>): string {
  const url = new URL(`${EUTILS_BASE}/${endpoint}`);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }
  url.searchParams.set("tool", config.ncbiToolName);
  if (config.ncbiContactEmail) url.searchParams.set("email", config.ncbiContactEmail);
  if (config.ncbiApiKey) url.searchParams.set("api_key", config.ncbiApiKey);
  return url.toString();
}

async function eutilsFetch(endpoint: string, params: Record<string, string | number | undefined>): Promise<string> {
  await throttle();
  const url = buildUrl(endpoint, params);
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`NCBI E-utilities request failed (${response.status} ${response.statusText}): ${url}`);
  }
  return response.text();
}

// For callers that need custom XML parsing (different repeating elements
// need different isArray rules per endpoint).
export async function eutilsFetchRawXml(
  endpoint: string,
  params: Record<string, string | number | undefined>,
): Promise<string> {
  return eutilsFetch(endpoint, { ...params, retmode: "xml" });
}

export async function eutilsFetchJson<T>(
  endpoint: string,
  params: Record<string, string | number | undefined>,
): Promise<T> {
  const text = await eutilsFetch(endpoint, { ...params, retmode: "json" });
  return JSON.parse(text) as T;
}

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  // Without this, numeric character references (e.g. author names with
  // accents, written as &#xf3;) are left un-decoded in the output.
  htmlEntities: true,
});

export async function eutilsFetchXml<T>(
  endpoint: string,
  params: Record<string, string | number | undefined>,
): Promise<T> {
  const text = await eutilsFetch(endpoint, { ...params, retmode: "xml" });
  return xmlParser.parse(text) as T;
}

export interface EsearchResponse {
  esearchresult: {
    count: string;
    idlist: string[];
    querytranslation?: string;
    warninglist?: { outputmessages?: string[] };
    errorlist?: { phrasesnotfound?: string[]; fieldsnotfound?: string[] };
  };
}

export async function esearch(db: "pubmed" | "clinvar", term: string, retmax: number): Promise<string[]> {
  const result = await eutilsFetchJson<EsearchResponse>("esearch.fcgi", { db, term, retmax });
  return result.esearchresult?.idlist ?? [];
}
