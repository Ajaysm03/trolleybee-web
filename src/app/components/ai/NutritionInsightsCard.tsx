import React, { useEffect } from 'react';
import { RefreshCw, ArrowRight } from 'lucide-react';
import { t } from '../../lib/i18n';
import type { SupportedLanguage } from '../../lib/types';
import { motion } from 'motion/react';
import { useAiCache } from './AiCacheContext';
import { GlassTile, artForItem } from '../glass/GlassArt';
import {
  InsightShell,
  InsightPoint,
  InsightFooter,
  InsightSkeleton,
  InsightSubhead,
  DarkPillButton,
  StatusBanner,
  formatCacheAge,
  artForText,
} from './InsightCard';

interface Props {
  familyGroupId?: string;
  language: SupportedLanguage;
}

const GRADE_BG: Record<string, string> = {
  A: '#DCF24A',
  B: '#E6F48A',
  C: '#F8D27A',
  D: '#F8C79A',
  F: '#F5B4AC',
};

export function NutritionInsightsCard({ familyGroupId, language }: Props) {
  const {
    nutritionData: data,
    nutritionLoading: loading,
    nutritionError: error,
    fetchNutrition,
    getCacheAge,
  } = useAiCache();

  // Load (from cache when possible) whenever the family or language changes.
  useEffect(() => {
    if (familyGroupId) {
      fetchNutrition(familyGroupId, language).catch(() => {});
    }
  }, [familyGroupId, language, fetchNutrition]);

  const analyze = () => familyGroupId && fetchNutrition(familyGroupId, language, true).catch(() => {});

  const statusColor = (status: string) => {
    if (status === 'good') return 'bg-[#DCF24A]';
    if (status === 'low') return 'bg-warning';
    return 'bg-destructive';
  };

  const title = t('ai.nutrition', language);

  /* ──── Empty / loading / error-without-data ──── */
  if (!data) {
    return (
      <>
        {error && !loading && <StatusBanner>{error}</StatusBanner>}
        <InsightShell art="carrot" title={title}>
          {loading ? (
            <InsightSkeleton label={t('ai.analyzing', language)} />
          ) : (
            <>
              <p className="m-0 text-base leading-[1.4] text-foreground">{t('ai.nutrition_desc', language)}</p>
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

  const cacheAge = getCacheAge('nutrition');

  // AI output can be incomplete — fall back to safe defaults for every field.
  const grade: string = typeof data?.grade === 'string' ? data.grade : '—';
  const score = Math.max(0, Math.min(100, Number(data?.score) || 0));
  const totalItems = Number(data?.total_items) || 0;
  const categories: any[] = Array.isArray(data?.categories) ? data.categories.filter(Boolean) : [];
  const insights: any[] = Array.isArray(data?.insights) ? data.insights.filter(Boolean) : [];
  const missingNutrients: string[] = Array.isArray(data?.missing_nutrients) ? data.missing_nutrients.filter((n: unknown) => typeof n === 'string') : [];
  const swaps: any[] = Array.isArray(data?.healthier_swaps) ? data.healthier_swaps.filter(Boolean) : [];

  return (
    <>
      {error && <StatusBanner>{error}</StatusBanner>}

      <InsightShell
        art="carrot"
        title={title}
        meta={
          <>
            {formatCacheAge(cacheAge, language)}
            {loading && <RefreshCw className="w-3 h-3 animate-spin" aria-hidden="true" />}
          </>
        }
      >
        {/* Summary: grade badge + score bar */}
        <div className="flex items-center gap-3">
          <span
            className="shrink-0 w-12 h-12 rounded-2xl flex items-center justify-center font-display text-2xl text-[#1C1C1E]"
            style={{ background: GRADE_BG[grade] ?? GRADE_BG.C }}
            aria-label={`${t('ai.nutrition_grade', language)} ${grade}`}
          >
            {grade}
          </span>
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline justify-between gap-2">
              <p className="m-0 text-base text-foreground">{t('ai.nutrition_score', language)}</p>
              <span className="text-base font-semibold text-foreground tabular-nums">{score}/100</span>
            </div>
            <div className="w-full h-2 bg-foreground/10 rounded-full overflow-hidden mt-1.5">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${score}%` }}
                transition={{ duration: 0.8, ease: 'easeOut' }}
                className="h-full rounded-full"
                style={{ background: GRADE_BG[grade] ?? GRADE_BG.C }}
              />
            </div>
            <p className="m-0 text-xs text-muted-foreground mt-1">
              {totalItems} {t('lists.items', language)}
            </p>
          </div>
        </div>

        {/* Insights as point rows */}
        {insights.length > 0 && (
          <div className="flex flex-col gap-1.5" role="list" aria-label={t('ai.insights', language)}>
            {insights.map((insight: any, idx: number) => (
              <div role="listitem" key={idx}>
                <InsightPoint
                  art={artForText(insight?.text, insight?.type === 'warning' ? 'chips' : 'apple')}
                  className={insight?.type === 'positive' ? 'bg-[#DCF24A]/25 dark:bg-[#DCF24A]/10' : insight?.type === 'warning' ? 'bg-warning/10' : ''}
                >
                  {insight?.text ?? ''}
                </InsightPoint>
              </div>
            ))}
          </div>
        )}

        {/* Nutrition balance */}
        {categories.length > 0 && (
          <>
            <InsightSubhead>{t('ai.balance', language)}</InsightSubhead>
            <div className="flex flex-col gap-2 px-1">
              {categories.map((cat: any, idx: number) => {
                const pct = Math.max(0, Math.min(Number(cat?.percentage) || 0, 100));
                return (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="text-sm w-5 text-center shrink-0" aria-hidden="true">{cat?.emoji ?? ''}</span>
                    <span className="text-[13px] text-foreground w-24 truncate shrink-0">{cat?.name ?? ''}</span>
                    <div className="flex-1 h-2 bg-foreground/10 rounded-full overflow-hidden min-w-0">
                      <div className={`h-full rounded-full ${statusColor(cat?.status)}`} style={{ width: `${pct}%` }} />
                    </div>
                    <span className="text-xs font-medium text-muted-foreground w-9 text-right tabular-nums shrink-0">
                      {Number(cat?.percentage) || 0}%
                    </span>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* Missing nutrients */}
        {missingNutrients.length > 0 && (
          <>
            <InsightSubhead>{t('ai.missing_nutrients', language)}</InsightSubhead>
            <div className="flex flex-wrap gap-1.5">
              {missingNutrients.map((nutrient: string, idx: number) => (
                <span key={idx} className="h-8 px-3 rounded-full bg-warning/10 text-foreground text-[13px] font-medium flex items-center">
                  {nutrient}
                </span>
              ))}
            </div>
          </>
        )}

        {/* Healthier swaps */}
        {swaps.length > 0 && (
          <>
            <InsightSubhead>{t('ai.healthier_swaps', language)}</InsightSubhead>
            <div className="flex flex-col gap-1.5">
              {swaps.map((swap: any, idx: number) => (
                <div key={idx} className="rounded-2xl bg-[var(--glass-tile)] p-2 pr-3 flex flex-col gap-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <GlassTile art={artForItem(swap?.current)} size={36} />
                    <span className="text-[13px] text-muted-foreground line-through">{swap?.current ?? ''}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-label={t('ai.swap_arrow', language)} />
                    <GlassTile art={artForItem(swap?.suggested)} size={36} />
                    <span className="h-7 px-2.5 rounded-full bg-[#DCF24A] text-[#1C1C1E] text-[13px] font-semibold flex items-center">
                      {swap?.suggested ?? ''}
                    </span>
                  </div>
                  {swap?.reason && <p className="m-0 text-[13px] text-muted-foreground px-1">{swap.reason}</p>}
                </div>
              ))}
            </div>
          </>
        )}

        <InsightFooter note={t('ai.auto_refresh', language)}>
          <DarkPillButton label={t('ai.refresh', language)} onClick={analyze} disabled={loading} spinning={loading} />
        </InsightFooter>
      </InsightShell>
    </>
  );
}
