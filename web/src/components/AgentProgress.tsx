import type { TraceStep } from "../lib/types";

// The fixed pipeline order (matches server/src/agent/graph.ts's linear
// planQuery -> retrieveEvidence -> synthesize shape; retrieveEvidence
// reports 3 sub-steps live as they each finish). Used only to predict
// which step is "in progress" next — every completed entry shown is real
// data from the server, not simulated.
const EXPECTED_STEPS: { step: string; label: string }[] = [
  { step: "planQuery", label: "Query Planning & Scope Check" },
  { step: "retrieveLiterature", label: "PubMed Search & Index" },
  { step: "verifyClinVar", label: "ClinVar Verification" },
  { step: "retrieveRelevantPassages", label: "Semantic Relevance Ranking" },
  { step: "synthesize", label: "Answer Synthesis" },
];

export function AgentProgress({ steps, done }: { steps: TraceStep[]; done: boolean }) {
  const completedNames = new Set(steps.map((s) => s.step));
  const nextExpected = EXPECTED_STEPS.find((s) => !completedNames.has(s.step));

  return (
    <div className="border border-hairline bg-canvas">
      <div className="border-b border-hairline px-4 py-2">
        <span className="font-sans text-label-sm font-semibold uppercase tracking-wider text-ink-muted">
          {done ? "Done" : "Working…"}
        </span>
      </div>
      <ol className="divide-y divide-hairline">
        {steps.map((step, i) => (
          <li key={`${step.step}-${i}`} className="flex items-center gap-3 px-4 py-2.5">
            <span className="flex h-4 w-4 shrink-0 items-center justify-center border border-verified bg-verified text-[10px] font-bold text-surface">
              ✓
            </span>
            <span className="font-sans text-label-md text-ink">{step.label}</span>
            <span className="ml-auto font-mono text-code-sm text-ink-muted">{step.durationMs}ms</span>
          </li>
        ))}
        {!done && nextExpected && (
          <li className="flex items-center gap-3 px-4 py-2.5">
            <span className="h-4 w-4 shrink-0 animate-spin border-2 border-ink-muted border-t-verified" aria-hidden="true" />
            <span className="font-sans text-label-md text-ink-muted">{nextExpected.label}</span>
          </li>
        )}
      </ol>
    </div>
  );
}
