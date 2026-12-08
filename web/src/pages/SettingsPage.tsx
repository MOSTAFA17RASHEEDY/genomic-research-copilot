import { useEffect, useState } from "react";
import { getApiKey, setApiKey, clearApiKey, getOrCreateClientId } from "../lib/client-context";

export function SettingsPage() {
  const [key, setKey] = useState("");
  const [saved, setSaved] = useState(false);
  const [reveal, setReveal] = useState(false);
  const [clientId, setClientId] = useState("");

  useEffect(() => {
    setKey(getApiKey() ?? "");
    setClientId(getOrCreateClientId());
  }, []);

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!key.trim()) return;
    setApiKey(key.trim());
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  function handleClear() {
    clearApiKey();
    setKey("");
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-6 py-12">
      <header className="mb-8 border-b border-hairline pb-6">
        <h1 className="mb-2 font-serif text-headline-lg font-semibold text-ink">Settings</h1>
        <p className="font-sans text-body-sm leading-relaxed text-ink-muted">
          This app runs on your own free Google Gemini API key — nothing shared, nothing paid. Your key is
          stored only in this browser (never sent anywhere except directly to this app's own server, and
          never saved on the server) and is used for every question you ask here.
        </p>
      </header>

      <form onSubmit={handleSave} className="mb-8 border border-hairline bg-surface">
        <div className="border-b border-hairline bg-canvas px-4 py-2">
          <span className="font-sans text-label-sm font-semibold uppercase tracking-wider text-ink-muted">
            Gemini API Key
          </span>
        </div>
        <div className="p-4">
          <div className="mb-3 flex items-center gap-2">
            <input
              type={reveal ? "text" : "password"}
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="AIza… (paste your free Gemini API key here)"
              className="w-full border border-hairline bg-surface px-3 py-2 font-mono text-code-md text-ink placeholder:text-ink-muted/70 focus:border-ink focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setReveal((r) => !r)}
              className="shrink-0 border border-hairline px-3 py-2 font-sans text-label-md text-ink-muted hover:border-ink hover:text-ink"
            >
              {reveal ? "Hide" : "Show"}
            </button>
          </div>
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={handleClear}
              className="font-sans text-label-md text-ink-muted hover:text-alert"
            >
              Clear key
            </button>
            <button
              type="submit"
              disabled={!key.trim()}
              className="bg-verified px-4 py-2 font-sans text-label-md font-bold uppercase tracking-wide text-surface transition-colors hover:bg-verified-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saved ? "Saved ✓" : "Save"}
            </button>
          </div>
        </div>
      </form>

      <div className="mb-8 border border-hairline bg-canvas px-4 py-4">
        <p className="mb-1 font-sans text-label-md font-semibold uppercase tracking-wide text-verified">
          Don't have a key yet?
        </p>
        <p className="font-sans text-body-sm leading-relaxed text-ink-muted">
          Get a free one at{" "}
          <a
            href="https://aistudio.google.com/apikey"
            target="_blank"
            rel="noreferrer"
            className="text-verified underline underline-offset-2"
          >
            aistudio.google.com/apikey
          </a>{" "}
          — just a Google account, no credit card, no payment ever required for the free tier this app uses.
        </p>
      </div>

      <div className="border border-hairline bg-canvas px-4 py-4">
        <p className="mb-1 font-sans text-label-md font-semibold uppercase tracking-wide text-ink-muted">
          Your browser id
        </p>
        <p className="mb-2 font-mono text-code-sm text-ink-muted">{clientId}</p>
        <p className="font-sans text-body-sm leading-relaxed text-ink-muted">
          Not an account — just a random id this browser generated, used for your own rate limit. Your Query
          History and Audit Log never leave this browser: the server keeps no copy of them.
        </p>
      </div>
    </div>
  );
}
