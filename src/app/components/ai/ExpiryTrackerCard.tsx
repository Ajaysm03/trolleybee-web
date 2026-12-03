import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw, ChefHat, Lightbulb, Bell, BellOff, BellRing, ChevronDown } from 'lucide-react';
import { t } from '../../lib/i18n';
import type { SupportedLanguage } from '../../lib/types';
import { motion } from 'motion/react';
import { useAiCache } from './AiCacheContext';
import { toast } from 'sonner';
import { GlassArt, artForItem } from '../glass/GlassArt';
import {
  InsightShell,
  InsightPoint,
  InsightFooter,
  InsightSkeleton,
  InsightSubhead,
  DarkPillButton,
  StatusBanner,
  formatCacheAge,
} from './InsightCard';

interface Props {
  familyGroupId?: string;
  language: SupportedLanguage;
}

type NotifyPermission = 'default' | 'granted' | 'denied' | 'unsupported';

function getNotifyPermission(): NotifyPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission as NotifyPermission;
}

type NotifyKind = 'expired' | 'expiring';

/**
 * Show a notification. Each kind has its own tag so an "expired" alert never
 * replaces an "expiring soon" one. Uses the service worker when there is one
 * (required on Android/installed PWAs), otherwise the plain Notification API.
 */
function sendExpiryNotification(kind: NotifyKind, title: string, body: string, icon?: string) {
  if (getNotifyPermission() !== 'granted') return;
  const options: NotificationOptions = {
    body,
    icon: icon || '/favicon.ico',
    tag: `trolleybee-expiry-${kind}`,
  };

  const showDirectly = () => {
    try {
      const n = new Notification(title, options);
      setTimeout(() => n.close(), 8000);
    } catch (err) {
      console.warn('Notification failed:', err);
    }
  };

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && navigator.serviceWorker?.controller) {
    navigator.serviceWorker.ready
      .then((registration) => registration.showNotification(title, options))
      .catch(() => showDirectly());
  } else {
    showDirectly();
  }
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Parse "YYYY-MM-DD" (or a full ISO date) as a LOCAL calendar day. */
function parseLocalDay(value: unknown): Date | null {
  if (typeof value !== 'string' || !value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return isNaN(d.getTime()) ? null : d;
}

/** Whole days from today (local) until the item's expiry date; null if unknown. */
function daysUntil(expiry: unknown): number | null {
  const day = parseLocalDay(expiry);
  if (!day) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((day.getTime() - today.getTime()) / DAY_MS);
}

/**
 * Work out an item's urgency from its expiry date *now*, instead of trusting
 * the urgency the AI calculated when the analysis was cached (maybe days ago).
 */
function currentUrgency(item: any): string {
  const days = daysUntil(item?.expires_at ?? item?.estimated_expiry);
  if (days === null) return typeof item?.urgency === 'string' ? item.urgency : 'stable';
  if (days < 0) return 'expired';
  if (days <= 1) return 'critical';
  if (days <= 3) return 'soon';
  // Keep the AI's "stable" label for long-life items
  return item?.urgency === 'stable' ? 'stable' : 'fresh';
}

function currentDaysRemaining(item: any): number {
  const days = daysUntil(item?.expires_at ?? item?.estimated_expiry);
  if (days !== null) return days;
  return Number(item?.days_remaining) || 0;
}

function countUrgentItems(items: any[]) {
  let expired = 0;
  let expiringSoon = 0;
  for (const item of items) {
    const urgency = currentUrgency(item);
    if (urgency === 'expired') expired++;
    else if (urgency === 'critical' || urgency === 'soon') expiringSoon++;
  }
  return { expired, expiringSoon };
}

export function ExpiryTrackerCard({ familyGroupId, language }: Props) {
  const {
    expiryData: data,
    expiryLoading: loading,
    expiryError: error,
    fetchExpiry,
    getCacheAge,
  } = useAiCache();

  const [expandedItem, setExpandedItem] = useState<number | null>(null);
  const [notifyPerm, setNotifyPerm] = useState<NotifyPermission>(getNotifyPermission);
  const [notifyEnabled, setNotifyEnabled] = useState(() => {
    try { return localStorage.getItem('trolleybee-expiry-notify') === 'true'; } catch { return false; }
  });
  const [lastNotifyCheck, setLastNotifyCheck] = useState<string | null>(() => {
    try { return localStorage.getItem('trolleybee-expiry-last-check'); } catch { return null; }
  });

  // Load (from cache when possible) whenever the family or language changes.
  useEffect(() => {
    if (familyGroupId) {
      fetchExpiry(familyGroupId, language).catch(() => {});
    }
  }, [familyGroupId, language, fetchExpiry]);

  // Background notification checker
  useEffect(() => {
    if (!notifyEnabled || notifyPerm !== 'granted' || !data) return;
    const checkAndNotify = () => {
      const items: any[] = Array.isArray(data?.items) ? data.items : [];
      // Recalculate from the expiry dates at the moment of checking
      const { expired, expiringSoon } = countUrgentItems(items);
      let lastCheck: string | null = null;
      try { lastCheck = localStorage.getItem('trolleybee-expiry-last-notify-ts'); } catch { /* ignore */ }
      const now = Date.now();
      if (lastCheck && (now - parseInt(lastCheck, 10)) < 3600000) return;
      if (expired > 0) {
        sendExpiryNotification(
          'expired',
          t('ai.notify_expired_title', language),
          t('ai.notify_expired_body', language).replace('{count}', String(expired)),
        );
      }
      if (expiringSoon > 0) {
        sendExpiryNotification(
          'expiring',
          t('ai.notify_expiring_title', language),
          t('ai.notify_expiring_body', language).replace('{count}', String(expiringSoon)),
        );
      }
      if (expired > 0 || expiringSoon > 0) {
        try { localStorage.setItem('trolleybee-expiry-last-notify-ts', String(now)); } catch { /* ignore */ }
      }
    };
    checkAndNotify();
    const interval = setInterval(checkAndNotify, 30 * 60 * 1000);
    return () => clearInterval(interval);
  }, [notifyEnabled, notifyPerm, data, language]);

  const requestNotifyPermission = useCallback(async () => {
    if (!('Notification' in window)) { setNotifyPerm('unsupported'); return; }
    try {
      const permission = await Notification.requestPermission();
      setNotifyPerm(permission as NotifyPermission);
      if (permission === 'granted') {
        setNotifyEnabled(true);
        try { localStorage.setItem('trolleybee-expiry-notify', 'true'); } catch { /* ignore */ }
        toast.success(t('ai.notify_enabled', language));
      }
    } catch (err) {
      console.error('Notification permission error:', err);
    }
  }, [language]);

  const toggleNotifications = useCallback(() => {
    if (notifyPerm !== 'granted') { requestNotifyPermission(); return; }
    const newVal = !notifyEnabled;
    setNotifyEnabled(newVal);
    try { localStorage.setItem('trolleybee-expiry-notify', String(newVal)); } catch { /* ignore */ }
    if (newVal) toast.success(t('ai.notify_enabled', language));
  }, [notifyPerm, notifyEnabled, requestNotifyPermission, language]);

  const triggerManualCheck = useCallback(() => {
    if (!data) return;
    const items: any[] = Array.isArray(data?.items) ? data.items : [];
    const { expired, expiringSoon } = countUrgentItems(items);
    if (expired > 0) {
      sendExpiryNotification(
        'expired',
        t('ai.notify_expired_title', language),
        t('ai.notify_expired_body', language).replace('{count}', String(expired)),
      );
    }
    if (expiringSoon > 0) {
      sendExpiryNotification(
        'expiring',
        t('ai.notify_expiring_title', language),
        t('ai.notify_expiring_body', language).replace('{count}', String(expiringSoon)),
      );
    }
    if (expired === 0 && expiringSoon === 0) {
      toast.success(t('ai.fresh', language));
    }
    const now = new Date().toLocaleTimeString();
    setLastNotifyCheck(now);
    try { localStorage.setItem('trolleybee-expiry-last-check', now); } catch { /* ignore */ }
  }, [data, language]);

  const analyze = () => familyGroupId && fetchExpiry(familyGroupId, language, true).catch(() => {});


  // Coloured tag per urgency (dot + soft pill, like the Activity kind tags)
  const urgencyConfig: Record<string, { tag: string; dot: string; label: string; row: string }> = {
    expired: { tag: 'bg-[rgba(247,180,203,0.8)] text-[#1C1C1E]', dot: '#B3261E', label: t('ai.expired', language), row: 'bg-destructive/10' },
    critical: { tag: 'bg-[rgba(247,190,138,0.85)] text-[#1C1C1E]', dot: '#9A5A0E', label: t('ai.critical', language), row: 'bg-warning/10' },
    soon: { tag: 'bg-[rgba(248,210,122,0.8)] text-[#1C1C1E]', dot: '#9A5A0E', label: t('ai.expiring_soon', language), row: '' },
    fresh: { tag: 'bg-[rgba(220,242,74,0.75)] text-[#1C1C1E]', dot: '#4F7A1C', label: t('ai.fresh', language), row: '' },
    stable: { tag: 'bg-[rgba(191,211,255,0.8)] text-[#1C1C1E]', dot: '#3D5FC4', label: t('ai.stable', language), row: '' },
  };

  const getDaysLabel = (days: number) => {
    if (days < 0) return t('ai.days_ago', language).replace('{days}', String(Math.abs(days)));
    return t('ai.days_left', language).replace('{days}', String(days));
  };

  const title = t('ai.expiry', language);

  /* ──── Empty / loading / error-without-data ──── */
  if (!data) {
    return (
      <>
        {error && !loading && <StatusBanner>{error}</StatusBanner>}
        <InsightShell art="milk" title={title}>
          {loading ? (
            <InsightSkeleton label={t('ai.analyzing', language)} />
          ) : (
            <>
              <p className="m-0 text-base leading-[1.4] text-foreground">{t('ai.expiry_desc', language)}</p>
              <InsightFooter>
                <DarkPillButton
                  label={error ? t('ai.refresh', language) : t('ai.analyze', language)}
                  icon={error ? 'refresh' : 'sparkle'}
                  onClick={analyze}
                  disabled={!familyGroupId}
                />
              </InsightFooter>
            </>
          )}
        </InsightShell>
      </>
    );
  }

  // AI output can be incomplete — keep only object items and recompute
  // urgency/days from the expiry dates so cached results stay accurate.
  const items: any[] = (Array.isArray(data?.items) ? data.items : [])
    .filter((i: unknown) => i && typeof i === 'object')
    .map((i: any) => ({ ...i, urgency: currentUrgency(i), days_remaining: currentDaysRemaining(i) }));
  const hasItems = items.length > 0;
  const urgencyOrder: Record<string, number> = { expired: 0, critical: 1, soon: 2, fresh: 3, stable: 4 };
  const sortedItems = [...items].sort((a: any, b: any) => (urgencyOrder[a.urgency] ?? 5) - (urgencyOrder[b.urgency] ?? 5));
  const liveCounts = countUrgentItems(items);
  const cacheAge = getCacheAge('expiry');
  const headline = typeof data?.summary?.headline === 'string' ? data.summary.headline : '';
  const notifyOn = notifyEnabled && notifyPerm === 'granted';

  const counts = [
    { label: t('ai.expired', language), count: hasItems ? liveCounts.expired : (Number(data?.summary?.expired) || 0), key: 'expired' },
    { label: t('ai.expiring_soon', language), count: hasItems ? liveCounts.expiringSoon : (Number(data?.summary?.expiring_soon) || 0), key: 'soon' },
    { label: t('ai.fresh', language), count: hasItems ? items.filter((i: any) => i.urgency === 'fresh').length : (Number(data?.summary?.fresh) || 0), key: 'fresh' },
    { label: t('ai.stable', language), count: Number(data?.summary?.total_tracked) || items.length, key: 'stable' },
  ];

  return (
    <>
      {error && <StatusBanner>{error}</StatusBanner>}

      <InsightShell
        art="milk"
        title={title}
        meta={
          <>
            {formatCacheAge(cacheAge, language)}
            {loading && <RefreshCw className="w-3 h-3 animate-spin" aria-hidden="true" />}
          </>
        }
      >
        {headline && <p className="m-0 text-base leading-[1.4] text-foreground">{headline}</p>}

        {/* Counts as kind tags */}
        <div className="flex flex-wrap gap-1.5">
          {counts.map((c) => {
            const cfg = urgencyConfig[c.key];
            return (
              <span key={c.key} className={`h-7 px-2.5 rounded-full flex items-center gap-1.5 text-xs font-semibold ${cfg.tag}`}>
                <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full" style={{ background: cfg.dot }} />
                <span className="tabular-nums">{c.count}</span>
                <span className="font-medium">{c.label}</span>
              </span>
            );
          })}
        </div>

        {/* Items as point rows (tap to see storage tip / recipe idea) */}
        {hasItems ? (
          <>
            <InsightSubhead>{t('ai.expiry_summary', language)}</InsightSubhead>
            <div className="flex flex-col gap-1.5">
              {sortedItems.map((item: any, idx: number) => {
                const cfg = urgencyConfig[item.urgency] || urgencyConfig.stable;
                const isExpanded = expandedItem === idx;
                const hasDetails = !!(item.storage_tip || item.recipe_suggestion);
                return (
                  <div key={idx} className={`rounded-2xl bg-[var(--glass-tile)] ${cfg.row}`}>
                    <button
                      type="button"
                      onClick={() => setExpandedItem(isExpanded ? null : idx)}
                      aria-expanded={isExpanded}
                      className="w-full min-h-12 py-1.5 pl-1.5 pr-3 flex items-center gap-2.5 text-left"
                    >
                      <span aria-hidden="true" className="shrink-0 w-9 h-9">
                        <GlassArt art={artForItem(item.name, item.category)} size={36} />
                      </span>
                      <span className="flex-1 min-w-0 text-sm leading-[1.35] text-foreground">
                        <span className="font-semibold">{item.name ?? ''}</span>
                        <span className="block text-[13px] text-muted-foreground">
                          {getDaysLabel(item.days_remaining)}
                          {item.estimated_expiry ? ` · ${item.estimated_expiry}` : ''}
                        </span>
                      </span>
                      <span className={`h-[22px] px-2 rounded-full flex items-center gap-1.5 text-[11px] font-semibold shrink-0 ${cfg.tag}`}>
                        <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full" style={{ background: cfg.dot }} />
                        {cfg.label}
                      </span>
                      {hasDetails && (
                        <ChevronDown className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform ${isExpanded ? 'rotate-180' : ''}`} aria-hidden="true" />
                      )}
                    </button>

                    {isExpanded && hasDetails && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        className="overflow-hidden"
                      >
                        <div className="px-3 pb-3 pt-1 flex flex-col gap-2.5">
                          {item.storage_tip && (
                            <div className="flex gap-2">
                              <Lightbulb className="w-4 h-4 text-warning mt-0.5 shrink-0" aria-hidden="true" />
                              <div className="min-w-0">
                                <p className="section-label m-0 mb-0.5">{t('ai.storage_tip', language)}</p>
                                <p className="m-0 text-sm text-foreground leading-relaxed">{item.storage_tip}</p>
                              </div>
                            </div>
                          )}
                          {item.recipe_suggestion && (
                            <div className="flex gap-2">
                              <ChefHat className="w-4 h-4 text-foreground mt-0.5 shrink-0" aria-hidden="true" />
                              <div className="min-w-0">
                                <p className="section-label m-0 mb-0.5">{t('ai.recipe_idea', language)}</p>
                                <p className="m-0 text-sm text-foreground leading-relaxed">{item.recipe_suggestion}</p>
                              </div>
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <InsightPoint art="box">
            <span className="font-semibold">{t('ai.no_perishables', language)}</span>
            <span className="block text-[13px] text-muted-foreground mt-0.5">{t('ai.no_perishables_desc', language)}</span>
          </InsightPoint>
        )}

        {/* Weekly tip */}
        {typeof data?.weekly_tip === 'string' && data.weekly_tip && (
          <InsightPoint art="notepad" className="bg-[#DCF24A]/25 dark:bg-[#DCF24A]/10">
            <span className="font-semibold">{t('ai.weekly_tip', language)}</span>
            <span className="block text-[13px] text-foreground/80 mt-0.5">{data.weekly_tip}</span>
          </InsightPoint>
        )}

        <InsightFooter note={t('ai.auto_refresh', language)}>
          <DarkPillButton label={t('ai.refresh', language)} onClick={analyze} disabled={loading} spinning={loading} />
        </InsightFooter>
      </InsightShell>

      {/* Expiry reminders — a settings-style row with a switch */}
      <section className="glass rounded-[28px] p-4 flex items-center gap-3 flex-wrap">
        <span
          aria-hidden="true"
          className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${notifyOn ? 'bg-[#1C1C1E]' : 'glass-tile bg-[var(--glass-tile)]'}`}
        >
          {notifyOn ? (
            <BellRing className="w-5 h-5 text-[#DCF24A]" />
          ) : notifyPerm === 'denied' ? (
            <BellOff className="w-5 h-5 text-muted-foreground" />
          ) : (
            <Bell className="w-5 h-5 text-foreground" />
          )}
        </span>
        <div className="flex-1 min-w-0">
          <p className="m-0 text-base text-foreground">{t('ai.notify_title', language)}</p>
          <p className="m-0 text-xs text-muted-foreground leading-snug">
            {notifyPerm === 'denied'
              ? t('ai.notify_denied', language)
              : notifyOn
                ? t('ai.notify_schedule', language)
                : t('ai.notify_desc', language)}
          </p>
          {lastNotifyCheck && notifyEnabled && (
            <p className="m-0 text-xs text-muted-foreground/80 mt-0.5">
              {t('ai.notify_last_checked', language).replace('{time}', lastNotifyCheck)}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0 ml-auto">
          {notifyOn && (
            <button
              type="button"
              onClick={triggerManualCheck}
              className="h-9 px-3.5 rounded-full glass-tile bg-[var(--glass-tile)] text-[13px] font-medium text-foreground hover:bg-[var(--glass-strong)] transition-colors whitespace-nowrap"
            >
              {t('ai.notify_check_now', language)}
            </button>
          )}
          <button
            type="button"
            onClick={toggleNotifications}
            role="switch"
            aria-checked={notifyOn}
            aria-label={t('ai.notify_title', language)}
            disabled={notifyPerm === 'denied' || notifyPerm === 'unsupported'}
            className={`w-[52px] h-8 p-[3px] rounded-full flex transition-colors duration-200 ${
              notifyOn ? 'bg-primary justify-end' : 'bg-foreground/20 justify-start'
            } ${notifyPerm === 'denied' || notifyPerm === 'unsupported' ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}
          >
            <span className="w-[26px] h-[26px] rounded-full bg-white dark:bg-[#1C1C1E] shadow-[0_2px_6px_rgba(0,0,0,0.2)]" />
          </button>
        </div>
      </section>
    </>
  );
}
