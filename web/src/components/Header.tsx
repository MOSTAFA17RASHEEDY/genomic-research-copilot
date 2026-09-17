import { NavLink } from "react-router-dom";

const NAV_LINKS = [
  { to: "/", label: "Research Workspace", end: true },
  { to: "/history", label: "Query History" },
  { to: "/audit", label: "Audit & Guardrails" },
];

export function Header() {
  return (
    <header className="fixed top-0 left-0 right-0 z-50 h-14 border-b border-hairline bg-canvas">
      <div className="mx-auto flex h-full max-w-6xl items-center justify-between px-4">
        <div className="flex items-center gap-4">
          <span className="h-2.5 w-2.5 bg-verified" aria-hidden="true" />
          <span className="font-sans text-label-lg font-semibold uppercase tracking-wide text-ink">
            Genomic Research Copilot
          </span>
        </div>
        <nav className="hidden h-full items-center gap-6 sm:flex">
          {NAV_LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) =>
                `flex h-full items-center border-b-2 font-sans text-label-md font-semibold uppercase tracking-wide transition-colors ${
                  isActive
                    ? "border-verified text-verified"
                    : "border-transparent text-ink-muted hover:text-ink"
                }`
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
        <div className="hidden items-center gap-1.5 font-mono text-code-sm text-ink-muted lg:flex">
          <span className="h-2 w-2 bg-verified" aria-hidden="true" />
          <span>PubMed &amp; ClinVar connected · local only</span>
        </div>
      </div>
    </header>
  );
}
