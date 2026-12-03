import React, { useEffect } from 'react';
import { RefreshCw, AlertTriangle, ArrowRight, Salad } from 'lucide-react';
import { t } from '../../lib/i18n';
import type { SupportedLanguage } from '../../lib/types';
import { motion } from 'motion/react';
import { useAiCache } from './AiCacheContext';
import { Button } from '../ui/button';
import { GlassTile, artForItem } from '../glass/GlassArt';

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

  const gradeColor: Record<string, string> = {
    A: 'from-[#DCF24A] to-[#DCF24A] text-[#1C1C1E]',
    B: 'from-[#DCF24A] to-[#EAF59A] text-[#1C1C1E]',
    C: 'from-[#F8D27A] to-[#F8D27A] text-[#1C1C1E]',
    D: 'from-[#F8C79A] to-[#F5B4AC] text-[#1C1C1E]',
    F: 'from-[#F5B4AC] to-[#F2A49A] text-[#1C1C1E]',
  };

  const statusColor = (status: string) => {
    if (status === 'good') return 'bg-[#DCF24A]';
    if (status === 'low') return 'bg-warning';
    return 'bg-destructive';
  };

  const statusBadgeStyle = (status: string) => {
    if (status === 'good') return 'bg-[#DCF24A] text-[#1C1C1E]';
    if (status === 'low') return 'bg-warning/15 text-warning';
    return 'bg-destructive/15 text-destructive';
  };

  const insightStyle = (type: string) => {
    if (type === 'positive') return 'glass bg-[#DCF24A]/25 dark:bg-[#DCF24A]/10';
    if (type === 'warning') return 'glass bg-warning/10';
    return 'glass';
  };

  /* ──── Empty State ──── */
  if (!data && !loading && !error) {
    return (
      <div className="mt-4 flex flex-col items-center justify-center py-12 sm:py-16 text-center">
        <div className="glass w-16 h-16 sm:w-20 sm:h-20 rounded-full flex items-center justify-center mb-4">
          <Salad className="w-8 h-8 sm:w-10 sm:h-10 text-foreground" />
        </div>
        <h3 className="font-display text-foreground mb-1 text-xl sm:text-2xl">{t('ai.nutrition', language)}</h3>
        <p className="text-sm text-muted-foreground mb-6 max-w-xs sm:max-w-sm">{t('ai.nutrition_desc', language)}</p>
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

  /* ──── Loading ──── */
  if (loading && !data) {
    return (
      <div className="mt-4 flex flex-col items-center justify-center py-16 sm:py-20">
        <div className="w-12 h-12 rounded-full border-3 border-foreground/15 border-t-foreground animate-spin mb-4" />
        <p className="text-sm text-muted-foreground">{t('ai.analyzing', language)}</p>
      </div>
    );
  }

  /* ──── Error ──── */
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
    <div className="mt-3 space-y-4">
      {/* Cache Status */}
      <div className="flex items-center justify-between px-1 flex-wrap gap-1">
        <p className="text-[10px] sm:text-[11px] text-muted-foreground flex items-center">
          {formatCacheAge(cacheAge, language)}
          {loading && <span className="ml-1.5 inline-flex items-center gap-1 text-foreground"><RefreshCw className="w-2.5 h-2.5 animate-spin" /></span>}
        </p>
        <p className="text-[10px] sm:text-[11px] text-muted-foreground/60">{t('ai.auto_refresh', language)}</p>
      </div>

      {/* Score + Grade Header */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass rounded-[28px] p-4 sm:p-5"
      >
        <div className="flex items-center gap-3 sm:gap-5 mb-4">
          {/* Grade Badge */}
          <div className={`w-14 h-14 sm:w-18 sm:h-18 md:w-20 md:h-20 rounded-full bg-gradient-to-br ${gradeColor[grade] || gradeColor.C} flex items-center justify-center flex-shrink-0`}>
            <span className="font-display text-2xl sm:text-3xl md:text-4xl">{grade}</span>
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <p className="text-[11px] sm:text-xs text-muted-foreground">{t('ai.nutrition_score', language)}</p>
              <span className="font-display text-lg sm:text-xl text-foreground">{score}/100</span>
            </div>
            {/* Score Bar */}
            <div className="w-full h-2 sm:h-2.5 bg-foreground/10 rounded-full overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${score}%` }}
                transition={{ duration: 0.8, ease: 'easeOut' }}
                className={`h-full rounded-full bg-gradient-to-r ${gradeColor[grade] || gradeColor.C}`}
              />
            </div>
            <p className="text-[11px] sm:text-xs text-muted-foreground mt-1">
              {totalItems} {t('lists.items', language)}
            </p>
          </div>
        </div>

        {/* Nutrition Balance Bars */}
        <h4 className="text-xs sm:text-sm font-semibold text-foreground mb-2">{t('ai.balance', language)}</h4>
        <div className="space-y-2 sm:space-y-2.5">
          {categories.map((cat: any, idx: number) => (
            <motion.div
              key={idx}
              initial={{ opacity: 0, x: -5 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: idx * 0.06 }}
              className="flex items-center gap-1.5 sm:gap-2"
            >
              <span className="text-sm w-5 text-center flex-shrink-0">{cat?.emoji ?? ''}</span>
              <span className="text-[11px] sm:text-xs text-foreground w-16 sm:w-24 md:w-28 truncate flex-shrink-0">{cat?.name ?? ''}</span>
              <div className="flex-1 h-2 sm:h-2.5 bg-foreground/10 rounded-full overflow-hidden min-w-0">
                <div
                  className={`h-full rounded-full transition-all ${statusColor(cat?.status)}`}
                  style={{ width: `${Math.max(0, Math.min(Number(cat?.percentage) || 0, 100))}%` }}
                />
              </div>
              <span className={`text-[10px] sm:text-[11px] font-medium px-1.5 py-0.5 rounded-full flex-shrink-0 ${statusBadgeStyle(cat?.status)}`}>
                {Number(cat?.percentage) || 0}%
              </span>
            </motion.div>
          ))}
        </div>
      </motion.div>

      {/* Insights — 2 columns on tablet+ */}
      {insights.length > 0 && (
        <div>
          <h3 className="font-display text-lg sm:text-xl text-foreground mb-2 px-1">{t('ai.insights', language)}</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {insights.map((insight: any, idx: number) => (
              <motion.div
                key={idx}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: idx * 0.06 }}
                className={`rounded-[22px] p-3 sm:p-3.5 flex gap-2.5 ${insightStyle(insight?.type)}`}
              >
                <span className="text-lg flex-shrink-0">{insight?.icon ?? ''}</span>
                <p className="text-xs sm:text-sm text-foreground leading-relaxed">{insight?.text ?? ''}</p>
              </motion.div>
            ))}
          </div>
        </div>
      )}

      {/* Missing Nutrients */}
      {missingNutrients.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass bg-warning/10 rounded-[28px] p-4"
        >
          <h4 className="font-display text-base text-foreground mb-2">{t('ai.missing_nutrients', language)}</h4>
          <div className="flex flex-wrap gap-1.5">
            {missingNutrients.map((nutrient: string, idx: number) => (
              <span key={idx} className="text-xs px-3 py-1 glass-tile bg-[var(--glass-tile)] text-foreground rounded-full font-medium">
                {nutrient}
              </span>
            ))}
          </div>
        </motion.div>
      )}

      {/* Healthier Swaps — responsive layout */}
      {swaps.length > 0 && (
        <div>
          <h3 className="font-display text-lg sm:text-xl text-foreground mb-2 px-1">{t('ai.healthier_swaps', language)}</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {swaps.map((swap: any, idx: number) => (
              <motion.div
                key={idx}
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.08 }}
                className="glass rounded-[22px] p-3 sm:p-3.5"
              >
                <div className="flex items-center gap-1.5 sm:gap-2 mb-1.5 flex-wrap">
                  <GlassTile art={artForItem(swap?.current)} size={32} />
                  <span className="text-[11px] sm:text-xs px-2 py-0.5 text-muted-foreground rounded-full line-through">
                    {swap?.current ?? ''}
                  </span>
                  <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-muted-foreground flex-shrink-0" />
                  <GlassTile art={artForItem(swap?.suggested)} size={32} />
                  <span className="text-[11px] sm:text-xs px-2.5 py-0.5 bg-[#DCF24A] text-[#1C1C1E] rounded-full font-medium">
                    {swap?.suggested ?? ''}
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-muted-foreground">{swap?.reason ?? ''}</p>
              </motion.div>
            ))}
          </div>
        </div>
      )}

      {/* Refresh */}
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