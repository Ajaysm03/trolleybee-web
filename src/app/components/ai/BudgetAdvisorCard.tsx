import React, { useEffect } from 'react';
import { RefreshCw, TrendingUp, TrendingDown, Minus, AlertTriangle, PiggyBank } from 'lucide-react';
import { t } from '../../lib/i18n';
import type { SupportedLanguage } from '../../lib/types';
import { motion } from 'motion/react';
import { useAiCache } from './AiCacheContext';
import { useCurrency } from '../../lib/currencyContext';
import { formatCurrency } from '../../lib/formatCurrency';
import { Button } from '../ui/button';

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

  const trendColor = data?.summary?.trend === 'up' ? 'text-destructive'
    : data?.summary?.trend === 'down' ? 'text-success' : 'text-warning';

  const trendLabel = data?.summary?.trend === 'up' ? t('ai.trend_up', language)
    : data?.summary?.trend === 'down' ? t('ai.trend_down', language) : t('ai.trend_stable', language);

  const scoreColor = (score: number) => {
    if (score >= 75) return 'text-foreground';
    if (score >= 50) return 'text-warning';
    return 'text-destructive';
  };

  const scoreGradient = (score: number) => {
    if (score >= 75) return 'from-[#DCF24A] to-[#DCF24A]';
    if (score >= 50) return 'from-warning to-warning';
    return 'from-destructive to-destructive';
  };

  const tipTypeStyles: Record<string, { bg: string; border: string }> = {
    saving: { bg: 'glass bg-[#DCF24A]/25 dark:bg-[#DCF24A]/10', border: 'border-[var(--glass-border)]' },
    warning: { bg: 'glass bg-destructive/10', border: 'border-[var(--glass-border)]' },
    insight: { bg: 'glass', border: 'border-[var(--glass-border)]' },
    tip: { bg: 'glass bg-warning/10', border: 'border-[var(--glass-border)]' },
  };

  /* ──── Empty State ──── */
  if (!data && !loading && !error) {
    return (
      <div className="mt-4 flex flex-col items-center justify-center py-12 sm:py-16 text-center">
        <div className="glass w-16 h-16 sm:w-20 sm:h-20 rounded-full flex items-center justify-center mb-4">
          <PiggyBank className="w-8 h-8 sm:w-10 sm:h-10 text-foreground" />
        </div>
        <h3 className="font-display text-foreground mb-1 text-xl sm:text-2xl">{t('ai.budget_advisor', language)}</h3>
        <p className="text-sm text-muted-foreground mb-6 max-w-xs sm:max-w-sm">{t('ai.budget_advisor_desc', language)}</p>
        <Button
          onClick={analyze}
          disabled={!familyGroupId}
          size="lg"
          className="px-8"
        >
          {t('ai.analyze', language)}
        </Button>
      </div>
    );
  }

  /* ──── Loading State ──── */
  if (loading && !data) {
    return (
      <div className="mt-4 flex flex-col items-center justify-center py-16 sm:py-20">
        <div className="w-12 h-12 rounded-full border-3 border-foreground/15 border-t-foreground animate-spin mb-4" />
        <p className="text-sm text-muted-foreground">{t('ai.analyzing', language)}</p>
      </div>
    );
  }

  /* ──── Error State ──── */
  if (error && !data) {
    return (
      <div className="mt-4 flex flex-col items-center justify-center py-12 text-center">
        <AlertTriangle className="w-10 h-10 text-destructive mb-3" />
        <p className="text-sm text-destructive mb-4 max-w-xs sm:max-w-sm break-words">{error}</p>
        <Button variant="outline" onClick={analyze}>{t('ai.refresh', language)}</Button>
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
          {loading && <span className="ml-1.5 inline-flex items-center gap-1 text-foreground"><RefreshCw className="w-2.5 h-2.5 animate-spin" /></span>}
        </p>
        <p className="text-[10px] sm:text-[11px] text-muted-foreground/60">{t('ai.auto_refresh', language)}</p>
      </div>

      {/* Summary Card */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass rounded-[28px] p-4 sm:p-5"
      >
        {/* Score Circle + Headline */}
        <div className="flex items-center gap-3 sm:gap-5 mb-4">
          <div className="relative w-14 h-14 sm:w-18 sm:h-18 md:w-20 md:h-20 flex-shrink-0">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
              <circle cx="18" cy="18" r="15.5" fill="none" stroke="currentColor" strokeWidth="3" className="text-foreground/10" />
              <circle
                cx="18" cy="18" r="15.5" fill="none" strokeWidth="3"
                strokeDasharray={`${(healthScore / 100) * 97.4} 97.4`}
                strokeLinecap="round"
                style={{ stroke: healthScore >= 75 ? '#DCF24A' : healthScore >= 50 ? 'var(--warning)' : 'var(--destructive)' }}
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <span className={`font-display text-lg sm:text-xl md:text-2xl ${scoreColor(healthScore)}`}>{healthScore}</span>
            </div>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[11px] sm:text-xs text-muted-foreground mb-0.5">{t('ai.budget_score', language)}</p>
            <p className="font-display text-base sm:text-lg text-foreground leading-snug">{headline}</p>
            <div className={`flex items-center gap-1 mt-1 ${trendColor}`}>
              <TrendIcon className="w-3.5 h-3.5" />
              <span className="text-xs font-medium">{trendLabel}</span>
            </div>
          </div>
        </div>

        {/* Spending Stats — 1-col stacked on very small, 3-col otherwise */}
        <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
          <div className="glass-tile bg-[var(--glass-tile)] rounded-[18px] p-2 sm:p-2.5 text-center">
            <p className="text-[10px] sm:text-[11px] text-muted-foreground leading-tight break-words">{t('ai.this_month', language)}</p>
            <p className="font-display text-sm sm:text-base text-foreground mt-0.5">{formatCurrency(currentMonth, currency)}</p>
          </div>
          <div className="glass-tile bg-[var(--glass-tile)] rounded-[18px] p-2 sm:p-2.5 text-center">
            <p className="text-[10px] sm:text-[11px] text-muted-foreground leading-tight break-words">{t('ai.last_month', language)}</p>
            <p className="font-display text-sm sm:text-base text-foreground mt-0.5">{formatCurrency(lastMonth, currency)}</p>
          </div>
          <div className="glass-tile bg-[var(--glass-tile)] rounded-[18px] p-2 sm:p-2.5 text-center">
            <p className="text-[10px] sm:text-[11px] text-muted-foreground leading-tight break-words">{t('ai.budget_goal', language)}</p>
            <p className="font-display text-sm sm:text-base text-foreground mt-0.5">
              {budgetGoal ? formatCurrency(budgetGoal, currency) : '—'}
            </p>
          </div>
        </div>
      </motion.div>

      {/* Tips — 2 columns on tablet+ */}
      <div>
        <h3 className="font-display text-lg sm:text-xl text-foreground mb-2 px-1">{t('ai.tips', language)}</h3>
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
                className={`${style.bg} border ${style.border} rounded-[22px] p-3 sm:p-3.5 flex gap-3`}
              >
                <span className="glass-tile bg-[var(--glass-tile)] w-10 h-10 rounded-full flex items-center justify-center text-lg flex-shrink-0">{tip?.icon ?? '💡'}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                    <p className="text-sm font-semibold text-foreground">{tip?.title ?? ''}</p>
                    {tip?.priority === 'high' && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-destructive/15 text-destructive font-medium">!</span>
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
        <Button
          variant="outline"
          onClick={analyze}
          disabled={loading}
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          {t('ai.refresh', language)}
        </Button>
      </div>
    </div>
  );
}