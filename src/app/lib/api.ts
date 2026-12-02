/**
 * Talks to TrolleyBee's own API (server/app.ts), served from the same site at /api.
 * Sign-in is kept in a secure cookie by Better Auth, so no tokens are handled here.
 */
import { createAuthClient } from 'better-auth/react';

export const API_BASE = '/api';

/** Better Auth client: sign up / sign in / Google / sign out / password reset. */
export const authClient = createAuthClient({
  baseURL: typeof window !== 'undefined' ? window.location.origin : undefined,
  basePath: '/api/auth',
});

/** Error thrown by apiFetch. `message` is a readable sentence from the server. */
export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/**
 * Call the API. Returns the parsed JSON response, or throws ApiError with the
 * server's `error` message (never raw JSON text).
 */
export async function apiFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers as Record<string, string>),
      },
    });
  } catch {
    throw new ApiError(0, "Can't reach TrolleyBee. Check your internet connection.");
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      if (body?.error) message = String(body.error);
    } catch { /* not JSON */ }
    if (response.status === 401) {
      // Session expired or signed out elsewhere — let the auth layer react.
      window.dispatchEvent(new CustomEvent('trolleybee:unauthorized'));
    }
    throw new ApiError(response.status, message);
  }

  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
