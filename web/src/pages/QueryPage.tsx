import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { checkHealth, streamResearch } from "../lib/api";
import { getApiKey } from "../lib/client-context";
import { AgentProgress } from "../components/AgentProgress";
import type { TraceStep } from "../lib/types";

const SUGGESTED_QUERIES = [
  { text: "Is BRCA1 c.68_69delAG pathogenic?", tag: "HEREDITARY ONCOLOGY" },
  { text: "What does TP53 do and how does it relate to cancer?", tag: "TUMOR SUPPRESSION" },
  { text: "Is the KCNQ1 c.1022C>T variant associated with Long QT Syndrome?", tag: "CARDIOGENETICS" },
  { text: "Summarize evidence for CHEK2 c.1100delC breast cancer risk.", tag: "POPULATION RISK" },
];

export function QueryPage() {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [liveSteps, setLiveSteps] = useState<TraceStep[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [needsKey, setNeedsKey] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    checkHealth()
      .then((h) => setNeedsKey(h.requiresApiKey && !getApiKey()))
      .catch(() => setNeedsKey(false));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim() || loading || needsKey) return;
    setLoading(true);
    setLiveSteps([]);
    setError(null);
    try {
      const { result } = streamResearch(question.trim(), undefined, (step) =>
        setLiveSteps((prev) => [...prev, step]),
      );
      const finalResult = await result;
      navigate(`/answer/${finalResult.historyId}`, { state: { result: finalResult, question: question.trim() } });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-12">
      <div className="mb-8 flex items-center justify-between border-b border-hairline/60 pb-6">
        <div className="flex items-center gap-2">
          <span className="inline-block h-2 w-2 bg-verified" aria-hidden="true" />
          <span className="font-mono text-code-sm uppercase tracking-tight text-ink-muted">
            Evidence Synthesis — PubMed + ClinVar
          </span>
        </div>
      </div>

      <header className="mb-8">
        <h1 className="mb-3 font-serif text-headline-xl font-semibold tracking-tight text-ink">
          Investigate Gene or Variant Evidence
        </h1>
        <p className="max-w-2xl font-sans text-label-lg font-normal leading-relaxed text-ink-muted">
          Synthesizes real PubMed literature and ClinVar submissions with exact cited extracts. Every answer
          traces back to a real PMID or ClinVar accession — never an unverified generative summary.
        </p>
      </header>

      {needsKey && (
        <div className="mb-8 border border-attention bg-surface px-4 py-3">
          <p className="mb-1 font-sans text-label-md font-semibold uppercase tracking-wide text-attention">
            Add your Gemini API key to get started
          </p>
          <p className="font-sans text-body-sm text-ink-muted">
            This app runs on your own free Gemini key — nothing shared, nothing paid.{" "}
            <Link to="/settings" className="text-verified underline underline-offset-2">
              Add it in Settings
            </Link>
            , it takes a minute.
          </p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mb-12 border border-hairline bg-surface">
        <div className="flex items-center justify-between border-b border-hairline bg-canvas px-4 py-2">
          <span className="font-sans text-label-sm font-semibold uppercase tracking-wider text-ink-muted">
            Corpus Filter: PubMed + ClinVar
          </span>
          <span className="font-mono text-code-sm text-ink-muted">
            Mode: <strong className="font-semibold text-verified">Verifiable Citation Required</strong>
          </span>
        </div>
        <textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Enter a clinical or functional question (e.g. ACMG classification for BRCA1 c.68_69delAG, or therapeutic resistance associated with EGFR T790M)…"
          rows={4}
          disabled={loading}
          className="w-full resize-none border-0 bg-transparent p-4 font-serif text-body-lg text-ink placeholder:text-ink-muted/70 focus:outline-none disabled:opacity-60"
        />
        <div className="flex items-center justify-between border-t border-hairline bg-canvas px-4 py-3">
          <button
            type="button"
            onClick={() => setQuestion("")}
            disabled={loading}
            className="font-sans text-label-md text-ink-muted hover:text-ink disabled:opacity-40"
          >
            Clear
          </button>
          <button
            type="submit"
            disabled={!question.trim() || loading || needsKey}
            className="bg-verified px-4 py-2 font-sans text-label-lg font-bold uppercase tracking-wide text-surface transition-colors hover:bg-verified-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Searching…" : "Execute Evidentiary Search →"}
          </button>
        </div>
      </form>

      {loading && (
        <div className="mb-12">
          <AgentProgress steps={liveSteps} done={false} />
        </div>
      )}

      {error && (
        <div className="mb-8 border border-alert bg-surface px-4 py-3 font-sans text-body-sm text-alert">
          {error}
        </div>
      )}

      <div className="mb-12">
        <div className="mb-4 flex items-center justify-between">
          <span className="font-sans text-label-sm font-semibold uppercase tracking-wider text-ink-muted">
            Suggested Reference Queries
          </span>
          <span className="font-mono text-code-sm text-ink-muted">Click to populate</span>
        </div>
        <div className="divide-y divide-hairline border-t border-hairline">
          {SUGGESTED_QUERIES.map((q) => (
            <button
              key={q.text}
              type="button"
              onClick={() => setQuestion(q.text)}
              className="flex w-full items-center justify-between gap-4 py-3 text-left hover:bg-canvas"
            >
              <span className="font-serif text-body-md text-ink">{q.text}</span>
              <span className="shrink-0 font-mono text-code-sm text-ink-muted">[{q.tag}]</span>
            </button>
          ))}
        </div>
      </div>

      <div className="border border-hairline bg-canvas px-4 py-4">
        <p className="font-sans text-label-md font-semibold uppercase tracking-wide text-verified">
          No Answer Without Evidence
        </p>
        <p className="mt-1 font-sans text-body-sm leading-relaxed text-ink-muted">
          If PubMed and ClinVar don't return anything relevant, this tool says so instead of guessing from
          general knowledge. Every claim in an answer is tied to a numbered source you can open directly.
        </p>
      </div>

      <p className="mt-6 font-mono text-code-sm text-ink-muted">
        Evidence retrieval queries NCBI E-utilities (PubMed) and the NCBI ClinVar API directly, live, at
        request time. Free and local — see the README for how this runs.
      </p>
    </div>
  );
}
