import { useEffect, useState } from "react";
import { fetchAuditLog } from "../lib/api";
import type { AuditEvent, AuditStatus } from "../lib/types";

const STATUS_STYLES: Record<AuditStatus, string> = {
  ok: "text-verified border-verified",
  redacted: "text-attention border-attention",
  blocked: "text-alert border-alert",
  error: "text-alert border-alert",
};

const STATUS_LABELS: Record<AuditStatus, string> = {
  ok: "OK",
  redacted: "REDACTED",
  blocked: "BLOCKED",
  error: "ERROR",
};

export function AuditPage() {
  const [events, setEvents] = useState<AuditEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "security">("all");

  useEffect(() => {
    fetchAuditLog(200)
      .then((r) => setEvents(r.events))
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load the audit log."));
  }, []);

  const visible = events?.filter((e) => (filter === "security" ? e.type !== "tool_call" : true)) ?? [];
  const securityCount = events?.filter((e) => e.type !== "tool_call").length ?? 0;

  return (
    <div className="mx-auto w-full max-w-4xl px-6 py-12">
      <header className="mb-6 border-b border-hairline pb-6">
        <h1 className="mb-2 font-serif text-headline-lg font-semibold text-ink">Security &amp; Audit Log</h1>
        <p className="font-sans text-body-sm text-ink-muted">
          Every tool call (with timing) and every security event — blocked prompt-injection attempts,
          redacted retrieved content, and rate-limit blocks. Saved only in this browser, for your own requests.
        </p>
      </header>

      <div className="mb-6 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setFilter("all")}
          className={`border px-3 py-1.5 font-sans text-label-md font-semibold uppercase tracking-wide ${
            filter === "all" ? "border-ink bg-ink text-surface" : "border-hairline text-ink-muted hover:border-ink"
          }`}
        >
          All ({events?.length ?? 0})
        </button>
        <button
          type="button"
          onClick={() => setFilter("security")}
          className={`border px-3 py-1.5 font-sans text-label-md font-semibold uppercase tracking-wide ${
            filter === "security" ? "border-ink bg-ink text-surface" : "border-hairline text-ink-muted hover:border-ink"
          }`}
        >
          Security only ({securityCount})
        </button>
      </div>

      {error && <p className="font-sans text-body-sm text-alert">{error}</p>}
      {!error && events === null && <p className="font-sans text-body-sm text-ink-muted">Loading…</p>}
      {visible.length === 0 && events !== null && (
        <p className="font-sans text-body-sm text-ink-muted">No events in this filter yet.</p>
      )}

      <div className="divide-y divide-hairline border-t border-hairline">
        {visible.map((e) => (
          <div key={e.id} className="py-3">
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="font-mono text-code-sm text-ink-muted">{new Date(e.timestamp).toLocaleTimeString()}</span>
                <span className="border border-hairline px-1.5 py-0.5 font-mono text-code-sm text-ink">{e.tool}</span>
                <span className={`border px-1.5 py-0.5 font-mono text-code-sm font-semibold uppercase ${STATUS_STYLES[e.status]}`}>
                  {STATUS_LABELS[e.status]}
                </span>
              </div>
              {e.durationMs !== undefined && (
                <span className="font-mono text-code-sm text-ink-muted">{e.durationMs}ms</span>
              )}
            </div>
            <p className="font-sans text-body-sm text-ink">{e.message}</p>
            {e.details && (
              <pre className="mt-1 overflow-x-auto border border-hairline bg-canvas p-2 font-mono text-code-sm text-ink-muted">
                {JSON.stringify(e.details, null, 2)}
              </pre>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
