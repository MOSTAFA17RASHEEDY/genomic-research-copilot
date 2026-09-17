// This is a published, bring-your-own-key deployment: each visitor's
// Gemini API key lives ONLY in their own browser (localStorage), sent
// with each request as a header, and is never stored on the server —
// see server/src/http-server.ts. There's no login; clientId is just a
// random id generated once per browser so a visitor's own query history
// and audit log are scoped to them and not visible to other visitors —
// not a real account, just "this browser, not anyone else's".

const API_KEY_STORAGE_KEY = "genomic-research-copilot:gemini-api-key";
const CLIENT_ID_STORAGE_KEY = "genomic-research-copilot:client-id";

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private browsing / blocked storage — the key just won't persist
    // across reloads. Not fatal, nothing else here depends on it.
  }
}

export function getApiKey(): string | null {
  return safeGet(API_KEY_STORAGE_KEY);
}

export function setApiKey(key: string): void {
  safeSet(API_KEY_STORAGE_KEY, key.trim());
}

export function clearApiKey(): void {
  try {
    localStorage.removeItem(API_KEY_STORAGE_KEY);
  } catch {
    // Ignore — see safeSet.
  }
}

export function getOrCreateClientId(): string {
  const existing = safeGet(CLIENT_ID_STORAGE_KEY);
  if (existing) return existing;
  const id = crypto.randomUUID();
  safeSet(CLIENT_ID_STORAGE_KEY, id);
  return id;
}
