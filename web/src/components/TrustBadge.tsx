import type { TrustLabel } from "../lib/types";

// Matches DESIGN.md's "Variant & Locus Chips" spec: JetBrains Mono,
// rectangular, 1px border in the accent color, white background, a
// leading square glyph (filled = confirmed, open = uncertain).
const STYLES: Record<TrustLabel, { border: string; text: string; label: string; glyph: "filled" | "open" }> = {
  confirmed: { border: "border-verified", text: "text-verified", label: "CONFIRMED", glyph: "filled" },
  conflicting: { border: "border-alert", text: "text-alert", label: "CONFLICTING", glyph: "filled" },
  limited_evidence: { border: "border-attention", text: "text-attention", label: "LIMITED EVIDENCE", glyph: "open" },
};

export function TrustBadge({ trustLabel }: { trustLabel: TrustLabel }) {
  const style = STYLES[trustLabel];
  return (
    <span
      className={`inline-flex items-center gap-1.5 border ${style.border} ${style.text} bg-surface px-1.5 py-0.5 font-mono text-code-sm uppercase tracking-wide`}
    >
      <span
        className={`h-2 w-2 ${style.glyph === "filled" ? "bg-current" : "border border-current"}`}
        aria-hidden="true"
      />
      {style.label}
    </span>
  );
}
