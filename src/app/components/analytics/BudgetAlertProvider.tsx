import React, { useEffect, useState, useCallback, useRef } from 'react';
import { AlertTriangle, X, Bell, BellRing, TrendingUp, ChevronRight } from 'lucide-react';
import { useData } from '../../lib/DataContext';
import { useAuth } from '../../lib/AuthContext';
import { useLanguage } from '../../lib/LanguageContext';
import { t } from '../../lib/i18n';
import { apiFetch } from '../../lib/supabase';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate } from 'react-router';

interface BudgetAlert {
  id: string;
  type: 'list_near_budget' | 'list_over_budget' | 'family_near_budget' | 'family_over_budget';
  listId?: string;
  listName?: string;
  listIcon?: string;
  percentage: number;
  spent: number;
  budget: number;
  severity: 'warning' | 'critical';
}

const DISMISSED_KEY = 'trolleybee_dismissed_alerts';
const DISMISSED_CLEANUP_KEY = 'trolleybee_dismissed_alerts_last_cleanup';

/**
 * Extract the month (YYYY-MM) from a dismissed alert ID.
 * Alert IDs follow the pattern: `list_80_{listId}_{YYYY-MM}` or `family_80_{YYYY-MM}`.
 * The month is always the last segment.
 */
function extractMonth(alertId: string): string | null {
  const match = alertId.match(/(\d{4}-\d{2})$/);
  return match ? match[1] : null;
}

/**
 * Clean up dismissed alert IDs from previous months.
 * Runs at most once per month to avoid unnecessary work.
 */
function cleanupOldDismissedAlerts(): void {
  try {
    const currentMonth = new Date().toISOString().substring(0, 7);
    const lastCleanup = localStorage.getItem(DISMISSED_CLEANUP_KEY);
    
    // Skip if already cleaned up this month
    if (lastCleanup === currentMonth) return;

    const raw = localStorage.getItem(DISMISSED_KEY);
    if (!raw) {
      localStorage.setItem(DISMISSED_CLEANUP_KEY, currentMonth);
      return;
    }

    const ids: string[] = JSON.parse(raw);
    const filtered = ids.filter(id => {
      const month = extractMonth(id);
      // Keep if we can't parse the month (safety) or if it's the current month
      return !month || month === currentMonth;
    });

    localStorage.setItem(DISMISSED_KEY, JSON.stringify(filtered));
    localStorage.setItem(DISMISSED_CLEANUP_KEY, currentMonth);
  } catch {
    // Silently ignore cleanup errors
  }
}

function getDismissedAlerts(): Set<string> {
  try {
    const raw = localStorage.getItem(DISMISSED_KEY);
    return raw ? new Set(JSON.parse(raw)) : new Set();
  } catch {
    return new Set();
  }
}

function dismissAlert(id: string) {
  const dismissed = getDismissedAlerts();
  dismissed.add(id);
  localStorage.setItem(DISMISSED_KEY, JSON.stringify([...dismissed]));
}

export function BudgetAlertProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { lists, items, family } = useData();
  const { language } = useLanguage();
  const [alerts, setAlerts] = useState<BudgetAlert[]>([]);
  const [showPanel, setShowPanel] = useState(false);
  const [familyBudget, setFamilyBudget] = useState<number | null>(null);
  const checkedRef = useRef(false);
  const lastCheckRef = useRef<string>('');
  const familyBudgetFetchedRef = useRef<string | null>(null);
  const navigate = useNavigate();

  // Clean up stale dismissed alert IDs from previous months on mount
  useEffect(() => {
    cleanupOldDismissedAlerts();
  }, []);

  // Fetch the family monthly budget goal from the server
  useEffect(() => {
    const familyId = family?.id;
    if (!familyId || familyBudgetFetchedRef.current === familyId) return;
    familyBudgetFetchedRef.current = familyId;
    (async () => {
      try {
        const data = await apiFetch(`/family/${familyId}/monthly-budget`);
        setFamilyBudget(data?.amount || null);
      } catch (err) {
        console.error('BudgetAlertProvider: failed to fetch family monthly budget:', err);
      }
    })();
  }, [family?.id]);

  // Compute alerts client-side from existing data (no extra API call needed)
  const computeAlerts = useCallback(() => {
    if (!user?.family_group_id) return;

    const dismissed = getDismissedAlerts();
    const currentMonth = new Date().toISOString().substring(0, 7);
    const newAlerts: BudgetAlert[] = [];

    // Per-list budget alerts
    const activeLists = lists.filter(l => !l.is_archived && l.budget && l.budget > 0);
    for (const list of activeLists) {
      const listItems = items[list.id] || [];
      const purchased = listItems.filter(i => i.is_purchased);
      const spent = purchased.reduce((sum, i) => sum + ((i.price || 0) * (i.quantity || 1)), 0);
      const percentage = list.budget! > 0 ? Math.round((spent / list.budget!) * 100) : 0;

      if (percentage >= 100) {
        const id = `list_100_${list.id}_${currentMonth}`;
        if (!dismissed.has(id)) {
          newAlerts.push({
            id,
            type: 'list_over_budget',
            listId: list.id,
            listName: list.name,
            listIcon: list.icon,
            percentage,
            spent: Math.round(spent * 100) / 100,
            budget: list.budget!,
            severity: 'critical',
          });
        }
      } else if (percentage >= 80) {
        const id = `list_80_${list.id}_${currentMonth}`;
        if (!dismissed.has(id)) {
          newAlerts.push({
            id,
            type: 'list_near_budget',
            listId: list.id,
            listName: list.name,
            listIcon: list.icon,
            percentage,
            spent: Math.round(spent * 100) / 100,
            budget: list.budget!,
            severity: 'warning',
          });
        }
      }
    }

    // ── Family-level monthly budget alerts ──
    if (familyBudget != null && familyBudget > 0) {
      const now = new Date();
      const thisMonth = now.toISOString().substring(0, 7);
      // Sum spending across ALL non-archived lists for items purchased this month
      let familySpent = 0;
      for (const list of lists.filter(l => !l.is_archived)) {
        const listItems = items[list.id] || [];
        const purchased = listItems.filter(i => {
          if (!i.is_purchased) return false;
          // If purchased_at is available, only count this month's purchases
          if (i.purchased_at) {
            return i.purchased_at.substring(0, 7) === thisMonth;
          }
          // Fallback: count all purchased items (no date info available)
          return true;
        });
        familySpent += purchased.reduce((sum, i) => sum + ((i.price || 0) * (i.quantity || 1)), 0);
      }

      const familyPct = Math.round((familySpent / familyBudget) * 100);

      if (familyPct >= 100) {
        const id = `family_100_${currentMonth}`;
        if (!dismissed.has(id)) {
          newAlerts.push({
            id,
            type: 'family_over_budget',
            percentage: familyPct,
            spent: Math.round(familySpent * 100) / 100,
            budget: familyBudget,
            severity: 'critical',
          });
        }
      } else if (familyPct >= 80) {
        const id = `family_80_${currentMonth}`;
        if (!dismissed.has(id)) {
          newAlerts.push({
            id,
            type: 'family_near_budget',
            percentage: familyPct,
            spent: Math.round(familySpent * 100) / 100,
            budget: familyBudget,
            severity: 'warning',
          });
        }
      }
    }

    setAlerts(newAlerts);
    if (newAlerts.length > 0 && !checkedRef.current) {
      setShowPanel(true);
      checkedRef.current = true;
    }
  }, [lists, items, user?.family_group_id, familyBudget]);

  // Compute fingerprint of budget-related data
  useEffect(() => {
    const fingerprint = lists
      .filter(l => l.budget && l.budget > 0)
      .map(l => {
        const listItems = items[l.id] || [];
        const spent = listItems.filter(i => i.is_purchased).reduce((s, i) => s + ((i.price || 0) * (i.quantity || 1)), 0);
        return `${l.id}:${spent}`;
      })
      .join('|') + `||family:${familyBudget}`;

    if (fingerprint !== lastCheckRef.current) {
      lastCheckRef.current = fingerprint;
      computeAlerts();
    }
  }, [computeAlerts, lists, items, familyBudget]);

  const handleDismiss = (alertId: string) => {
    dismissAlert(alertId);
    setAlerts(prev => prev.filter(a => a.id !== alertId));
  };

  const handleDismissAll = () => {
    alerts.forEach(a => dismissAlert(a.id));
    setAlerts([]);
    setShowPanel(false);
  };

  const handleViewAnalytics = () => {
    setShowPanel(false);
    navigate('/analytics');
  };

  const criticalCount = alerts.filter(a => a.severity === 'critical').length;
  const fmt = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 0 });

  return (
    <>
      {children}

      {/* Floating alert bell */}
      <AnimatePresence>
        {alerts.length > 0 && (
          <motion.button
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            onClick={() => setShowPanel(true)}
            className="fixed bottom-24 right-4 z-40 w-12 h-12 rounded-full shadow-lg flex items-center justify-center"
            style={{
              background: criticalCount > 0
                ? 'linear-gradient(135deg, #ef4444, #dc2626)'
                : 'linear-gradient(135deg, #f59e0b, #d97706)',
            }}
          >
            <BellRing className="w-5 h-5 text-white" />
            <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-white text-[10px] font-bold flex items-center justify-center"
              style={{ color: criticalCount > 0 ? '#ef4444' : '#f59e0b' }}
            >
              {alerts.length}
            </span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Alert panel */}
      <AnimatePresence>
        {showPanel && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/40"
            onClick={() => setShowPanel(false)}
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="bg-card rounded-t-2xl shadow-2xl border border-border w-full max-w-lg max-h-[70vh] overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Panel header */}
              <div className="flex items-center justify-between px-5 py-4 border-b border-border">
                <div className="flex items-center gap-2">
                  <Bell className="w-5 h-5 text-foreground" />
                  <h3 className="font-bold text-foreground">
                    {t('budget.budget_alerts', language)}
                  </h3>
                  <span className="text-xs font-semibold bg-red-500/10 text-red-500 px-2 py-0.5 rounded-full">
                    {alerts.length}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {alerts.length > 1 && (
                    <button
                      onClick={handleDismissAll}
                      className="text-xs text-muted-foreground hover:text-foreground transition-colors"
                    >
                      {t('budget.dismiss_all', language)}
                    </button>
                  )}
                  <button
                    onClick={() => setShowPanel(false)}
                    className="p-1.5 rounded-lg hover:bg-muted transition-colors"
                  >
                    <X className="w-5 h-5 text-muted-foreground" />
                  </button>
                </div>
              </div>

              {/* Alert list */}
              <div className="overflow-y-auto max-h-[50vh] p-4 space-y-3">
                {alerts.map((alert) => (
                  <motion.div
                    key={alert.id}
                    layout
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 20 }}
                    className={`rounded-xl p-4 border ${
                      alert.severity === 'critical'
                        ? 'bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/20'
                        : 'bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/20'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                        alert.severity === 'critical'
                          ? 'bg-red-100 dark:bg-red-500/20'
                          : 'bg-amber-100 dark:bg-amber-500/20'
                      }`}>
                        <AlertTriangle className={`w-4 h-4 ${
                          alert.severity === 'critical' ? 'text-red-500' : 'text-amber-500'
                        }`} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          {alert.listIcon && <span className="text-sm">{alert.listIcon}</span>}
                          <h4 className={`text-sm font-semibold ${
                            alert.severity === 'critical'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}>
                            {alert.type === 'list_over_budget' && t('budget.alert_over', language)}
                            {alert.type === 'list_near_budget' && t('budget.alert_near', language)}
                            {alert.type === 'family_over_budget' && t('budget.alert_family_over', language)}
                            {alert.type === 'family_near_budget' && t('budget.alert_family_near', language)}
                          </h4>
                        </div>
                        <p className={`text-xs ${
                          alert.severity === 'critical'
                            ? 'text-red-600 dark:text-red-300'
                            : 'text-amber-600 dark:text-amber-300'
                        }`}>
                          {alert.listName
                            ? `${alert.listName}: ₹${fmt(alert.spent)} / ₹${fmt(alert.budget)} (${alert.percentage}%)`
                            : `₹${fmt(alert.spent)} / ₹${fmt(alert.budget)} (${alert.percentage}%)`
                          }
                        </p>

                        {/* Progress bar */}
                        <div className="mt-2 h-1.5 bg-white/60 dark:bg-white/10 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              alert.severity === 'critical' ? 'bg-red-500' : 'bg-amber-500'
                            }`}
                            style={{ width: `${Math.min(alert.percentage, 100)}%` }}
                          />
                        </div>
                      </div>
                      <button
                        onClick={() => handleDismiss(alert.id)}
                        className="p-1 rounded-md hover:bg-white/60 dark:hover:bg-white/10 transition-colors flex-shrink-0"
                      >
                        <X className="w-3.5 h-3.5 text-muted-foreground" />
                      </button>
                    </div>
                  </motion.div>
                ))}
              </div>

              {/* Footer */}
              <div className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 border-t border-border">
                <button
                  onClick={handleViewAnalytics}
                  className="w-full py-2.5 rounded-xl bg-primary text-primary-foreground font-semibold text-sm flex items-center justify-center gap-2 hover:bg-primary-hover transition-colors"
                >
                  <TrendingUp className="w-4 h-4" />
                  {t('budget.view_details', language)}
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}