import type { LucideIcon } from 'lucide-react';
import React from 'react';
import { Home, BarChart2, ScanLine, Sparkles, Settings, Bell } from 'lucide-react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import trolleyBeeLogo from 'figma:asset/b6430b3fab5e6241c0b16cd1d758c1cb8ef14200.png';
import { useAuth } from '../../lib/AuthContext';
import { useLanguage } from '../../lib/LanguageContext';
import { t } from '../../lib/i18n';
import { DesktopSideNav } from './DesktopSideNav';
import { ShoppingCoach } from '../ai/ShoppingCoach';

type Tab = 'lists' | 'analytics' | 'receipt' | 'ai' | 'activity' | 'settings';

type TabConfig = {
  id: Tab;
  path: string;
  Icon: LucideIcon;
  center?: boolean;
};

const TAB_CONFIG: TabConfig[] = [
  { id: 'lists',     path: '/lists',     Icon: Home      },
  { id: 'analytics', path: '/analytics', Icon: BarChart2 },
  { id: 'receipt',   path: '/receipt',   Icon: ScanLine  },
  { id: 'ai',        path: '/ai',        Icon: Sparkles  },
  { id: 'activity',  path: '/activity',  Icon: Bell      },
  { id: 'settings',  path: '/settings',  Icon: Settings  },
];

export function TabLayout() {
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

  const { user } = useAuth();

  const tabLabels: Record<Tab, string> = {
    lists:     t('lists.title', language),
    analytics: t('analytics.title', language),
    receipt:   t('receipt.title', language),
    ai:        t('ai.title', language),
    activity:  t('activity.title', language),
    settings:  t('settings.title', language),
  };

  return (
    <div className="h-dvh flex bg-background relative">
      {/* ── Desktop sidebar (xl+) ── */}
      <DesktopSideNav />

      {/* ── Right-side column: header + content + mobile nav ── */}
      <div className="flex flex-col flex-1 xl:ml-60 min-w-0">
      {/* ── Global app header ── */}
      <header className="flex-shrink-0 bg-card/80 backdrop-blur-sm border-b border-border px-4 py-2.5 pt-[calc(0.625rem+env(safe-area-inset-top))] flex items-center justify-between sticky top-0 z-40">
        <div className="flex items-center gap-2 xl:hidden">
          <img src={trolleyBeeLogo} alt="TrolleyBee" className="w-7 h-7 object-contain" />
          <span className="text-base font-bold bg-gradient-to-r from-primary/80 to-primary bg-clip-text text-transparent select-none">
            TrolleyBee
          </span>
        </div>
        {/* On desktop, header left side is empty (logo is in sidebar) */}
        <div className="hidden xl:block" />
        {/* User avatar */}
        <div className="w-8 h-8 rounded-full overflow-hidden flex-shrink-0 ring-2 ring-secondary">
          {user?.avatar ? (
            <img src={user.avatar} alt={user.name} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center text-primary-foreground text-xs font-bold">
              {user?.name?.charAt(0)?.toUpperCase() || 'U'}
            </div>
          )}
        </div>
      </header>

      {/* Main Content — extra bottom padding on mobile so the last items can scroll clear of
          the floating nav bar and the AI button (plus the iPhone home indicator); none on xl */}
      <main className="flex-1 overflow-y-auto overflow-x-hidden pb-[calc(11rem+env(safe-area-inset-bottom))] xl:pb-0">
        <Outlet />
      </main>

      {/* ── Floating Glassmorphic Navbar — hidden on xl+ ───────────────────────────── */}
      <div
        // z-40: dialogs and bottom sheets (z-50) must cover the nav bar
        className="fixed left-1/2 -translate-x-1/2 z-40 xl:hidden"
        style={{ width: 'min(calc(100% - 24px), 420px)', bottom: 'calc(12px + env(safe-area-inset-bottom))' }}
      >
        <div
          className="flex items-center justify-around px-1.5 py-1.5 rounded-full"
          style={{
            background: 'var(--nav-glass-bg)',
            backdropFilter: 'blur(22px) saturate(170%)',
            WebkitBackdropFilter: 'blur(22px) saturate(170%)',
            border: '1px solid var(--nav-glass-border)',
            boxShadow: 'var(--nav-glass-shadow)',
          }}
        >
          {TAB_CONFIG.map(({ id, path, Icon, center }) => {
            const isActive = activeTab === id;

            if (center) {
              /* ── Center Scan button — elevated circle ── */
              return (
                <button
                  key={id}
                  onClick={() => navigate(path)}
                  className="relative flex-auto min-w-0 flex flex-col items-center justify-end gap-0.5 px-0.5"
                  style={{ height: 58 }}
                  aria-label={tabLabels[id]}
                  aria-current={isActive ? 'page' : undefined}
                >
                  {/* Floating circle above the pill */}
                  <div
                    className="absolute flex items-center justify-center rounded-full transition-all duration-200"
                    style={{
                      top: -14,
                      width: 46,
                      height: 46,
                      background: isActive
                        ? 'linear-gradient(145deg, #38A845, #245E2B)'
                        : 'linear-gradient(145deg, #327F39, #1B4620)',
                      boxShadow: isActive
                        ? '0 0 0 3px rgba(50,127,57,0.25), 0 6px 20px rgba(50,127,57,0.55)'
                        : '0 4px 16px rgba(50,127,57,0.45)',
                      border: '2.5px solid rgba(255,255,255,0.55)',
                    }}
                  >
                    <Icon size={22} color="#fff" strokeWidth={2} />
                  </div>
                  <span
                    className="hidden min-[360px]:block text-[10px] leading-none font-semibold truncate max-w-full"
                    style={{ color: 'var(--primary)', paddingBottom: 6 }}
                  >
                    {tabLabels[id]}
                  </span>
                </button>
              );
            }

            /* ── Regular tab ── */
            return (
              <button
                key={id}
                onClick={() => navigate(path)}
                className="relative flex-auto min-w-0 flex flex-col items-center justify-center gap-0.5 px-0.5"
                style={{ height: 52 }}
                aria-label={tabLabels[id]}
                aria-current={isActive ? 'page' : undefined}
              >
                <div
                  className="flex items-center justify-center rounded-full transition-all duration-200"
                  style={{
                    width: 34,
                    height: 34,
                    background: isActive
                      ? 'color-mix(in srgb, var(--primary) 12%, transparent)'
                      : 'transparent',
                  }}
                >
                  <Icon
                    size={20}
                    strokeWidth={isActive ? 2.5 : 2}
                    style={{ color: isActive ? 'var(--primary)' : 'var(--muted-foreground)' }}
                  />
                </div>
                <span
                  className="hidden min-[360px]:block text-[10px] leading-none transition-all duration-200 truncate max-w-full"
                  style={{
                    fontWeight: isActive ? 700 : 400,
                    color: isActive ? 'var(--primary)' : 'var(--muted-foreground)',
                  }}
                >
                  {tabLabels[id]}
                </span>
                {/* Active dot */}
                {isActive && (
                  <div
                    className="absolute bottom-1 rounded-full"
                    style={{ width: 4, height: 4, background: 'var(--primary)' }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
      </div>

      {/* AI Shopping Coach floating widget */}
      <ShoppingCoach />
    </div>
  );
}
