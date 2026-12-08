import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fetchHistory } from "../lib/api";
import type { QueryHistorySummary } from "../lib/types";

export function HistoryPage() {
  const [queries, setQueries] = useState<QueryHistorySummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchHistory(100)
      .then((r) => setQueries(r.queries))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load history."));
  }, []);

  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-12">
      <header className="mb-8 border-b border-hairline pb-6">
        <h1 className="mb-2 font-serif text-headline-lg font-semibold text-ink">Query History</h1>
        <p className="font-sans text-body-sm text-ink-muted">
          Every question you've asked, with its answer and citation count. Saved only in this browser: clearing site data erases it.
        </p>
      </header>

      {error && <p className="font-sans text-body-sm text-alert">{error}</p>}
      {!error && queries === null && <p className="font-sans text-body-sm text-ink-muted">Loading…</p>}
      {queries?.length === 0 && (
        <p className="font-sans text-body-sm text-ink-muted">No queries yet — ask something on the Research Workspace.</p>
      )}

      <ul className="divide-y divide-hairline border-t border-hairline">
        {queries?.map((q) => (
          <li key={q.id}>
            <Link to={`/answer/${q.id}`} className="block py-4 hover:bg-canvas">
              <div className="mb-1 flex items-center justify-between gap-4">
                <span className="font-serif text-body-md font-semibold text-ink">{q.question}</span>
                <span className="shrink-0 font-mono text-code-sm text-ink-muted">
                  {new Date(q.timestamp).toLocaleString()}
                </span>
              </div>
              <p className="mb-1 font-sans text-body-sm text-ink-muted">{q.answerPreview}</p>
              <div className="flex items-center gap-3 font-mono text-code-sm">
                <span className={q.hasEvidence ? "text-verified" : "text-attention"}>
                  {q.hasEvidence ? `${q.citationCount} citation${q.citationCount === 1 ? "" : "s"}` : "no evidence found"}
                </span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
