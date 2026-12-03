import type { LucideIcon } from 'lucide-react';
import React from 'react';
import { List, ChartLine, ScanLine, Sparkles, Settings, Activity } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';
import { GlassArt } from '../glass/GlassArt';
import { useLanguage } from '../../lib/LanguageContext';
import { t } from '../../lib/i18n';

type Tab = 'lists' | 'analytics' | 'receipt' | 'ai' | 'activity' | 'settings';

type TabConfig = {
  id: Tab;
  path: string;
  Icon: LucideIcon;
  shortcut?: string;
};

const TAB_CONFIG: TabConfig[] = [
  { id: 'lists',     path: '/lists',     Icon: List,     shortcut: 'g+l' },
  { id: 'analytics', path: '/analytics', Icon: ChartLine, shortcut: 'g+a' },
  { id: 'receipt',   path: '/receipt',   Icon: ScanLine,  shortcut: 'g+s' },
  { id: 'ai',        path: '/ai',        Icon: Sparkles  },
  { id: 'activity',  path: '/activity',  Icon: Activity  },
  { id: 'settings',  path: '/settings',  Icon: Settings  },
];

const KEYBOARD_HINTS = [
  { key: '/',   desc: 'Quick add' },
  { key: 'g+l', desc: 'Lists' },
  { key: 'g+s', desc: 'Scanner' },
  { key: 'g+a', desc: 'Analytics' },
  { key: 'Esc', desc: 'Dismiss' },
];

export function DesktopSideNav() {
  const { language } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();

  const activeTab: Tab = (() => {
    const path = location.pathname;
    if (path.startsWith('/analytics')) return 'analytics';
    if (path.startsWith('/receipt'))   return 'receipt';
    if (path.startsWith('/ai'))        return 'ai';
    if (path.startsWith('/activity'))  return 'activity';
    if (path.startsWith('/settings'))  return 'settings';
    return 'lists';
  })();

  const tabLabels: Record<Tab, string> = {
    lists:     t('lists.title', language),
    analytics: t('analytics.title', language),
    receipt:   t('receipt.title', language),
    ai:        t('ai.title', language),
    activity:  t('activity.title', language),
    settings:  t('settings.title', language),
  };

  return (
    <aside
      className="hidden xl:flex flex-col fixed left-5 top-5 bottom-5 w-[260px] z-40 rounded-[34px] px-4 pt-6 pb-4 gap-6"
      style={{
        background: 'var(--nav-glass-bg)',
        backdropFilter: 'blur(24px) saturate(1.4)',
        WebkitBackdropFilter: 'blur(24px) saturate(1.4)',
        border: '1px solid var(--nav-glass-border)',
        boxShadow: 'var(--nav-glass-shadow)',
      }}
    >
      {/* Logo / App name */}
      <div className="flex items-center gap-2 px-2">
        <GlassArt art="trolley" size={34} />
        <span className="wordmark text-[26px] leading-none text-foreground select-none">trolleybee</span>
      </div>

      {/* Nav items */}
      <nav aria-label="Main" className="flex-1 space-y-1 overflow-y-auto">
        {TAB_CONFIG.map(({ id, path, Icon, shortcut }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => navigate(path)}
              className="w-full h-12 flex items-center gap-3 pl-2 pr-3 rounded-full transition-all duration-200 group hover:bg-[var(--glass)]"
              style={{
                background: isActive ? 'var(--glass-strong)' : undefined,
              }}
              aria-current={isActive ? 'page' : undefined}
            >
              <div
                className="flex items-center justify-center w-[34px] h-[34px] rounded-full transition-all duration-200"
                style={{
                  background: isActive ? '#DCF24A' : 'var(--glass-tile)',
                }}
              >
                <Icon
                  size={18}
                  strokeWidth={isActive ? 2.5 : 2}
                  style={{ color: isActive ? '#1C1C1E' : 'var(--foreground)' }}
                />
              </div>
              <span
                className="text-sm flex-1 text-left transition-all duration-200"
                style={{
                  fontWeight: isActive ? 600 : 500,
                  color: 'var(--foreground)',
                }}
              >
                {tabLabels[id]}
              </span>
              {shortcut && (
                <span
                  className="text-[10px] font-mono opacity-0 group-hover:opacity-60 transition-opacity"
                  style={{ color: 'var(--muted-foreground)' }}
                >
                  {shortcut}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Keyboard shortcuts hint */}
      <div className="glass-strong rounded-3xl px-4 py-3.5">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/60 mb-2">
          Keyboard shortcuts
        </p>
        <div className="space-y-1">
          {KEYBOARD_HINTS.map(({ key, desc }) => (
            <div key={key} className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-muted-foreground/70">{desc}</span>
              <kbd
                className="text-[10px] font-mono px-1.5 py-0.5 rounded border font-medium"
                style={{
                  background: 'color-mix(in srgb, var(--muted) 60%, transparent)',
                  borderColor: 'var(--border)',
                  color: 'var(--muted-foreground)',
                }}
              >
                {key}
              </kbd>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
