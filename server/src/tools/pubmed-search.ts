import { z } from "zod";
import { XMLParser } from "fast-xml-parser";
import { esearch, eutilsFetchRawXml } from "../lib/ncbi.js";
import { sanitizeUserText } from "../lib/prompt-injection.js";

export const pubmedSearchInputSchema = {
  query: z
    .string()
    .min(1)
    .max(400)
    .describe(
      "A PubMed search query. Supports standard PubMed field tags, e.g. " +
        '"BRCA1 AND pathogenic variant", "TP53[gene] AND Li-Fraumeni".',
    ),
  maxResults: z
    .number()
    .int()
    .min(1)
    .max(20)
    .default(5)
    .describe("Maximum number of articles to return (1-20, default 5)."),
};

export const pubmedSearchToolConfig = {
  title: "PubMed Search",
  description:
    "Searches real PubMed literature via NCBI E-utilities and returns full abstracts, not just titles. " +
    "Every result includes a PMID and a direct PubMed URL so answers can be traced back to the exact source article. " +
    "Use this for any question about published research on a gene, variant, disease mechanism, or treatment.",
  inputSchema: pubmedSearchInputSchema,
};

interface PubmedArticleXml {
  MedlineCitation: {
    PMID: { "#text": string } | string;
    Article: {
      ArticleTitle: string | { "#text": string };
      Abstract?: { AbstractText: PubmedAbstractText[] | PubmedAbstractText };
      Journal?: {
        Title?: string;
        ISOAbbreviation?: string;
        JournalIssue?: { PubDate?: { Year?: string; MedlineDate?: string } };
      };
      AuthorList?: { Author: PubmedAuthor[] | PubmedAuthor };
      ELocationID?: PubmedELocation[] | PubmedELocation;
    };
  };
}

type PubmedAbstractText = string | { "#text": string; "@_Label"?: string };
type PubmedAuthor = { LastName?: string; Initials?: string; CollectiveName?: string };
type PubmedELocation = { "#text": string; "@_EIdType"?: string };

// fast-xml-parser auto-parses numeric-looking element text (e.g. a PMID)
// into a JS `number`, regardless of what our types claim — found because
// LanceDB inferred a Float64 column from an un-coerced pmid on first
// insert, then broke on the next run's string-based filter query. Always
// force to a real string here so that bug can't resurface elsewhere.
function textOf(value: string | number | { "#text": string | number } | undefined): string {
  if (value === undefined || value === null) return "";
  if (typeof value === "string" || typeof value === "number") return String(value);
  return value["#text"] !== undefined ? String(value["#text"]) : "";
}

function extractAbstract(abstractText: PubmedAbstractText[] | PubmedAbstractText | undefined): string {
  if (!abstractText) return "";
  const parts = Array.isArray(abstractText) ? abstractText : [abstractText];
  return parts
    .map((part) => {
      if (typeof part === "string") return part;
      const label = part["@_Label"];
      const text = part["#text"] ?? "";
      return label ? `${label}: ${text}` : text;
    })
    .join("\n\n");
}

function extractAuthors(authorList: PubmedAuthor[] | PubmedAuthor | undefined): string[] {
  if (!authorList) return [];
  const authors = Array.isArray(authorList) ? authorList : [authorList];
  return authors.map((a) => a.CollectiveName ?? [a.LastName, a.Initials].filter(Boolean).join(" ")).filter(Boolean);
}

function extractDoi(eloc: PubmedELocation[] | PubmedELocation | undefined): string | undefined {
  if (!eloc) return undefined;
  const list = Array.isArray(eloc) ? eloc : [eloc];
  const doi = list.find((e) => e["@_EIdType"] === "doi");
  return doi?.["#text"];
}

export interface PubmedArticleResult {
  pmid: string;
  title: string;
  abstract: string;
  journal: string;
  year: string;
  authors: string[];
  doi?: string;
  url: string;
}

const pubmedXmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  // Without this, numeric character references (e.g. author names with
  // accents, written as &#xf3;) are left un-decoded in the output.
  htmlEntities: true,
  isArray: (name) => ["PubmedArticle", "Author", "AbstractText", "ELocationID"].includes(name),
});

export async function fetchPubmedArticles(pmids: string[]): Promise<PubmedArticleResult[]> {
  if (pmids.length === 0) return [];
  const xmlText = await eutilsFetchRawXml("efetch.fcgi", {
    db: "pubmed",
    id: pmids.join(","),
    rettype: "abstract",
  });
  const parsed = pubmedXmlParser.parse(xmlText) as {
    PubmedArticleSet?: { PubmedArticle?: PubmedArticleXml[] };
  };
  const articles = parsed.PubmedArticleSet?.PubmedArticle ?? [];

  return articles.map((article) => {
    const citation = article.MedlineCitation;
    const pmid = textOf(citation.PMID);
    const journal = citation.Article.Journal;
    return {
      pmid,
      title: textOf(citation.Article.ArticleTitle),
      abstract: extractAbstract(citation.Article.Abstract?.AbstractText) || "(no abstract available)",
      journal: journal?.Title ?? journal?.ISOAbbreviation ?? "Unknown journal",
      year: textOf(journal?.JournalIssue?.PubDate?.Year) || textOf(journal?.JournalIssue?.PubDate?.MedlineDate) || "n.d.",
      authors: extractAuthors(citation.Article.AuthorList?.Author),
      doi: extractDoi(citation.Article.ELocationID),
      url: `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`,
    };
  });
}

// Core search logic, usable directly by the LangGraph agent (Phase 3) as
// well as by the MCP tool handler below — kept separate so the agent
// doesn't have to round-trip through the MCP content-envelope format to
// call its own tools.
export async function searchPubmed(query: string, maxResults: number): Promise<PubmedArticleResult[]> {
  const pmids = await esearch("pubmed", query, maxResults);
  if (pmids.length === 0) return [];
  return fetchPubmedArticles(pmids);
}

export async function pubmedSearchHandler({ query, maxResults }: { query: string; maxResults: number }) {
  // This query only ever reaches NCBI as a URL search parameter, never an
  // LLM prompt, so it's not an injection surface — still strip control/
  // invisible-Unicode characters for basic input hygiene.
  query = sanitizeUserText(query);
  const articles = await searchPubmed(query, maxResults);
  if (articles.length === 0) {
    return {
      content: [
        {
          type: "text" as const,
          text: `No PubMed results found for query: "${query}"`,
        },
      ],
    };
  }

  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify({ query, resultCount: articles.length, articles }, null, 2),
      },
    ],
    structuredContent: { query, resultCount: articles.length, articles },
  };
}
