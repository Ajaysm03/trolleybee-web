/**
 * Shared types and helpers for API routes.
 */
import type { Context } from 'hono';

export type SessionUser = { id: string; name: string; email: string; image?: string | null };

/** Hono environment: every route after the auth middleware can call c.get('user'). */
export type AppEnv = { Variables: { user: SessionUser } };

/** Throw this from a route to send `{ error: message }` with the given HTTP status. */
export class HttpError extends Error {
  constructor(public status: 400 | 401 | 403 | 404 | 409 | 413 | 422 | 429 | 500 | 502 | 503, message: string) {
    super(message);
  }
}

/** Read and parse the JSON body; returns {} for an empty body instead of throwing. */
export async function readJson<T = any>(c: Context): Promise<T> {
  try {
    return (await c.req.json()) as T;
  } catch {
    return {} as T;
  }
}

// ── Simple per-instance rate limiter ────────────────────────────────────────
// Vercel may run several instances, so this is a soft limit that stops a single
// client from hammering expensive routes (AI, receipt scanning, invite guessing).
const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const entry = buckets.get(key);
  if (!entry || entry.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  entry.count++;
  if (entry.count > max) {
    throw new HttpError(429, 'Too many requests. Please wait a moment and try again.');
  }
}
