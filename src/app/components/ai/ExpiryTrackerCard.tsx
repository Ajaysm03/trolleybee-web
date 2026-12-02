import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw, AlertTriangle, Clock, ChefHat, Lightbulb, PackageOpen, Bell, BellOff, BellRing } from 'lucide-react';
import { t } from '../../lib/i18n';
import type { SupportedLanguage } from '../../lib/types';
import { motion } from 'motion/react';
import { useAiCache } from './AiCacheContext';
import { toast } from 'sonner';

interface Props {
  familyGroupId?: string;
  language: SupportedLanguage;
}

function formatCacheAge(ageMs: number | null, language: SupportedLanguage): string {
  if (ageMs === null) return '';
  const mins = Math.floor(ageMs / 60000);
  if (mins < 1) return t('ai.cached_just_now', language);
  if (mins < 60) return t('ai.cached_ago', language).replace('{time}', t('ai.cached_min', language).replace('{min}', String(mins)));
  const hours = Math.floor(mins / 60);
  if (hours < 24) return t('ai.cached_ago', language).replace('{time}', t('ai.cached_hour', language).replace('{hour}', String(hours)));
  const days = Math.floor(hours / 24);
  return t('ai.cached_ago', language).replace('{time}', t('ai.cached_day', language).replace('{day}', String(days)));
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

  const urgencyConfig: Record<string, { bg: string; border: string; badge: string; badgeText: string; dot: string }> = {
    expired: {
      bg: 'bg-red-50 dark:bg-red-950/30', border: 'border-red-200 dark:border-red-800',
      badge: 'bg-red-500', badgeText: t('ai.expired', language), dot: 'bg-red-500',
    },
    critical: {
      bg: 'bg-orange-50 dark:bg-orange-950/30', border: 'border-orange-200 dark:border-orange-800',
      badge: 'bg-orange-500', badgeText: t('ai.critical', language), dot: 'bg-orange-500',
    },
    soon: {
      bg: 'bg-amber-50 dark:bg-amber-950/30', border: 'border-amber-200 dark:border-amber-800',
      badge: 'bg-amber-500', badgeText: t('ai.expiring_soon', language), dot: 'bg-amber-500',
    },
    fresh: {
      bg: 'bg-green-50 dark:bg-green-950/30', border: 'border-green-200 dark:border-green-800',
      badge: 'bg-green-500', badgeText: t('ai.fresh', language), dot: 'bg-green-500',
    },
    stable: {
      bg: 'bg-blue-50 dark:bg-blue-950/30', border: 'border-blue-200 dark:border-blue-800',
      badge: 'bg-blue-500', badgeText: t('ai.stable', language), dot: 'bg-blue-500',
    },
  };

  const getDaysLabel = (days: number) => {
    if (days < 0) return t('ai.days_ago', language).replace('{days}', String(Math.abs(days)));
    return t('ai.days_left', language).replace('{days}', String(days));
  };

  /* ──── Empty State ──── */
  if (!data && !loading && !error) {
    return (
      <div className="mt-4 flex flex-col items-center justify-center py-12 sm:py-16 text-center">
        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-orange-100 to-amber-100 dark:from-orange-900/30 dark:to-amber-900/30 flex items-center justify-center mb-4">
          <Clock className="w-8 h-8 sm:w-10 sm:h-10 text-orange-500" />
        </div>
        <h3 className="font-semibold text-foreground mb-1 text-base sm:text-lg">{t('ai.expiry', language)}</h3>
        <p className="text-sm text-muted-foreground mb-6 max-w-xs sm:max-w-sm">{t('ai.expiry_desc', language)}</p>
        <button
          onClick={analyze}
          disabled={!familyGroupId}
          className="px-6 py-2.5 sm:px-8 sm:py-3 bg-gradient-to-r from-orange-500 to-amber-500 text-white rounded-xl font-medium text-sm shadow-lg shadow-orange-200 dark:shadow-orange-900/30 hover:opacity-90 transition-opacity disabled:opacity-50"
        >
          {t('ai.analyze', language)}
        </button>
      </div>
    );
  }

  /* ──── Loading ──── */
  if (loading && !data) {
    return (
      <div className="mt-4 flex flex-col items-center justify-center py-16 sm:py-20">
        <div className="w-12 h-12 rounded-full border-3 border-orange-200 border-t-orange-500 animate-spin mb-4" />
        <p className="text-sm text-muted-foreground">{t('ai.analyzing', language)}</p>
      </div>
    );
  }

  /* ──── Error ──── */
  if (error && !data) {
    return (
      <div className="mt-4 flex flex-col items-center justify-center py-12 text-center">
        <AlertTriangle className="w-10 h-10 text-red-400 mb-3" />
        <p className="text-sm text-red-500 mb-4 max-w-xs sm:max-w-sm break-words">{error}</p>
        <button onClick={analyze} className="text-sm text-orange-500 font-medium px-4 py-2.5 rounded-xl hover:bg-muted">{t('ai.refresh', language)}</button>
      </div>
    );
  }

  if (!data) return null;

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

  return (
    <div className="mt-3 space-y-4">
      {/* Cache Status */}
      <div className="flex items-center justify-between px-1 flex-wrap gap-1">
        <p className="text-[10px] sm:text-[11px] text-muted-foreground flex items-center">
          {formatCacheAge(cacheAge, language)}
          {loading && <span className="ml-1.5 inline-flex items-center gap-1 text-orange-500"><RefreshCw className="w-2.5 h-2.5 animate-spin" /></span>}
        </p>
        <p className="text-[10px] sm:text-[11px] text-muted-foreground/60">{t('ai.auto_refresh', language)}</p>
      </div>

      {/* ──── Notification Toggle Card ──── */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-card rounded-2xl border border-border p-3 sm:p-4"
      >
        {/* Row layout on sm+, stacks controls below on very small screens */}
        <div className="flex items-start sm:items-center gap-3 flex-wrap sm:flex-nowrap">
          {/* Icon */}
          <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
            notifyEnabled && notifyPerm === 'granted'
              ? 'bg-orange-100 dark:bg-orange-900/30'
              : 'bg-muted/40'
          }`}>
            {notifyEnabled && notifyPerm === 'granted' ? (
              <BellRing className="w-4 h-4 sm:w-5 sm:h-5 text-orange-500" />
            ) : notifyPerm === 'denied' ? (
              <BellOff className="w-4 h-4 sm:w-5 sm:h-5 text-muted-foreground" />
            ) : (
              <Bell className="w-4 h-4 sm:w-5 sm:h-5 text-muted-foreground" />
            )}
          </div>

          {/* Label */}
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-foreground">{t('ai.notify_title', language)}</p>
            <p className="text-[10px] sm:text-[11px] text-muted-foreground leading-snug">
              {notifyPerm === 'denied'
                ? t('ai.notify_denied', language)
                : notifyEnabled && notifyPerm === 'granted'
                  ? t('ai.notify_schedule', language)
                  : t('ai.notify_desc', language)
              }
            </p>
            {lastNotifyCheck && notifyEnabled && (
              <p className="text-[10px] sm:text-[11px] text-muted-foreground/70 mt-0.5">
                {t('ai.notify_last_checked', language).replace('{time}', lastNotifyCheck)}
              </p>
            )}
          </div>

          {/* Controls */}
          <div className="flex items-center gap-2 flex-shrink-0 ml-auto">
            {notifyEnabled && notifyPerm === 'granted' && (
              <button
                onClick={triggerManualCheck}
                className="text-[10px] sm:text-[11px] px-2 py-1 text-orange-500 hover:bg-orange-50 dark:hover:bg-orange-950/20 rounded-lg transition-colors whitespace-nowrap"
              >
                {t('ai.notify_check_now', language)}
              </button>
            )}
            <button
              onClick={toggleNotifications}
              role="switch"
              aria-checked={notifyEnabled && notifyPerm === 'granted'}
              aria-label={t('ai.notify_title', language)}
              disabled={notifyPerm === 'denied' || notifyPerm === 'unsupported'}
              className={`relative w-11 h-6 rounded-full transition-colors flex-shrink-0 ${
                notifyEnabled && notifyPerm === 'granted'
                  ? 'bg-orange-500'
                  : 'bg-muted-foreground/20'
              } ${notifyPerm === 'denied' || notifyPerm === 'unsupported' ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer'}`}
            >
              <div className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                notifyEnabled && notifyPerm === 'granted' ? 'translate-x-[22px]' : 'translate-x-0.5'
              }`} />
            </button>
          </div>
        </div>
      </motion.div>

      {/* ──── Summary Stats ──── */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-card rounded-2xl border border-border p-4 sm:p-5"
      >
        <p className="text-sm sm:text-base font-medium text-foreground mb-3">{typeof data?.summary?.headline === 'string' ? data.summary.headline : ''}</p>
        {/* 2-col on tiny screens, 4-col otherwise */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2">
          {[
            { label: t('ai.expired', language), count: hasItems ? liveCounts.expired : (Number(data?.summary?.expired) || 0), color: 'text-red-500', bg: 'bg-red-100 dark:bg-red-900/30' },
            { label: t('ai.expiring_soon', language), count: hasItems ? liveCounts.expiringSoon : (Number(data?.summary?.expiring_soon) || 0), color: 'text-amber-500', bg: 'bg-amber-100 dark:bg-amber-900/30' },
            { label: t('ai.fresh', language), count: hasItems ? items.filter((i: any) => i.urgency === 'fresh').length : (Number(data?.summary?.fresh) || 0), color: 'text-green-500', bg: 'bg-green-100 dark:bg-green-900/30' },
            { label: t('ai.stable', language), count: Number(data?.summary?.total_tracked) || items.length, color: 'text-blue-500', bg: 'bg-blue-100 dark:bg-blue-900/30' },
          ].map((stat, idx) => (
            <div key={idx} className={`${stat.bg} rounded-xl p-2 sm:p-2.5 text-center`}>
              <p className={`text-lg sm:text-xl font-bold ${stat.color}`}>{stat.count}</p>
              <p className="text-[10px] sm:text-[11px] text-muted-foreground leading-tight break-words">{stat.label}</p>
            </div>
          ))}
        </div>
      </motion.div>

      {/* ──── Item List — 2 columns on tablet+ ──── */}
      {hasItems ? (
        <div>
          <h3 className="text-sm sm:text-base font-semibold text-foreground mb-2 px-1">{t('ai.expiry_summary', language)}</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {sortedItems.map((item: any, idx: number) => {
              const config = urgencyConfig[item.urgency] || urgencyConfig.stable;
              const isExpanded = expandedItem === idx;

              return (
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.05 }}
                  className={isExpanded ? 'md:col-span-2' : ''}
                >
                  <button
                    onClick={() => setExpandedItem(isExpanded ? null : idx)}
                    aria-expanded={isExpanded}
                    className={`w-full text-left border rounded-xl p-3 sm:p-3.5 transition-all ${config.bg} ${config.border}`}
                  >
                    <div className="flex items-center gap-2.5 sm:gap-3">
                      <span className="text-xl sm:text-2xl flex-shrink-0">{item.emoji ?? ''}</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 sm:gap-2 mb-0.5 flex-wrap">
                          <p className="text-sm font-semibold text-foreground truncate">{item.name ?? ''}</p>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded-full text-white font-medium flex-shrink-0 ${config.badge}`}>
                            {config.badgeText}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-[11px] text-muted-foreground flex-wrap">
                          <span>{getDaysLabel(item.days_remaining)}</span>
                          <span className="hidden xs:inline">·</span>
                          <span>{item.estimated_expiry ?? ''}</span>
                        </div>
                      </div>
                      <div className={`w-2 h-2 rounded-full flex-shrink-0 ${config.dot}`} />
                    </div>
                  </button>

                  {/* Expanded Details */}
                  {isExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      className="overflow-hidden"
                    >
                      <div className="mx-1 sm:mx-2 mt-1 bg-card border border-border rounded-xl p-3 sm:p-4 space-y-2.5">
                        {item.storage_tip && (
                          <div className="flex gap-2">
                            <Lightbulb className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-500 mt-0.5 flex-shrink-0" />
                            <div className="min-w-0">
                              <p className="text-[10px] sm:text-[11px] font-medium text-muted-foreground mb-0.5">{t('ai.storage_tip', language)}</p>
                              <p className="text-xs sm:text-sm text-foreground leading-relaxed">{item.storage_tip}</p>
                            </div>
                          </div>
                        )}
                        {item.recipe_suggestion && (
                          <div className="flex gap-2">
                            <ChefHat className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-orange-500 mt-0.5 flex-shrink-0" />
                            <div className="min-w-0">
                              <p className="text-[10px] sm:text-[11px] font-medium text-muted-foreground mb-0.5">{t('ai.recipe_idea', language)}</p>
                              <p className="text-xs sm:text-sm text-foreground leading-relaxed">{item.recipe_suggestion}</p>
                            </div>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </motion.div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center py-8 sm:py-12 text-center">
          <PackageOpen className="w-10 h-10 sm:w-12 sm:h-12 text-muted-foreground/50 mb-3" />
          <p className="text-sm font-medium text-muted-foreground">{t('ai.no_perishables', language)}</p>
          <p className="text-xs text-muted-foreground/70 mt-1 max-w-[260px] sm:max-w-sm">{t('ai.no_perishables_desc', language)}</p>
        </div>
      )}

      {/* Weekly Tip */}
      {typeof data?.weekly_tip === 'string' && data.weekly_tip && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-br from-orange-50 to-amber-50 dark:from-orange-950/20 dark:to-amber-950/20 border border-orange-200 dark:border-orange-800 rounded-2xl p-4 sm:p-5"
        >
          <div className="flex items-center gap-2 mb-2">
            <Lightbulb className="w-4 h-4 text-orange-500" />
            <h4 className="text-sm sm:text-base font-semibold text-foreground">{t('ai.weekly_tip', language)}</h4>
          </div>
          <p className="text-xs sm:text-sm text-foreground leading-relaxed">{data.weekly_tip}</p>
        </motion.div>
      )}

      {/* Refresh */}
      <div className="flex justify-center pt-2 pb-2">
        <button
          onClick={analyze}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 text-sm text-orange-500 hover:text-orange-600 font-medium transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          {t('ai.refresh', language)}
        </button>
      </div>
    </div>
  );
}