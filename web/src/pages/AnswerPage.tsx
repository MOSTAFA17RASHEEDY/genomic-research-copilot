import { useEffect, useRef, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import { fetchConversation, streamResearch } from "../lib/api";
import { TrustBadge } from "../components/TrustBadge";
import { AgentProgress } from "../components/AgentProgress";
import type { Citation, QueryHistoryEntry, ResearchResult, SynthesizedAnswer, TraceStep } from "../lib/types";

interface Turn {
  question: string;
  answer: SynthesizedAnswer;
  trace: TraceStep[];
}

// Renders inline [1] / [1, 2] citation markers as clickable chips that
// jump to the matching evidence card. turnIndex scopes the anchor ids
// so citation numbers don't collide across turns in the same thread.
function AnswerText({ text, citations, turnIndex }: { text: string; citations: Citation[]; turnIndex: number }) {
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
                  href={`#citation-${turnIndex}-${n}`}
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

function ReasoningTrace({ trace, defaultOpen = false }: { trace: TraceStep[]; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  if (trace.length === 0) return null;
  const totalMs = trace.reduce((sum, t) => sum + t.durationMs, 0);

  return (
    <div className="mb-6 border border-hairline bg-canvas">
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

function EvidenceCard({ citation, turnIndex }: { citation: Citation; turnIndex: number }) {
  return (
    <div
      id={`citation-${turnIndex}-${citation.n}`}
      className="scroll-mt-20 border-t border-hairline pt-3 first:border-t-0 first:pt-0"
    >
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

// The two-column sticky-sidebar layout only makes sense when there's
// exactly one turn on the page (matching the original single-question
// design exactly): a CSS grid/flex row is always as tall as its tallest
// column no matter what alignment is set, so pairing a short answer next
// to a long, many-citation sidebar leaves a large dead-space gap below
// the short column before anything after the grid can render — visible
// as soon as there's a second (follow-up) turn on the page, since the
// grid's forced height then pushes the follow-up box far down. Once a
// follow-up exists, every turn (including the newest) uses the same
// compact single-column layout as older turns: evidence stacked inline
// right after its own answer, no shared-height column to fight.
function TurnBlock({ turn, turnIndex, showSidebar }: { turn: Turn; turnIndex: number; showSidebar: boolean }) {
  return (
    <div className={showSidebar ? "" : "border-b border-hairline pb-8 last:border-b-0 last:pb-0"}>
      <div className="mb-6 border border-hairline bg-canvas px-4 py-3">
        <span className="mr-2 font-sans text-label-sm font-semibold uppercase tracking-wider text-ink-muted">
          {turnIndex === 0 ? "Question" : `Follow-up ${turnIndex}`}
        </span>
        <span className="font-serif text-body-md text-ink">{turn.question}</span>
      </div>

      <div className={showSidebar ? "grid grid-cols-1 items-start gap-8 lg:grid-cols-[1fr_320px]" : ""}>
        <div>
          <ReasoningTrace trace={turn.trace} />

          {turn.answer.answerType === "no_evidence" && (
            <div className="mb-6 border border-attention bg-surface px-4 py-3">
              <p className="font-sans text-label-md font-semibold uppercase tracking-wide text-attention">
                No Evidence Found
              </p>
            </div>
          )}

          {turn.answer.answerType === "declined" ? (
            <p className="font-serif text-body-lg leading-relaxed text-ink-muted italic">{turn.answer.answer}</p>
          ) : (
            <AnswerText text={turn.answer.answer} citations={turn.answer.citations} turnIndex={turnIndex} />
          )}

          {!showSidebar && turn.answer.citations.length > 0 && (
            <div className="mt-4 space-y-4 border-t border-hairline pt-4">
              {turn.answer.citations.map((c) => (
                <EvidenceCard key={c.n} citation={c} turnIndex={turnIndex} />
              ))}
            </div>
          )}
        </div>

        {showSidebar && turn.answer.citations.length > 0 && (
          <aside className="lg:sticky lg:top-20 lg:self-start">
            <div className="mb-3 border-b border-hairline pb-2">
              <span className="font-sans text-label-sm font-semibold uppercase tracking-wider text-ink-muted">
                Primary Sources &amp; Evidence ({turn.answer.citations.length})
              </span>
            </div>
            <div className="space-y-4">
              {turn.answer.citations.map((c) => (
                <EvidenceCard key={c.n} citation={c} turnIndex={turnIndex} />
              ))}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

export function AnswerPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation() as { state?: { result: ResearchResult; question: string } };
  const [turns, setTurns] = useState<Turn[] | null>(
    location.state ? [{ question: location.state.question, ...location.state.result }] : null,
  );
  const [error, setError] = useState<string | null>(null);
  const [followUp, setFollowUp] = useState("");
  const [sending, setSending] = useState(false);
  const [liveSteps, setLiveSteps] = useState<TraceStep[]>([]);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (turns || !id) return;
    fetchConversation(id)
      .then(({ turns: loaded }: { turns: QueryHistoryEntry[] }) =>
        setTurns(loaded.map((t) => ({ question: t.question, answer: t.answer, trace: t.trace }))),
      )
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load this query."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function handleFollowUp(e: React.FormEvent) {
    e.preventDefault();
    if (!followUp.trim() || sending || !id) return;
    setSending(true);
    setLiveSteps([]);
    setError(null);
    try {
      const { result } = streamResearch(followUp.trim(), id, (step) => setLiveSteps((prev) => [...prev, step]));
      const finalResult = await result;
      setTurns((prev) => [...(prev ?? []), { question: followUp.trim(), answer: finalResult.answer, trace: finalResult.trace }]);
      setFollowUp("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSending(false);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    }
  }

  if (error && !turns) {
    return <div className="mx-auto max-w-3xl px-6 py-12 font-sans text-body-sm text-alert">{error}</div>;
  }
  if (!turns) {
    return <div className="mx-auto max-w-3xl px-6 py-12 font-sans text-body-sm text-ink-muted">Loading…</div>;
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-8">
      <div className="space-y-8">
        {turns.map((turn, i) => (
          <TurnBlock key={i} turn={turn} turnIndex={i} showSidebar={turns.length === 1} />
        ))}
      </div>

      {sending && (
        <div className="mt-8 max-w-3xl">
          <AgentProgress steps={liveSteps} done={false} />
        </div>
      )}

      {error && (
        <div className="mt-6 max-w-3xl border border-alert bg-surface px-4 py-3 font-sans text-body-sm text-alert">
          {error}
        </div>
      )}

      {/* Follow-up chat: keeps the conversation going, resolving "it"/"that variant"
          references against this thread's prior turns, which are sent along from this browser. */}
      <form onSubmit={handleFollowUp} className="mt-10 max-w-3xl border border-hairline bg-surface">
        <div className="border-b border-hairline bg-canvas px-4 py-2">
          <span className="font-sans text-label-sm font-semibold uppercase tracking-wider text-ink-muted">
            Ask a follow-up
          </span>
        </div>
        <textarea
          value={followUp}
          onChange={(e) => setFollowUp(e.target.value)}
          placeholder='e.g. "What about its penetrance in men?" or "Is there conflicting evidence?"'
          rows={2}
          disabled={sending}
          className="w-full resize-none border-0 bg-transparent p-4 font-serif text-body-md text-ink placeholder:text-ink-muted/70 focus:outline-none disabled:opacity-60"
        />
        <div className="flex justify-end border-t border-hairline bg-canvas px-4 py-3">
          <button
            type="submit"
            disabled={!followUp.trim() || sending}
            className="bg-verified px-4 py-2 font-sans text-label-md font-bold uppercase tracking-wide text-surface transition-colors hover:bg-verified-hover disabled:cursor-not-allowed disabled:opacity-50"
          >
            {sending ? "Thinking…" : "Send →"}
          </button>
        </div>
      </form>
      <div ref={bottomRef} />
    </div>
  );
}
