import { useEffect, useState } from 'react';
import { apiFetch } from '../../lib/api';

let cached: { googleEnabled: boolean } | null = null;

/** Asks the server which sign-in options are switched on (e.g. Google). */
export function useAuthConfig() {
  const [config, setConfig] = useState(cached ?? { googleEnabled: false });
  useEffect(() => {
    if (cached) return;
    apiFetch<{ googleEnabled: boolean }>('/config')
      .then(c => { cached = c; setConfig(c); })
      .catch(() => { /* keep defaults */ });
  }, []);
  return config;
}

/** Maps the ?error= code Better Auth adds after a failed Google sign-in to a sentence. */
export function oauthErrorMessage(code: string | null): string | null {
  if (!code) return null;
  if (code === 'access_denied') return 'Google sign-in was cancelled.';
  if (code === 'account_not_linked') return 'This email is already registered. Log in with your password first.';
  return 'Google sign-in failed. Please try again.';
}
