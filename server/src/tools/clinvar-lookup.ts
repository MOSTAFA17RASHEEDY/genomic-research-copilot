import { z } from "zod";
import { esearch, eutilsFetchJson } from "../lib/ncbi.js";
import { sanitizeUserText } from "../lib/prompt-injection.js";

export const clinvarLookupInputSchema = {
  query: z
    .string()
    .min(1)
    .max(200)
    .describe(
      "A gene symbol, HGVS variant description, or rsID to look up in ClinVar, e.g. " +
        '"BRCA1", "BRCA1 c.68_69delAG", or "rs80357382".',
    ),
  maxResults: z
    .number()
    .int()
    .min(1)
    .max(10)
    .default(5)
    .describe("Maximum number of ClinVar records to return (1-10, default 5)."),
};

export const clinvarLookupToolConfig = {
  title: "ClinVar Lookup",
  description:
    "Looks up real clinical variant classifications in NCBI ClinVar via E-utilities: pathogenicity, " +
    "review status (submitter consensus), and associated conditions. Every result includes a ClinVar " +
    "accession and direct URL so answers can be traced back to the exact record. Use this to check the " +
    "clinical significance of a specific gene or variant.",
  inputSchema: clinvarLookupInputSchema,
};

// ClinVar's own star-rating system for review status, used to eyeball how
// much submitter consensus backs a classification.
// https://www.ncbi.nlm.nih.gov/clinvar/docs/review_status/
const REVIEW_STATUS_STARS: Record<string, number> = {
  "practice guideline": 4,
  "reviewed by expert panel": 3,
  "criteria provided, multiple submitters, no conflicts": 2,
  "criteria provided, conflicting classifications": 1,
  "criteria provided, conflicting interpretations": 1,
  "criteria provided, single submitter": 1,
  "no assertion criteria provided": 0,
  "no classification provided": 0,
  "no classification for the single variant": 0,
};

function reviewStatusStars(reviewStatus: string): number {
  return REVIEW_STATUS_STARS[reviewStatus.toLowerCase()] ?? 0;
}

interface ClinVarClassification {
  description: string;
  last_evaluated: string;
  review_status: string;
  trait_set: { trait_name: string }[];
}

interface ClinVarEsummaryRecord {
  uid: string;
  obj_type: string;
  accession: string;
  accession_version: string;
  title: string;
  protein_change: string;
  genes: { symbol: string; geneid: string }[];
  variation_set: { variation_name: string; cdna_change: string; variant_type: string }[];
  germline_classification?: ClinVarClassification;
  clinical_impact_classification?: ClinVarClassification;
  oncogenicity_classification?: ClinVarClassification;
}

interface ClinVarEsummaryResponse {
  result: { uids: string[] } & Record<string, ClinVarEsummaryRecord | { uids: string[] }>;
}

export interface ClinVarResult {
  accession: string;
  title: string;
  gene: string | undefined;
  variantType: string | undefined;
  proteinChange: string | undefined;
  cdnaChange: string | undefined;
  clinicalSignificance: string;
  reviewStatus: string;
  reviewStatusStars: number;
  lastEvaluated: string;
  conditions: string[];
  url: string;
}

function isConflicting(classification: ClinVarClassification | undefined): boolean {
  return classification?.review_status.toLowerCase().includes("conflicting") ?? false;
}

function summarizeRecord(record: ClinVarEsummaryRecord): ClinVarResult {
  // Prefer the germline classification (the common case for hereditary
  // disease variants); fall back to oncogenicity/clinical-impact if that's
  // all the record has.
  const classification =
    record.germline_classification?.description
      ? record.germline_classification
      : record.oncogenicity_classification?.description
        ? record.oncogenicity_classification
        : record.clinical_impact_classification;

  const variation = record.variation_set?.[0];

  return {
    accession: record.accession_version || record.accession,
    title: record.title,
    gene: record.genes?.[0]?.symbol,
    variantType: variation?.variant_type,
    proteinChange: record.protein_change || undefined,
    cdnaChange: variation?.cdna_change,
    clinicalSignificance: classification?.description || "Not classified",
    reviewStatus: classification?.review_status || "no classification provided",
    reviewStatusStars: reviewStatusStars(classification?.review_status || ""),
    lastEvaluated: classification?.last_evaluated || "n.d.",
    conditions: classification?.trait_set?.map((t) => t.trait_name) ?? [],
    url: `https://www.ncbi.nlm.nih.gov/clinvar/${record.accession}/`,
  };
}

// NCBI's plain-text ClinVar search treats every word as a loosely OR/AND-ed
// free-text term with no notion of "this word is the gene" — e.g. the raw
// query "BRCA1 c.68_69delAG" ranks CHEK2/BRIP1/POLD1 records above real
// BRCA1 ones, because "BRCA1" alone barely narrows anything. Tagging a
// leading gene-symbol-shaped token with ClinVar's own [gene] field fixes
// this dramatically (verified against the live API). Gene symbols are
// conventionally short, all-caps alphanumeric (e.g. BRCA1, TP53, CHEK2).
const GENE_SYMBOL_PATTERN = /^[A-Z][A-Z0-9-]{1,14}$/;

function buildClinVarQuery(query: string): { tagged: string; gene: string | undefined } {
  const firstSpace = query.indexOf(" ");
  const firstToken = firstSpace === -1 ? query : query.slice(0, firstSpace);
  if (!GENE_SYMBOL_PATTERN.test(firstToken)) return { tagged: query, gene: undefined };

  const rest = firstSpace === -1 ? "" : query.slice(firstSpace + 1).trim();
  return {
    tagged: rest ? `${firstToken}[gene] AND ${rest}` : `${firstToken}[gene]`,
    gene: firstToken,
  };
}

export interface ClinVarLookupResult {
  records: ClinVarResult[];
  fallbackNotice?: string;
}

// Core lookup logic, usable directly by the LangGraph agent (Phase 3) as
// well as by the MCP tool handler below.
export async function lookupClinVar(query: string, maxResults: number): Promise<ClinVarLookupResult> {
  const { tagged, gene } = buildClinVarQuery(query);
  let uids = await esearch("clinvar", tagged, maxResults);
  let fallbackNotice: string | undefined;

  // NCBI's free-text search mishandles periods in HGVS notation (e.g.
  // "c.68_69delAG" often matches nothing even though the variant exists —
  // verified against the live API, not something we can fully work around
  // client-side). Rather than return an empty result for a perfectly valid
  // variant, fall back to a gene-level search so there's still something
  // for the agent/user to work with, and say so plainly.
  if (uids.length === 0 && gene && tagged !== `${gene}[gene]`) {
    uids = await esearch("clinvar", `${gene}[gene]`, maxResults);
    if (uids.length > 0) {
      fallbackNotice =
        `No exact match for the full query "${query}" (NCBI's free-text search often misses HGVS notation ` +
        `containing periods, e.g. "c.68_69delAG"). Showing other classified ${gene} variants instead — ` +
        `cross-check against the variant name/accession in each record.`;
    }
  }

  if (uids.length === 0) return { records: [] };

  const summary = await eutilsFetchJson<ClinVarEsummaryResponse>("esummary.fcgi", {
    db: "clinvar",
    id: uids.join(","),
  });

  const records = uids
    .map((uid) => summary.result[uid])
    .filter((r): r is ClinVarEsummaryRecord => !!r && "accession" in r)
    .map(summarizeRecord);

  return { records, fallbackNotice };
}

export async function clinvarLookupHandler({ query, maxResults }: { query: string; maxResults: number }) {
  // Same rationale as pubmed-search.ts: this only ever reaches NCBI as a
  // URL parameter, not an LLM prompt, but basic input hygiene still applies.
  query = sanitizeUserText(query);
  const { records, fallbackNotice } = await lookupClinVar(query, maxResults);

  if (records.length === 0) {
    return {
      content: [
        {
          type: "text" as const,
          text: `No ClinVar records found for query: "${query}"`,
        },
      ],
    };
  }

  const payload = { query, resultCount: records.length, fallbackNotice, records };

  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(payload, null, 2),
      },
    ],
    structuredContent: payload,
  };
}

export { isConflicting };
