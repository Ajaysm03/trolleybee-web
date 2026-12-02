/**
 * Remembers an invite code from a /join?code=… link while the person signs up
 * or logs in, so they don't have to type it.
 */
const KEY = 'trolleybee_pending_invite';

export function savePendingInvite(code: string) {
  const clean = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12);
  if (!clean) return;
  try { sessionStorage.setItem(KEY, clean); } catch { /* storage unavailable */ }
}

export function getPendingInvite(): string | null {
  try { return sessionStorage.getItem(KEY); } catch { return null; }
}

export function clearPendingInvite() {
  try { sessionStorage.removeItem(KEY); } catch { /* storage unavailable */ }
}
