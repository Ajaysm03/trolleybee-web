import React, { useEffect, useState, useCallback, useRef } from 'react';
import { RefreshCw } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/AuthContext';
import { useLanguage } from '../../lib/LanguageContext';
import { t } from '../../lib/i18n';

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

function relativeTime(isoString: string): string {
  const now = Date.now();
  const then = new Date(isoString).getTime();
  const diffMs = now - then;
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);

  if (diffSec < 60) return 'just now';
  if (diffMin < 60) return `${diffMin} minute${diffMin !== 1 ? 's' : ''} ago`;
  if (diffHour < 24) return `${diffHour} hour${diffHour !== 1 ? 's' : ''} ago`;
  if (diffDay === 1) return 'yesterday';
  if (diffDay < 7) return `${diffDay} days ago`;
  return new Date(isoString).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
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

// ── Action styles ──────────────────────────────────────────────────────────────

const ACTION_STYLES: Record<string, { dot: string; verb: string }> = {
  added:        { dot: '#22c55e', verb: 'added' },
  purchased:    { dot: '#3b82f6', verb: 'purchased' },
  deleted:      { dot: '#ef4444', verb: 'removed' },
  created_list: { dot: '#a855f7', verb: 'created list' },
};

function getActionStyle(action: string) {
  return ACTION_STYLES[action] ?? { dot: 'var(--muted-foreground)', verb: action };
}

// ── Avatar ────────────────────────────────────────────────────────────────────

const AVATAR_COLORS = [
  '#16a34a', '#2563eb', '#9333ea', '#dc2626',
  '#d97706', '#0891b2', '#be185d', '#059669',
];

function avatarColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

// ── Event row ─────────────────────────────────────────────────────────────────

function EventRow({ event }: { event: ActivityEvent }) {
  const { dot, verb } = getActionStyle(event.action);
  const initial = (event.user_name || '?').charAt(0).toUpperCase();
  const bg = avatarColor(event.user_name || '');

  // Build description text
  let description: React.ReactNode;
  if (event.action === 'created_list') {
    description = (
      <>
        <span className="font-semibold text-foreground">{event.user_name}</span>{' '}
        <span className="text-muted-foreground">created list </span>
        <span className="font-medium text-foreground">{event.list_name || 'a list'}</span>
      </>
    );
  } else if (event.item_name) {
    const qty = event.quantity && event.quantity > 1
      ? `${event.quantity}${event.unit ? ` ${event.unit}` : 'x'} `
      : '';
    description = (
      <>
        <span className="font-semibold text-foreground">{event.user_name}</span>{' '}
        <span className="text-muted-foreground">{verb} </span>
        {qty && <span className="text-muted-foreground">{qty}</span>}
        <span className="font-medium text-foreground">{event.item_name}</span>
        {event.list_name && (
          <>
            <span className="text-muted-foreground"> {event.action === 'added' ? 'to' : 'from'} </span>
            <span className="font-medium text-foreground">{event.list_name}</span>
          </>
        )}
      </>
    );
  } else {
    description = (
      <>
        <span className="font-semibold text-foreground">{event.user_name}</span>{' '}
        <span className="text-muted-foreground">{verb}</span>
      </>
    );
  }

  return (
    <div className="flex items-start gap-3 py-3">
      {/* Avatar with action-coloured dot */}
      <div className="relative flex-shrink-0">
        <div
          className="w-9 h-9 rounded-full flex items-center justify-center text-white text-sm font-bold"
          style={{ background: bg }}
        >
          {initial}
        </div>
        <span
          className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-card"
          style={{ background: dot }}
        />
      </div>

      {/* Text */}
      <div className="flex-1 min-w-0">
        <p className="text-sm leading-snug">{description}</p>
        <p className="text-xs text-muted-foreground mt-0.5">{relativeTime(event.created_at)}</p>
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export function ActivityFeedPage() {
  const { user } = useAuth();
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

  return (
    <div className="max-w-2xl mx-auto px-4 py-6">
      {/* Page header */}
      <div className="flex items-center justify-between mb-5">
        <h1 className="text-xl font-bold text-foreground">{pageTitle}</h1>
        <button
          onClick={() => fetchActivity(true)}
          disabled={refreshing || loading}
          className="flex items-center gap-1.5 p-2.5 -m-2 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors disabled:opacity-50"
          aria-label="Refresh activity"
        >
          <RefreshCw
            size={16}
            className={refreshing ? 'animate-spin' : ''}
          />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      {/* Loading state */}
      {loading && (
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {/* Error state */}
      {!loading && error && (
        <div className="bg-card rounded-2xl shadow-sm border border-border p-8 text-center">
          <p className="text-muted-foreground mb-4">{error}</p>
          <button
            onClick={() => fetchActivity()}
            className="px-4 py-2 rounded-lg text-sm font-medium text-primary-foreground"
            style={{ background: 'var(--primary)' }}
          >
            Try Again
          </button>
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && events.length === 0 && (
        <div className="bg-card rounded-2xl shadow-sm border border-border p-10 text-center">
          <div className="text-5xl mb-4">🛒</div>
          <p className="font-semibold text-foreground mb-1">No activity yet</p>
          <p className="text-sm text-muted-foreground">
            Start shopping to see updates here!
          </p>
        </div>
      )}

      {/* Activity timeline */}
      {!loading && !error && events.length > 0 && (
        <div className="space-y-4">
          {groupByDate(events).map(({ bucket, events: bucketEvents }) => (
            <div key={bucket} className="bg-card rounded-2xl shadow-sm border border-border overflow-hidden">
              {/* Date header */}
              <div className="px-4 py-2.5 border-b border-border/60">
                <span className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                  {bucket}
                </span>
              </div>

              {/* Events */}
              <div className="px-4 divide-y divide-border/40">
                {bucketEvents.map(ev => (
                  <EventRow key={ev.id} event={ev} />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
