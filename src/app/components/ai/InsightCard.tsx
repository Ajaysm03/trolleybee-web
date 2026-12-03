import React from 'react';
import { AlertCircle, RefreshCw, Sparkles } from 'lucide-react';
import { t } from '../../lib/i18n';
import type { SupportedLanguage } from '../../lib/types';
import { GlassArt, ART_GLOW, artForItem, type GlassArtKey } from '../glass/GlassArt';

/**
 * Shared Orchard Glass building blocks for the three Assistant insight cards
 * (Budget, Nutrition, Expiry). They follow the GlassAssistant design page:
 * one big glass card with an art tile, a summary line, point rows with
 * illustrations and a dark "Refresh" pill with a lime circle.
 */

/** "Updated 5m ago" style label from the cache age. */
export function formatCacheAge(ageMs: number | null, language: SupportedLanguage): string {
  if (ageMs === null) return '';
  const mins = Math.floor(ageMs / 60000);
  if (mins < 1) return t('ai.cached_just_now', language);
  if (mins < 60) return t('ai.cached_ago', language).replace('{time}', t('ai.cached_min', language).replace('{min}', String(mins)));
  const hours = Math.floor(mins / 60);
  if (hours < 24) return t('ai.cached_ago', language).replace('{time}', t('ai.cached_hour', language).replace('{hour}', String(hours)));
  const days = Math.floor(hours / 24);
  return t('ai.cached_ago', language).replace('{time}', t('ai.cached_day', language).replace('{day}', String(days)));
}

/** Pick an illustration from free text (AI tips mention item names); fall back when nothing matches. */
export function artForText(text: unknown, fallback: GlassArtKey): GlassArtKey {
  const art = artForItem(typeof text === 'string' ? text : '');
  return art === 'box' ? fallback : art;
}

/** The big frosted card with its art tile and title row. */
export function InsightShell({
  art,
  title,
  meta,
  children,
}: {
  art: GlassArtKey;
  title: string;
  /** Small line under the title, e.g. "Updated 2d ago". */
  meta?: React.ReactNode;
  children: React.ReactNode;
}) {
  const glow = ART_GLOW[art] ?? '#F3E4D4';
  return (
    <section className="glass glass-rise rounded-[30px] p-[18px] flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="glass-tile shrink-0 w-14 h-14 rounded-[20px] flex items-center justify-center"
          style={{ background: `radial-gradient(circle at 50% 72%, ${glow}, transparent 72%), var(--glass-tile)` }}
        >
          <span className="w-[42px] h-[42px]" style={{ animation: 'os-bob 4s ease-in-out infinite' }}>
            <GlassArt art={art} size={42} />
          </span>
        </span>
        <span className="flex-1 min-w-0 flex flex-col gap-0.5">
          <h2 className="card-title text-foreground m-0">{title}</h2>
          {meta && <span className="text-xs text-muted-foreground flex items-center gap-1.5">{meta}</span>}
        </span>
      </div>
      {children}
    </section>
  );
}

/** One point row: 36px illustration + text, on a soft white strip. */
export function InsightPoint({
  art,
  children,
  className = '',
}: {
  art: GlassArtKey;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`min-h-12 py-1.5 pl-1.5 pr-3 rounded-2xl bg-[var(--glass-tile)] flex items-center gap-2.5 text-sm leading-[1.35] text-foreground ${className}`}>
      <span aria-hidden="true" className="shrink-0 w-9 h-9">
        <GlassArt art={art} size={36} />
      </span>
      <span className="flex-1 min-w-0">{children}</span>
    </div>
  );
}

/** Dark pill with a lime circle — "Refresh" / "Analyze". */
export function DarkPillButton({
  label,
  onClick,
  disabled,
  spinning,
  icon = 'refresh',
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  spinning?: boolean;
  icon?: 'refresh' | 'sparkle';
}) {
  const Icon = icon === 'sparkle' ? Sparkles : RefreshCw;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="h-12 pl-[18px] pr-1.5 rounded-full bg-[#1C1C1E] text-white text-[15px] font-medium flex items-center gap-2.5 shrink-0 transition-transform active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed dark:ring-1 dark:ring-white/10"
    >
      {label}
      <span className="w-9 h-9 rounded-full bg-[#DCF24A] text-[#1C1C1E] flex items-center justify-center">
        <Icon className={`w-4 h-4 ${spinning ? 'animate-spin' : ''}`} strokeWidth={2.2} aria-hidden="true" />
      </span>
    </button>
  );
}

/** Footer row: action pill on the left, a small note on the right. */
export function InsightFooter({ children, note }: { children: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2.5 flex-wrap">
      {children}
      {note && <span className="text-xs text-muted-foreground text-right">{note}</span>}
    </div>
  );
}

/** Amber status banner for errors / AI unavailable. */
export function StatusBanner({ children }: { children: React.ReactNode }) {
  return (
    <div
      role="status"
      className="py-3 px-3.5 rounded-[20px] border border-[var(--glass-border)] bg-[rgba(255,240,214,0.7)] text-[#5A3A0A] dark:bg-[rgba(244,176,94,0.14)] dark:text-[#F4CF9E] flex items-start gap-2.5 text-sm leading-[1.4] break-words"
    >
      <AlertCircle className="w-[18px] h-[18px] shrink-0 mt-px" strokeWidth={2} aria-hidden="true" />
      <span className="min-w-0">{children}</span>
    </div>
  );
}

/** Placeholder rows while the first analysis is running. */
export function InsightSkeleton({ label }: { label: string }) {
  return (
    <>
      <p className="m-0 text-base leading-[1.4] text-muted-foreground flex items-center gap-2" aria-live="polite">
        <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
        {label}
      </p>
      <div className="flex flex-col gap-1.5" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-12 rounded-2xl bg-[var(--glass-tile)] animate-pulse" />
        ))}
      </div>
    </>
  );
}

/** Small uppercase heading used for the secondary blocks inside a card. */
export function InsightSubhead({ children }: { children: React.ReactNode }) {
  return <h3 className="section-label m-0 mt-1 px-1">{children}</h3>;
}
