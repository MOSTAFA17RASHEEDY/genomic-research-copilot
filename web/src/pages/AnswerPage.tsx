import { useEffect, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import { fetchHistoryEntry } from "../lib/api";
import { TrustBadge } from "../components/TrustBadge";
import type { Citation, QueryHistoryEntry, ResearchResult } from "../lib/types";

// Renders inline [1] / [1, 2] citation markers as clickable chips that
// jump to the matching evidence card in the margin panel.
function AnswerText({ text, citations }: { text: string; citations: Citation[] }) {
  const parts = text.split(/(\[\d+(?:,\s*\d+)*\])/g);
  return (
    <p className="whitespace-pre-wrap font-serif text-body-lg leading-relaxed text-ink">
      {parts.map((part, i) => {
        const match = part.match(/^\[(\d+(?:,\s*\d+)*)\]$/);
        if (!match) return <span key={i}>{part}</span>;
        const nums = match[1].split(",").map((n) => n.trim());
        return (
          <span key={i} className="inline-flex gap-0.5">
            {nums.map((n) => {
              const citation = citations.find((c) => String(c.n) === n);
              return (
                <a
                  key={n}
                  href={`#citation-${n}`}
                  className="inline-flex h-4 min-w-4 items-center justify-center border border-verified px-0.5 font-mono text-[10px] font-semibold text-verified hover:bg-verified hover:text-surface"
                  title={citation?.title}
                >
                  {n}
                </a>
              );
            })}
          </span>
        );
      })}
    </p>
  );
}

function ReasoningTrace({ trace }: { trace: ResearchResult["trace"] }) {
  const [open, setOpen] = useState(false);
  if (trace.length === 0) return null;
  const totalMs = trace.reduce((sum, t) => sum + t.durationMs, 0);

  return (
    <div className="mb-8 border border-hairline bg-canvas">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between px-4 py-2 text-left"
      >
        <span className="font-sans text-label-sm font-semibold uppercase tracking-wider text-ink-muted">
          {open ? "▾" : "▸"} Agent Reasoning Trace · {trace.length} steps · {(totalMs / 1000).toFixed(2)}s
        </span>
        <span className="font-mono text-code-sm text-ink-muted">{open ? "Hide" : "Inspect"}</span>
      </button>
      {open && (
        <ol className="divide-y divide-hairline border-t border-hairline">
          {trace.map((step, i) => (
            <li key={i} className="px-4 py-3">
              <div className="flex items-center justify-between gap-4">
                <span className="font-sans text-label-md font-semibold text-ink">
                  {String(i + 1).padStart(2, "0")} · {step.label}
                </span>
                <span className="shrink-0 font-mono text-code-sm text-ink-muted">{step.durationMs}ms</span>
              </div>
              <p className="mt-1 font-sans text-body-sm text-ink-muted">{step.summary}</p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function EvidenceCard({ citation }: { citation: Citation }) {
  return (
    <div id={`citation-${citation.n}`} className="scroll-mt-20 border-t border-hairline pt-3 first:border-t-0 first:pt-0">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="font-mono text-code-sm font-semibold text-ink">
          [{citation.n}] {citation.sourceType === "pubmed" ? "PubMed" : "ClinVar"}
        </span>
        <TrustBadge trustLabel={citation.trustLabel} />
      </div>
      <p className="mb-1 font-sans text-label-sm font-medium leading-snug text-ink">{citation.title}</p>
      <p className="mb-2 font-serif text-body-sm italic leading-snug text-ink-muted">"{citation.quote}"</p>
      <p className="mb-2 font-sans text-label-sm text-ink-muted">{citation.trustReason}</p>
      <a
        href={citation.url}
        target="_blank"
        rel="noreferrer"
        className="font-mono text-code-sm text-verified underline underline-offset-2 hover:text-verified-hover"
      >
        {citation.id} ↗
      </a>
    </div>
  );
}

export function AnswerPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation() as { state?: { result: ResearchResult; question: string } };
  const [entry, setEntry] = useState<{ question: string; answer: ResearchResult["answer"]; trace: ResearchResult["trace"] } | null>(
    location.state ? { question: location.state.question, ...location.state.result } : null,
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (entry || !id) return;
    fetchHistoryEntry(id)
      .then((loaded: QueryHistoryEntry) => setEntry({ question: loaded.question, answer: loaded.answer, trace: loaded.trace }))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load this query."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (error) {
    return <div className="mx-auto max-w-3xl px-6 py-12 font-sans text-body-sm text-alert">{error}</div>;
  }
  if (!entry) {
    return <div className="mx-auto max-w-3xl px-6 py-12 font-sans text-body-sm text-ink-muted">Loading…</div>;
  }

  const { question, answer, trace } = entry;

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-8">
      <div className="mb-6 border border-hairline bg-canvas px-4 py-3">
        <span className="mr-2 font-sans text-label-sm font-semibold uppercase tracking-wider text-ink-muted">
          Question
        </span>
        <span className="font-serif text-body-md text-ink">{question}</span>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_320px]">
        <div>
          <ReasoningTrace trace={trace} />

          {!answer.hasEvidence && (
            <div className="mb-6 border border-attention bg-surface px-4 py-3">
              <p className="font-sans text-label-md font-semibold uppercase tracking-wide text-attention">
                No Evidence Found
              </p>
            </div>
          )}

          <AnswerText text={answer.answer} citations={answer.citations} />
        </div>

        {answer.citations.length > 0 && (
          <aside className="lg:sticky lg:top-20 lg:self-start">
            <div className="mb-3 border-b border-hairline pb-2">
              <span className="font-sans text-label-sm font-semibold uppercase tracking-wider text-ink-muted">
                Primary Sources &amp; Evidence ({answer.citations.length})
              </span>
            </div>
            <div className="space-y-4">
              {answer.citations.map((c) => (
                <EvidenceCard key={c.n} citation={c} />
              ))}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
