import React, { useEffect, useState, useCallback, useRef } from 'react';
import { RefreshCw } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';
import { useData } from '../../lib/DataContext';
import { useLanguage } from '../../lib/LanguageContext';
import { t } from '../../lib/i18n';
import { GlassArt, ART_GLOW, artForItem, type GlassArtKey } from '../glass/GlassArt';

// ── Types ──────────────────────────────────────────────────────────────────────

interface ActivityEvent {
  id: string;
  user_id: string;
  user_name: string;
  action: 'added' | 'purchased' | 'deleted' | 'created_list' | string;
  item_name?: string;
  list_name?: string;
  list_id?: string;
  quantity?: number;
  unit?: string;
  created_at: string;
}

// ── Helpers ────────────────────────────────────────────────────────────────────

/** Clock time ("10:24") — rows are already grouped by day. */
function clockTime(isoString: string): string {
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

function dateBucket(isoString: string): string {
  const now = new Date();
  const date = new Date(isoString);
  const todayStr = now.toDateString();
  const dateStr = date.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);

  if (dateStr === todayStr) return 'Today';
  if (dateStr === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}

function groupByDate(events: ActivityEvent[]): { bucket: string; events: ActivityEvent[] }[] {
  const map = new Map<string, ActivityEvent[]>();
  for (const ev of events) {
    const bucket = dateBucket(ev.created_at);
    if (!map.has(bucket)) map.set(bucket, []);
    map.get(bucket)!.push(ev);
  }
  return Array.from(map.entries()).map(([bucket, evs]) => ({ bucket, events: evs }));
}

// ── Kind tags (coloured pill with a dot) ───────────────────────────────────────

const KINDS: Record<string, { kind: string; verb: string; dot: string; tagBg: string }> = {
  purchased:    { kind: 'Bought',  verb: 'purchased',    dot: '#4F7A1C', tagBg: 'rgba(220,242,74,0.75)' },
  added:        { kind: 'Added',   verb: 'added',        dot: '#3D5FC4', tagBg: 'rgba(191,211,255,0.8)' },
  deleted:      { kind: 'Removed', verb: 'removed',      dot: '#B3261E', tagBg: 'rgba(247,180,203,0.8)' },
  created_list: { kind: 'List',    verb: 'created list', dot: '#9A5A0E', tagBg: 'rgba(247,190,138,0.8)' },
};

function getKind(action: string) {
  return KINDS[action] ?? { kind: action, verb: action, dot: '#5E5E66', tagBg: 'rgba(230,220,203,0.8)' };
}

// ── Member badge colour ──────────────────────────────────────────────────────

// Soft Orchard Glass pastels; initials sit on them in ink.
const AVATAR_COLORS = [
  '#F8D9C4', '#DCF24A', '#C9D9FB', '#F7B4CB',
  '#F8D27A', '#CFE2B0', '#E6DCF5', '#BFE0F7',
];

function avatarColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function artForEvent(event: ActivityEvent): GlassArtKey {
  if (event.item_name) return artForItem(event.item_name);
  if (event.action === 'created_list') return 'notepad';
  return 'trolley';
}

// ── Event row ─────────────────────────────────────────────────────────────────

function EventRow({ event, index }: { event: ActivityEvent; index: number }) {
  const { kind, verb, dot, tagBg } = getKind(event.action);
  const initial = (event.user_name || '?').charAt(0).toUpperCase();
  const art = artForEvent(event);
  const glow = ART_GLOW[art] ?? '#F3E4D4';

  // Build description text (after the member's name)
  let rest: React.ReactNode;
  if (event.action === 'created_list') {
    rest = <>created list <span className="font-medium text-foreground">{event.list_name || 'a list'}</span></>;
  } else if (event.item_name) {
    const qty = event.quantity && event.quantity > 1
      ? `${event.quantity}${event.unit ? ` ${event.unit}` : 'x'} `
      : '';
    rest = (
      <>
        {verb} {qty}
        <span className="font-medium text-foreground">{event.item_name}</span>
        {event.list_name && (
          <>
            {' '}{event.action === 'added' ? 'to' : 'from'}{' '}
            <span className="font-medium text-foreground">{event.list_name}</span>
          </>
        )}
      </>
    );
  } else {
    rest = verb;
  }

  return (
    <li
      className="glass glass-rise min-h-16 py-2.5 pl-2.5 pr-3.5 rounded-[22px] flex items-center gap-3"
      style={{ animationDelay: `${80 + Math.min(index, 10) * 70}ms`, boxShadow: 'none' }}
    >
      {/* 44px art tile with the member's initial badge */}
      <span
        className="glass-tile relative shrink-0 w-11 h-11 rounded-2xl flex items-center justify-center"
        style={{ background: `radial-gradient(circle at 50% 75%, ${glow}, transparent 72%), var(--glass-tile)` }}
      >
        <GlassArt art={art} size={34} />
        <span
          aria-hidden="true"
          className="absolute -right-[5px] -bottom-[5px] w-[22px] h-[22px] rounded-full border-2 border-white dark:border-[var(--glass-solid)] flex items-center justify-center text-[10px] font-semibold text-[#1C1C1E]"
          style={{ background: avatarColor(event.user_name || '') }}
        >
          {initial}
        </span>
      </span>

      {/* Text */}
      <span className="flex-1 min-w-0 text-[15px] leading-[1.35] text-foreground/80 break-words">
        <strong className="font-semibold text-foreground">{event.user_name}</strong> {rest}
      </span>

      {/* Time + kind tag */}
      <span className="shrink-0 flex flex-col items-end gap-1.5">
        <time dateTime={event.created_at} className="text-xs text-muted-foreground tabular-nums">
          {clockTime(event.created_at)}
        </time>
        <span
          className="h-[22px] px-2 rounded-full flex items-center gap-[5px] text-[11px] font-semibold text-[#1C1C1E]"
          style={{ background: tagBg }}
        >
          <span aria-hidden="true" className="w-1.5 h-1.5 rounded-full" style={{ background: dot }} />
          {kind}
        </span>
      </span>
    </li>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export function ActivityFeedPage() {
  const { user } = useAuth();
  const { family } = useData();
  const { language } = useLanguage();
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const familyGroupId = user?.family_group_id;

  // Each request gets an id; only the newest one may update the page, so a slow
  // answer for the previous family can never replace the current family's feed.
  const requestIdRef = useRef(0);

  const fetchActivity = useCallback(async (isRefresh = false) => {
    const requestId = ++requestIdRef.current;
    if (!familyGroupId) {
      // No family yet — nothing to load, so don't leave the spinner running
      setEvents([]);
      setError(null);
      setLoading(false);
      setRefreshing(false);
      return;
    }
    if (isRefresh) setRefreshing(true);
    else {
      setLoading(true);
      setEvents([]);
    }
    setError(null);
    try {
      const data = await apiFetch(`/activity/${familyGroupId}`);
      if (requestId !== requestIdRef.current) return;
      setEvents(Array.isArray(data) ? data : []);
    } catch (err: any) {
      if (requestId !== requestIdRef.current) return;
      setError(err?.message || 'Failed to load activity');
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [familyGroupId]);

  useEffect(() => {
    fetchActivity();
  }, [fetchActivity]);

  // Stop late responses from updating the page after it closes
  useEffect(() => () => { requestIdRef.current++; }, []);

  const pageTitle = t('activity.title', language);

  const familyName = family?.name;

  return (
    <div className="max-w-2xl mx-auto px-4 pt-2 pb-6 flex flex-col gap-2.5">
      {/* Title + subtitle */}
      <div className="px-1 pb-1 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="page-title m-0">{pageTitle}</h1>
          {familyName && <p className="page-sub mt-1.5 text-[15px] truncate">{familyName}</p>}
        </div>
        <button
          type="button"
          onClick={() => fetchActivity(true)}
          disabled={refreshing || loading}
          className="glass shrink-0 mt-1 w-11 h-11 rounded-full flex items-center justify-center text-foreground hover:bg-[var(--glass-strong)] transition-colors disabled:opacity-50"
          aria-label="Refresh activity"
          title="Refresh"
        >
          <RefreshCw size={18} className={refreshing ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* Loading state */}
      {loading && (
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 border-foreground border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {/* Error state */}
      {!loading && error && (
        <div className="glass rounded-[28px] p-8 text-center flex flex-col items-center gap-4">
          <p className="m-0 text-muted-foreground">{error}</p>
          <button
            type="button"
            onClick={() => fetchActivity()}
            className="h-12 px-6 rounded-full bg-primary text-primary-foreground text-[15px] font-medium hover:bg-primary-hover transition-colors"
          >
            Try Again
          </button>
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && events.length === 0 && (
        <div className="glass rounded-[28px] p-10 text-center">
          <div className="flex justify-center mb-4" aria-hidden="true">
            <GlassArt art="trolley" size={88} />
          </div>
          <p className="card-title text-foreground mb-1">No activity yet</p>
          <p className="text-sm text-muted-foreground m-0">
            Start shopping to see updates here!
          </p>
        </div>
      )}

      {/* Activity timeline, one section per day */}
      {!loading && !error && events.length > 0 && (() => {
        let index = 0;
        return groupByDate(events).map(({ bucket, events: bucketEvents }) => (
          <section key={bucket} aria-label={bucket} className="flex flex-col gap-2">
            <h2 className="mt-1.5 mx-1 mb-0 text-[13px] font-medium uppercase tracking-[0.04em] text-muted-foreground">
              {bucket}
            </h2>
            <ol className="m-0 p-0 list-none flex flex-col gap-1.5">
              {bucketEvents.map(ev => (
                <EventRow key={ev.id} event={ev} index={index++} />
              ))}
            </ol>
          </section>
        ));
      })()}
    </div>
  );
}
