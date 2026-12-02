import React, { useEffect } from 'react';
import { RefreshCw, TrendingUp, TrendingDown, Minus, AlertTriangle, PiggyBank } from 'lucide-react';
import { t } from '../../lib/i18n';
import type { SupportedLanguage } from '../../lib/types';
import { motion } from 'motion/react';
import { useAiCache } from './AiCacheContext';
import { useCurrency } from '../../lib/currencyContext';
import { formatCurrency } from '../../lib/formatCurrency';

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

export function BudgetAdvisorCard({ familyGroupId, language }: Props) {
  const {
    budgetData: data,
    budgetLoading: loading,
    budgetError: error,
    fetchBudget,
    getCacheAge,
  } = useAiCache();

  const { currency } = useCurrency();

  // Load (from cache when possible) whenever the family or language changes.
  // fetchBudget returns the cached result instantly if it is still fresh.
  useEffect(() => {
    if (familyGroupId) {
      fetchBudget(familyGroupId, language).catch(() => {});
    }
  }, [familyGroupId, language, fetchBudget]);

  const analyze = () => familyGroupId && fetchBudget(familyGroupId, language, true).catch(() => {});

  const trendIcon = data?.summary?.trend === 'up' ? TrendingUp
    : data?.summary?.trend === 'down' ? TrendingDown : Minus;
  const TrendIcon = trendIcon;

  const trendColor = data?.summary?.trend === 'up' ? 'text-red-500'
    : data?.summary?.trend === 'down' ? 'text-green-500' : 'text-amber-500';

  const trendLabel = data?.summary?.trend === 'up' ? t('ai.trend_up', language)
    : data?.summary?.trend === 'down' ? t('ai.trend_down', language) : t('ai.trend_stable', language);

  const scoreColor = (score: number) => {
    if (score >= 75) return 'text-green-500';
    if (score >= 50) return 'text-amber-500';
    return 'text-red-500';
  };

  const scoreGradient = (score: number) => {
    if (score >= 75) return 'from-green-500 to-emerald-400';
    if (score >= 50) return 'from-amber-500 to-yellow-400';
    return 'from-red-500 to-orange-400';
  };

  const tipTypeStyles: Record<string, { bg: string; border: string }> = {
    saving: { bg: 'bg-green-50 dark:bg-green-950/30', border: 'border-green-200 dark:border-green-800' },
    warning: { bg: 'bg-red-50 dark:bg-red-950/30', border: 'border-red-200 dark:border-red-800' },
    insight: { bg: 'bg-blue-50 dark:bg-blue-950/30', border: 'border-blue-200 dark:border-blue-800' },
    tip: { bg: 'bg-amber-50 dark:bg-amber-950/30', border: 'border-amber-200 dark:border-amber-800' },
  };

  /* ──── Empty State ──── */
  if (!data && !loading && !error) {
    return (
      <div className="mt-4 flex flex-col items-center justify-center py-12 sm:py-16 text-center">
        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-violet-100 to-purple-100 dark:from-violet-900/30 dark:to-purple-900/30 flex items-center justify-center mb-4">
          <PiggyBank className="w-8 h-8 sm:w-10 sm:h-10 text-violet-500" />
        </div>
        <h3 className="font-semibold text-foreground mb-1 text-base sm:text-lg">{t('ai.budget_advisor', language)}</h3>
        <p className="text-sm text-muted-foreground mb-6 max-w-xs sm:max-w-sm">{t('ai.budget_advisor_desc', language)}</p>
        <button
          onClick={analyze}
          disabled={!familyGroupId}
          className="px-6 py-2.5 sm:px-8 sm:py-3 bg-gradient-to-r from-violet-500 to-purple-600 text-white rounded-xl font-medium text-sm shadow-lg shadow-violet-200 dark:shadow-violet-900/30 hover:opacity-90 transition-opacity disabled:opacity-50"
        >
          {t('ai.analyze', language)}
        </button>
      </div>
    );
  }

  /* ──── Loading State ──── */
  if (loading && !data) {
    return (
      <div className="mt-4 flex flex-col items-center justify-center py-16 sm:py-20">
        <div className="w-12 h-12 rounded-full border-3 border-violet-200 border-t-violet-500 animate-spin mb-4" />
        <p className="text-sm text-muted-foreground">{t('ai.analyzing', language)}</p>
      </div>
    );
  }

  /* ──── Error State ──── */
  if (error && !data) {
    return (
      <div className="mt-4 flex flex-col items-center justify-center py-12 text-center">
        <AlertTriangle className="w-10 h-10 text-red-400 mb-3" />
        <p className="text-sm text-red-500 mb-4 max-w-xs sm:max-w-sm break-words">{error}</p>
        <button onClick={analyze} className="text-sm text-violet-500 font-medium px-4 py-2.5 rounded-xl hover:bg-muted">{t('ai.refresh', language)}</button>
      </div>
    );
  }

  if (!data) return null;

  const cacheAge = getCacheAge('budget');

  // AI output can be incomplete — fall back to safe defaults for every field.
  const healthScore = Math.max(0, Math.min(100, Number(data?.summary?.health_score) || 0));
  const headline: string = typeof data?.summary?.headline === 'string' ? data.summary.headline : '';
  const currentMonth = Number(data?.spending?.currentMonth) || 0;
  const lastMonth = Number(data?.spending?.lastMonth) || 0;
  const budgetGoal = Number(data?.spending?.budget) || 0;
  const tips: any[] = Array.isArray(data?.tips) ? data.tips : [];

  return (
    <div className="mt-3 space-y-4">
      {/* Cache Status */}
      <div className="flex items-center justify-between px-1 flex-wrap gap-1">
        <p className="text-[10px] sm:text-[11px] text-muted-foreground flex items-center">
          {formatCacheAge(cacheAge, language)}
          {loading && <span className="ml-1.5 inline-flex items-center gap-1 text-violet-500"><RefreshCw className="w-2.5 h-2.5 animate-spin" /></span>}
        </p>
        <p className="text-[10px] sm:text-[11px] text-muted-foreground/60">{t('ai.auto_refresh', language)}</p>
      </div>

      {/* Summary Card */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-card rounded-2xl border border-border p-4 sm:p-5"
      >
        {/* Score Circle + Headline */}
        <div className="flex items-center gap-3 sm:gap-5 mb-4">
          <div className="relative w-14 h-14 sm:w-18 sm:h-18 md:w-20 md:h-20 flex-shrink-0">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
              <circle cx="18" cy="18" r="15.5" fill="none" stroke="currentColor" strokeWidth="3" className="text-muted/30" />
              <circle
                cx="18" cy="18" r="15.5" fill="none" strokeWidth="3"
                strokeDasharray={`${(healthScore / 100) * 97.4} 97.4`}
                strokeLinecap="round"
                style={{ stroke: healthScore >= 75 ? '#22c55e' : healthScore >= 50 ? '#f59e0b' : '#ef4444' }}
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <span className={`text-base sm:text-lg md:text-xl font-bold ${scoreColor(healthScore)}`}>{healthScore}</span>
            </div>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[11px] sm:text-xs text-muted-foreground mb-0.5">{t('ai.budget_score', language)}</p>
            <p className="text-sm sm:text-base font-medium text-foreground leading-snug">{headline}</p>
            <div className={`flex items-center gap-1 mt-1 ${trendColor}`}>
              <TrendIcon className="w-3.5 h-3.5" />
              <span className="text-xs font-medium">{trendLabel}</span>
            </div>
          </div>
        </div>

        {/* Spending Stats — 1-col stacked on very small, 3-col otherwise */}
        <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
          <div className="bg-muted/30 rounded-xl p-2 sm:p-2.5 text-center">
            <p className="text-[10px] sm:text-[11px] text-muted-foreground leading-tight break-words">{t('ai.this_month', language)}</p>
            <p className="text-xs sm:text-sm font-bold text-foreground mt-0.5">{formatCurrency(currentMonth, currency)}</p>
          </div>
          <div className="bg-muted/30 rounded-xl p-2 sm:p-2.5 text-center">
            <p className="text-[10px] sm:text-[11px] text-muted-foreground leading-tight break-words">{t('ai.last_month', language)}</p>
            <p className="text-xs sm:text-sm font-bold text-foreground mt-0.5">{formatCurrency(lastMonth, currency)}</p>
          </div>
          <div className="bg-muted/30 rounded-xl p-2 sm:p-2.5 text-center">
            <p className="text-[10px] sm:text-[11px] text-muted-foreground leading-tight break-words">{t('ai.budget_goal', language)}</p>
            <p className="text-xs sm:text-sm font-bold text-foreground mt-0.5">
              {budgetGoal ? formatCurrency(budgetGoal, currency) : '—'}
            </p>
          </div>
        </div>
      </motion.div>

      {/* Tips — 2 columns on tablet+ */}
      <div>
        <h3 className="text-sm sm:text-base font-semibold text-foreground mb-2 px-1">{t('ai.tips', language)}</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {tips.map((tip: any, idx: number) => {
            if (!tip || typeof tip !== 'object') return null;
            const style = tipTypeStyles[tip?.type] || tipTypeStyles.tip;
            return (
              <motion.div
                key={idx}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: idx * 0.08 }}
                className={`${style.bg} border ${style.border} rounded-xl p-3 sm:p-3.5 flex gap-3`}
              >
                <span className="text-xl flex-shrink-0 mt-0.5">{tip?.icon ?? '💡'}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                    <p className="text-sm font-semibold text-foreground">{tip?.title ?? ''}</p>
                    {tip?.priority === 'high' && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 font-medium">!</span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{tip?.description ?? ''}</p>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Refresh Button */}
      <div className="flex justify-center pt-2 pb-2">
        <button
          onClick={analyze}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 text-sm text-violet-500 hover:text-violet-600 font-medium transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          {t('ai.refresh', language)}
        </button>
      </div>
    </div>
  );
}