/**
 * Keeps data in sync with other family members by re-loading it on a timer
 * ("smart polling"). This replaces Supabase Realtime.
 *
 * - Polls only while the browser tab is visible (no wasted requests in the background).
 * - Refreshes immediately when the tab becomes visible again, the window
 *   regains focus, or the device comes back online.
 * - Never runs two refreshes at the same time.
 */
import { useEffect, useRef } from 'react';

export function usePolling(
  enabled: boolean,
  refresh: () => unknown | Promise<unknown>,
  intervalMs: number,
) {
  // Always call the latest refresh function without restarting the timer.
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  useEffect(() => {
    if (!enabled) return;
    let disposed = false;
    let running = false;
    let timer: ReturnType<typeof setInterval> | null = null;

    const tick = async () => {
      if (disposed || running || document.visibilityState !== 'visible') return;
      running = true;
      try {
        await refreshRef.current();
      } catch {
        /* the refresh function reports its own errors */
      } finally {
        running = false;
      }
    };

    const start = () => {
      if (timer === null) timer = setInterval(tick, intervalMs);
    };
    const stop = () => {
      if (timer !== null) { clearInterval(timer); timer = null; }
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') { tick(); start(); } else { stop(); }
    };

    if (document.visibilityState === 'visible') start();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', tick);
    window.addEventListener('online', tick);

    return () => {
      disposed = true;
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', tick);
      window.removeEventListener('online', tick);
    };
  }, [enabled, intervalMs]);
}

/**
 * Backwards-compatible wrapper for code written for Supabase Realtime.
 * `key` null disables syncing; `_prefix` is no longer used.
 * Default: refresh every 5 seconds while visible.
 */
export function useRealtimeKvSync(
  key: string | null,
  _prefix: string | null,
  onChanged: () => unknown,
  options: { pollMs?: number; debounceMs?: number; fallbackPollMs?: number } = {},
) {
  usePolling(!!key, onChanged, options.pollMs ?? 5_000);
}
