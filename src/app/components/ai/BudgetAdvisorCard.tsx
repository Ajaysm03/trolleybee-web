import React, { useEffect } from 'react';
import { RefreshCw, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { t } from '../../lib/i18n';
import type { SupportedLanguage } from '../../lib/types';
import { useAiCache } from './AiCacheContext';
import { useCurrency } from '../../lib/currencyContext';
import { formatCurrency } from '../../lib/formatCurrency';
import type { GlassArtKey } from '../glass/GlassArt';
import {
  InsightShell,
  InsightPoint,
  InsightFooter,
  InsightSkeleton,
  DarkPillButton,
  StatusBanner,
  formatCacheAge,
  artForText,
} from './InsightCard';

interface Props {
  familyGroupId?: string;
  language: SupportedLanguage;
}

/** Fallback illustration per tip type when the tip names no item. */
const TIP_ART: Record<string, GlassArtKey> = {
  saving: 'rice',
  warning: 'notepad',
  insight: 'trolley',
  tip: 'box',
};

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

  const title = t('ai.budget_advisor', language);

  /* ──── Empty / loading / error-without-data ──── */
  if (!data) {
    return (
      <>
        {error && !loading && <StatusBanner>{error}</StatusBanner>}
        <InsightShell art="notepad" title={title}>
          {loading ? (
            <InsightSkeleton label={t('ai.analyzing', language)} />
          ) : (
            <>
              <p className="m-0 text-base leading-[1.4] text-foreground">{t('ai.budget_advisor_desc', language)}</p>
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

  const cacheAge = getCacheAge('budget');

  // AI output can be incomplete — fall back to safe defaults for every field.
  const healthScore = Math.max(0, Math.min(100, Number(data?.summary?.health_score) || 0));
  const headline: string = typeof data?.summary?.headline === 'string' ? data.summary.headline : '';
  const currentMonth = Number(data?.spending?.currentMonth) || 0;
  const lastMonth = Number(data?.spending?.lastMonth) || 0;
  const budgetGoal = Number(data?.spending?.budget) || 0;
  const tips: any[] = Array.isArray(data?.tips) ? data.tips.filter((tip: unknown) => tip && typeof tip === 'object') : [];

  const trend = data?.summary?.trend;
  const TrendIcon = trend === 'up' ? TrendingUp : trend === 'down' ? TrendingDown : Minus;
  const trendColor = trend === 'up' ? 'text-destructive' : trend === 'down' ? 'text-success' : 'text-warning';
  const trendLabel = trend === 'up' ? t('ai.trend_up', language)
    : trend === 'down' ? t('ai.trend_down', language) : t('ai.trend_stable', language);

  const scoreBg = healthScore >= 75 ? 'bg-[#DCF24A] text-[#1C1C1E]'
    : healthScore >= 50 ? 'bg-warning/15 text-warning'
    : 'bg-destructive/15 text-destructive';

  return (
    <>
      {/* Last refresh failed — we keep showing the saved insight */}
      {error && <StatusBanner>{error}</StatusBanner>}

      <InsightShell
        art="notepad"
        title={title}
        meta={
          <>
            {formatCacheAge(cacheAge, language)}
            {loading && <RefreshCw className="w-3 h-3 animate-spin" aria-hidden="true" />}
          </>
        }
      >
        {headline && <p className="m-0 text-base leading-[1.4] text-foreground">{headline}</p>}

        {/* Score + trend chips */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className={`h-7 px-3 rounded-full text-xs font-semibold flex items-center gap-1.5 ${scoreBg}`}>
            {t('ai.budget_score', language)}
            <span className="tabular-nums">{healthScore}</span>
          </span>
          <span className={`h-7 px-3 rounded-full text-xs font-medium flex items-center gap-1 bg-[var(--glass-tile)] ${trendColor}`}>
            <TrendIcon className="w-3.5 h-3.5" aria-hidden="true" />
            {trendLabel}
          </span>
        </div>

        {/* Spending figures */}
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { label: t('ai.this_month', language), value: formatCurrency(currentMonth, currency) },
            { label: t('ai.last_month', language), value: formatCurrency(lastMonth, currency) },
            { label: t('ai.budget_goal', language), value: budgetGoal ? formatCurrency(budgetGoal, currency) : '—' },
          ].map((stat) => (
            <div key={stat.label} className="rounded-2xl bg-[var(--glass-tile)] px-2 py-2.5 text-center min-w-0">
              <p className="text-[11px] text-muted-foreground leading-tight break-words">{stat.label}</p>
              <p className="text-[15px] font-semibold text-foreground mt-0.5 tabular-nums truncate">{stat.value}</p>
            </div>
          ))}
        </div>

        {/* Tips as point rows */}
        {tips.length > 0 && (
          <div className="flex flex-col gap-1.5" aria-label={t('ai.tips', language)} role="list">
            {tips.map((tip: any, idx: number) => (
              <div role="listitem" key={idx}>
                <InsightPoint
                  art={artForText(`${tip?.title ?? ''} ${tip?.description ?? ''}`, TIP_ART[tip?.type] ?? 'box')}
                  className={tip?.type === 'warning' ? 'bg-destructive/10' : tip?.type === 'saving' ? 'bg-[#DCF24A]/25 dark:bg-[#DCF24A]/10' : ''}
                >
                  <span className="font-semibold">{tip?.title ?? ''}</span>
                  {tip?.priority === 'high' && (
                    <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded-full bg-destructive/15 text-destructive font-semibold align-middle">!</span>
                  )}
                  {tip?.description && (
                    <span className="block text-muted-foreground text-[13px] mt-0.5">{tip.description}</span>
                  )}
                </InsightPoint>
              </div>
            ))}
          </div>
        )}

        <InsightFooter note={t('ai.auto_refresh', language)}>
          <DarkPillButton label={t('ai.refresh', language)} onClick={analyze} disabled={loading} spinning={loading} />
        </InsightFooter>
      </InsightShell>
    </>
  );
}
