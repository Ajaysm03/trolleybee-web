import type { LucideIcon } from 'lucide-react';
import React from 'react';
import { Home, BarChart2, ScanLine, Sparkles, Settings, Bell } from 'lucide-react';
import { Outlet, useLocation, useNavigate } from 'react-router';
import { GlassArt } from '../glass/GlassArt';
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
  { id: 'receipt',   path: '/receipt',   Icon: ScanLine, center: true },
  { id: 'ai',        path: '/ai',        Icon: Sparkles  },
  { id: 'activity',  path: '/activity',  Icon: Bell      },
  // Settings is opened from the profile button in the header (more room in the bottom bar).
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
    <div className="h-dvh flex relative">
      {/* ── Desktop sidebar (xl+) ── */}
      <DesktopSideNav />

      {/* ── Right-side column: header + content + mobile nav ── */}
      <div className="flex flex-col flex-1 xl:ml-60 min-w-0">
      {/* ── Global app header ── */}
      <header className="flex-shrink-0 px-4 py-2.5 pt-[calc(0.625rem+env(safe-area-inset-top))] flex items-center justify-between sticky top-0 z-40 bg-[var(--glass)] backdrop-blur-2xl border-b border-[var(--glass-border)] xl:bg-transparent xl:backdrop-blur-none xl:border-transparent">
        <div className="flex items-center gap-1.5 xl:hidden">
          <GlassArt art="trolley" size={28} />
          <span className="wordmark text-[22px] leading-none text-foreground select-none">trolleybee</span>
        </div>
        {/* On desktop, header left side is empty (logo is in sidebar) */}
        <div className="hidden xl:block" />
        {/* Profile button: avatar with a gear badge — opens Settings */}
        <button
          onClick={() => navigate('/settings')}
          aria-label={tabLabels.settings}
          aria-current={activeTab === 'settings' ? 'page' : undefined}
          title={tabLabels.settings}
          className="relative flex-shrink-0 p-1.5 -m-1.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span
            className={`block w-8 h-8 rounded-full overflow-hidden ring-2 transition-colors ${
              activeTab === 'settings' ? 'ring-highlight' : 'ring-[var(--glass-border)]'
            }`}
          >
            {user?.avatar ? (
              <img src={user.avatar} alt="" className="w-full h-full object-cover" />
            ) : (
              <span className="w-full h-full bg-[#F8D9C4] flex items-center justify-center text-[#1C1C1E] font-display text-sm">
                {user?.name?.charAt(0)?.toUpperCase() || 'U'}
              </span>
            )}
          </span>
          {/* Gear badge on the bottom-right corner */}
          <span
            aria-hidden="true"
            className="absolute bottom-0 right-0 w-[18px] h-[18px] rounded-full glass-strong flex items-center justify-center shadow-sm"
          >
            <Settings className="w-3 h-3 text-foreground" strokeWidth={2.25} />
          </span>
        </button>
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
        style={{ width: 'min(calc(100% - 32px), 420px)', bottom: 'calc(16px + env(safe-area-inset-bottom))' }}
      >
        <div
          className="flex items-center justify-between px-2 py-2 rounded-full"
          style={{
            background: 'var(--nav-glass-bg)',
            backdropFilter: 'blur(24px) saturate(1.4)',
            WebkitBackdropFilter: 'blur(24px) saturate(1.4)',
            border: '1px solid var(--nav-glass-border)',
            boxShadow: 'var(--nav-glass-shadow)',
          }}
        >
          {TAB_CONFIG.map(({ id, path, Icon, center }) => {
            const isActive = activeTab === id;

            if (center) {
              /* ── Centre Scan button: dark circle with a lime icon ── */
              return (
                <button
                  key={id}
                  onClick={() => navigate(path)}
                  className="flex-none flex items-center justify-center rounded-full transition-transform duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  style={{
                    width: 58,
                    height: 58,
                    background: '#1C1C1E',
                    color: '#DCF24A',
                    boxShadow: isActive
                      ? '0 0 0 3px rgba(220,242,74,0.9), 0 10px 24px rgba(28,28,30,0.28)'
                      : '0 10px 24px rgba(28,28,30,0.28)',
                  }}
                  aria-label={tabLabels[id]}
                  aria-current={isActive ? 'page' : undefined}
                  title={tabLabels[id]}
                >
                  <Icon size={24} strokeWidth={2} />
                </button>
              );
            }

            /* ── Regular tab: icon in a pill that turns lime when active ── */
            return (
              <button
                key={id}
                onClick={() => navigate(path)}
                className="flex-none flex items-center justify-center rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                style={{
                  width: 50,
                  height: 50,
                  background: isActive ? '#DCF24A' : 'transparent',
                  color: isActive ? '#1C1C1E' : 'var(--muted-foreground)',
                }}
                aria-label={tabLabels[id]}
                aria-current={isActive ? 'page' : undefined}
                title={tabLabels[id]}
              >
                <Icon size={22} strokeWidth={isActive ? 2.2 : 1.8} />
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
