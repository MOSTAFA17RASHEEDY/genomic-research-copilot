import { useEffect, useState } from "react";
import { fetchMcpInfo } from "../lib/api";
import type { McpInfo } from "../lib/types";

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(text).catch(() => {});
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="border border-hairline px-2 py-1 font-mono text-code-sm text-ink-muted hover:border-ink hover:text-ink"
    >
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

export function McpPage() {
  const [info, setInfo] = useState<McpInfo | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchMcpInfo()
      .then(setInfo)
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load MCP info."));
  }, []);

  const configJson = info ? JSON.stringify(info.claudeDesktopConfig, null, 2) : "";

  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-12">
      <header className="mb-8 border-b border-hairline pb-6">
        <h1 className="mb-2 font-serif text-headline-lg font-semibold text-ink">Connect via MCP</h1>
        <p className="font-sans text-body-sm leading-relaxed text-ink-muted">
          This isn't just a web app — the same agent and tools run as a real{" "}
          <a
            href="https://modelcontextprotocol.io"
            target="_blank"
            rel="noreferrer"
            className="text-verified underline underline-offset-2"
          >
            MCP (Model Context Protocol)
          </a>{" "}
          server. Connect it to Claude Desktop or Claude Code and it gets these tools directly, with no
          browser involved.
        </p>
      </header>

      {error && <p className="font-sans text-body-sm text-alert">{error}</p>}
      {!error && !info && <p className="font-sans text-body-sm text-ink-muted">Loading…</p>}

      {info && (
        <>
          <section className="mb-10">
            <h2 className="mb-3 font-sans text-label-sm font-semibold uppercase tracking-wider text-ink-muted">
              1. Run it as an MCP server
            </h2>
            <p className="mb-3 font-sans text-body-sm text-ink-muted">
              From the <code className="font-mono text-code-sm">server/</code> directory:
            </p>
            <div className="flex items-center justify-between border border-hairline bg-canvas px-4 py-3">
              <code className="font-mono text-code-md text-ink">{info.runCommand}</code>
              <CopyButton text={info.runCommand} />
            </div>
          </section>

          <section className="mb-10">
            <h2 className="mb-3 font-sans text-label-sm font-semibold uppercase tracking-wider text-ink-muted">
              2. Add it to Claude Desktop
            </h2>
            <p className="mb-3 font-sans text-body-sm text-ink-muted">
              Open Claude Desktop's <code className="font-mono text-code-sm">claude_desktop_config.json</code> and add
              this entry (the path below is the real, resolved path on this machine — <code className="font-mono text-code-sm">GEMINI_API_KEY</code>{" "}
              still needs your actual key):
            </p>
            <div className="relative border border-hairline bg-surface">
              <div className="flex items-center justify-between border-b border-hairline bg-canvas px-3 py-1.5">
                <span className="font-mono text-code-sm text-ink-muted">claude_desktop_config.json</span>
                <CopyButton text={configJson} />
              </div>
              <pre className="overflow-x-auto p-4 font-mono text-code-sm text-ink">{configJson}</pre>
            </div>
            <p className="mt-2 font-sans text-body-sm text-ink-muted">
              Restart Claude Desktop after saving. Claude Code can use the same server via{" "}
              <code className="font-mono text-code-sm">claude mcp add</code>.
            </p>
          </section>

          <section>
            <h2 className="mb-3 font-sans text-label-sm font-semibold uppercase tracking-wider text-ink-muted">
              Tools it exposes ({info.tools.length})
            </h2>
            <div className="divide-y divide-hairline border-t border-hairline">
              {info.tools.map((tool) => (
                <div key={tool.name} className="py-3">
                  <div className="mb-1 flex items-center gap-2">
                    <span className="border border-hairline bg-canvas px-1.5 py-0.5 font-mono text-code-sm text-ink">
                      {tool.name}
                    </span>
                    <span className="font-sans text-label-md font-semibold text-ink">{tool.title}</span>
                  </div>
                  <p className="font-sans text-body-sm text-ink-muted">{tool.description}</p>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
