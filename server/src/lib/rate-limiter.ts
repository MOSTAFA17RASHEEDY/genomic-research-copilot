// Simple sliding-window rate limiter, per tool name. This is a single-
// process local tool (not a multi-tenant server), so the goal isn't
// abuse-prevention across users — it's protecting the free Gemini/NCBI
// quotas from a runaway loop or accidental hammering, and demonstrating
// the control a production version of this would need.

interface Window {
  timestamps: number[];
}

const windows = new Map<string, Window>();

export interface RateLimitResult {
  allowed: boolean;
  retryAfterMs?: number;
}

export function checkAndConsume(key: string, maxRequests: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const window = windows.get(key) ?? { timestamps: [] };
  window.timestamps = window.timestamps.filter((t) => now - t < windowMs);

  if (window.timestamps.length >= maxRequests) {
    windows.set(key, window);
    const oldest = window.timestamps[0];
    return { allowed: false, retryAfterMs: windowMs - (now - oldest) };
  }

  window.timestamps.push(now);
  windows.set(key, window);
  return { allowed: true };
}
