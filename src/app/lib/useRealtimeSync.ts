import { useEffect, useRef, useCallback } from 'react';
import { supabase } from './supabase';
import type { RealtimeChannel } from '@supabase/supabase-js';

/**
 * Hook that subscribes to Supabase Realtime Postgres Changes on the kv_store_22eacafe table.
 * It filters changes client-side by key prefix and calls the provided callback when
 * a matching key is inserted, updated, or deleted.
 *
 * Includes built-in debouncing to batch rapid changes (e.g., bulk item adds)
 * and a long-interval fallback poll in case Realtime isn't enabled on the table.
 *
 * @param channelName - Unique name for the Realtime channel subscription
 * @param keyPrefix - The KV key prefix to watch (e.g., "list:familyId:" or "item:listId:")
 * @param onChanged - Callback invoked when a matching change is detected
 * @param options - Optional configuration (debounce delay, fallback poll interval)
 */
export function useRealtimeKvSync(
  channelName: string | null,
  keyPrefix: string | null,
  onChanged: () => void,
  options: {
    debounceMs?: number;
    fallbackPollMs?: number;
    errorPollMs?: number;
  } = {}
) {
  const { debounceMs = 400, fallbackPollMs = 120000, errorPollMs = 15000 } = options;

  const channelRef = useRef<RealtimeChannel | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fallbackTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const onChangedRef = useRef(onChanged);
  const realtimeActiveRef = useRef(false);
  const channelErrorRef = useRef(false);

  // Always keep the callback ref current to avoid stale closures
  useEffect(() => {
    onChangedRef.current = onChanged;
  }, [onChanged]);

  const debouncedRefresh = useCallback(() => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      onChangedRef.current();
    }, debounceMs);
  }, [debounceMs]);

  useEffect(() => {
    if (!channelName || !keyPrefix) return;

    channelErrorRef.current = false;

    // Subscribe to Postgres Changes on the kv_store table
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'kv_store_22eacafe',
        },
        (payload: any) => {
          const key = payload.new?.key || payload.old?.key || '';
          if (typeof key === 'string' && key.startsWith(keyPrefix)) {
            realtimeActiveRef.current = true;
            debouncedRefresh();
          }
        }
      )
      .subscribe((status: string) => {
        if (status === 'SUBSCRIBED') {
          console.log(`[Realtime] Subscribed to channel: ${channelName}`);
        } else if (status === 'CHANNEL_ERROR' && !channelErrorRef.current) {
          // Only log once per channel lifecycle to avoid console spam
          channelErrorRef.current = true;
          console.log(
            `[Realtime] Channel error for ${channelName}. ` +
            `Falling back to ${errorPollMs / 1000}s polling. ` +
            `To enable Realtime, add kv_store_22eacafe to the supabase_realtime publication.`
          );
          // Remove the failing channel to stop Supabase from retrying endlessly
          if (channelRef.current) {
            supabase.removeChannel(channelRef.current);
            channelRef.current = null;
          }
          // Clear existing fallback timer and start a shorter poll interval
          if (fallbackTimerRef.current) clearInterval(fallbackTimerRef.current);
          fallbackTimerRef.current = setInterval(() => {
            onChangedRef.current();
          }, errorPollMs);
        }
      });

    channelRef.current = channel;

    // Fallback poll in case Realtime isn't enabled on the table
    // Uses a longer interval since Realtime should handle most updates
    fallbackTimerRef.current = setInterval(() => {
      if (!realtimeActiveRef.current && !channelErrorRef.current) {
        // Only poll if Realtime hasn't fired yet and we haven't already switched to error polling
        onChangedRef.current();
      }
    }, fallbackPollMs);

    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (fallbackTimerRef.current) clearInterval(fallbackTimerRef.current);
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
      realtimeActiveRef.current = false;
      channelErrorRef.current = false;
    };
  }, [channelName, keyPrefix, debouncedRefresh, fallbackPollMs, errorPollMs]);
}

/**
 * Hook for subscribing to multiple key prefixes on a single Realtime channel.
 * Useful when you want to listen to both list and item changes simultaneously.
 *
 * @param channelName - Unique channel name
 * @param prefixHandlers - Array of { prefix, onChanged } objects
 * @param options - Optional configuration
 */
export function useRealtimeMultiSync(
  channelName: string | null,
  prefixHandlers: Array<{ prefix: string; onChanged: () => void }>,
  options: {
    debounceMs?: number;
    fallbackPollMs?: number;
    errorPollMs?: number;
  } = {}
) {
  const { debounceMs = 400, fallbackPollMs = 120000, errorPollMs = 15000 } = options;

  const channelRef = useRef<RealtimeChannel | null>(null);
  const debounceTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const fallbackTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const handlersRef = useRef(prefixHandlers);
  const realtimeActiveRef = useRef(false);
  const channelErrorRef = useRef(false);

  useEffect(() => {
    handlersRef.current = prefixHandlers;
  }, [prefixHandlers]);

  useEffect(() => {
    if (!channelName || prefixHandlers.length === 0) return;

    channelErrorRef.current = false;

    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'kv_store_22eacafe',
        },
        (payload: any) => {
          const key = payload.new?.key || payload.old?.key || '';
          if (typeof key !== 'string') return;

          for (const handler of handlersRef.current) {
            if (key.startsWith(handler.prefix)) {
              realtimeActiveRef.current = true;
              // Debounce per prefix
              const existing = debounceTimersRef.current.get(handler.prefix);
              if (existing) clearTimeout(existing);
              debounceTimersRef.current.set(
                handler.prefix,
                setTimeout(() => {
                  handler.onChanged();
                  debounceTimersRef.current.delete(handler.prefix);
                }, debounceMs)
              );
              break; // Only match first prefix
            }
          }
        }
      )
      .subscribe((status: string) => {
        if (status === 'SUBSCRIBED') {
          console.log(`[Realtime] Multi-sync subscribed: ${channelName}`);
        } else if (status === 'CHANNEL_ERROR' && !channelErrorRef.current) {
          channelErrorRef.current = true;
          console.log(
            `[Realtime] Multi-sync channel error for ${channelName}. ` +
            `Falling back to ${errorPollMs / 1000}s polling.`
          );
          if (channelRef.current) {
            supabase.removeChannel(channelRef.current);
            channelRef.current = null;
          }
          if (fallbackTimerRef.current) clearInterval(fallbackTimerRef.current);
          fallbackTimerRef.current = setInterval(() => {
            for (const handler of handlersRef.current) {
              handler.onChanged();
            }
          }, errorPollMs);
        }
      });

    channelRef.current = channel;

    // Fallback poll - refresh all handlers
    fallbackTimerRef.current = setInterval(() => {
      if (!realtimeActiveRef.current && !channelErrorRef.current) {
        for (const handler of handlersRef.current) {
          handler.onChanged();
        }
      }
    }, fallbackPollMs);

    return () => {
      debounceTimersRef.current.forEach(timer => clearTimeout(timer));
      debounceTimersRef.current.clear();
      if (fallbackTimerRef.current) clearInterval(fallbackTimerRef.current);
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current);
        channelRef.current = null;
      }
      realtimeActiveRef.current = false;
      channelErrorRef.current = false;
    };
  }, [channelName, debounceMs, fallbackPollMs, errorPollMs]);
}