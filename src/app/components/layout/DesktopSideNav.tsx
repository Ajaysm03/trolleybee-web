import React from 'react';
import { Home, BarChart2, ScanLine, Sparkles, Settings, Bell } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';
import trolleyBeeLogo from 'figma:asset/b6430b3fab5e6241c0b16cd1d758c1cb8ef14200.png';
import { useLanguage } from '../../lib/LanguageContext';
import { t } from '../../lib/i18n';

type Tab = 'lists' | 'analytics' | 'receipt' | 'ai' | 'activity' | 'settings';

type TabConfig = {
  id: Tab;
  path: string;
  Icon: React.FC<React.SVGProps<SVGSVGElement> & { size?: number }>;
  shortcut?: string;
};

const TAB_CONFIG: TabConfig[] = [
  { id: 'lists',     path: '/lists',     Icon: Home,     shortcut: 'g+l' },
  { id: 'analytics', path: '/analytics', Icon: BarChart2, shortcut: 'g+a' },
  { id: 'receipt',   path: '/receipt',   Icon: ScanLine,  shortcut: 'g+s' },
  { id: 'ai',        path: '/ai',        Icon: Sparkles  },
  { id: 'activity',  path: '/activity',  Icon: Bell      },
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
      className="hidden xl:flex flex-col fixed left-0 top-0 h-full w-60 z-40"
      style={{
        background: 'var(--nav-glass-bg)',
        backdropFilter: 'blur(22px) saturate(170%)',
        WebkitBackdropFilter: 'blur(22px) saturate(170%)',
        borderRight: '1px solid var(--nav-glass-border)',
        boxShadow: 'var(--nav-glass-shadow)',
      }}
    >
      {/* Logo / App name */}
      <div className="flex items-center gap-2.5 px-5 py-5 border-b border-border/50">
        <img src={trolleyBeeLogo} alt="TrolleyBee" className="w-8 h-8 object-contain" />
        <span className="text-lg font-bold bg-gradient-to-r from-primary/80 to-primary bg-clip-text text-transparent select-none">
          TrolleyBee
        </span>
      </div>

      {/* Nav items */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {TAB_CONFIG.map(({ id, path, Icon, shortcut }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => navigate(path)}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 group"
              style={{
                background: isActive
                  ? 'color-mix(in srgb, var(--primary) 12%, transparent)'
                  : 'transparent',
              }}
              aria-current={isActive ? 'page' : undefined}
            >
              <div
                className="flex items-center justify-center w-8 h-8 rounded-lg transition-all duration-200"
                style={{
                  background: isActive
                    ? 'color-mix(in srgb, var(--primary) 18%, transparent)'
                    : 'transparent',
                }}
              >
                <Icon
                  size={18}
                  strokeWidth={isActive ? 2.5 : 2}
                  style={{ color: isActive ? 'var(--primary)' : 'var(--muted-foreground)' }}
                />
              </div>
              <span
                className="text-sm flex-1 text-left transition-all duration-200"
                style={{
                  fontWeight: isActive ? 700 : 500,
                  color: isActive ? 'var(--primary)' : 'var(--muted-foreground)',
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
      <div className="px-4 py-4 border-t border-border/50">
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
