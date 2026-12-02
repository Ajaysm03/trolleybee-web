import React, { createContext, useContext, useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { AlertTriangle, X, Bell, BellRing, TrendingUp, ChevronRight } from 'lucide-react';
import { useData } from '../../lib/DataContext';
import { useAuth } from '../../lib/AuthContext';
import { useLanguage } from '../../lib/LanguageContext';
import { t } from '../../lib/i18n';
import { apiFetch } from '../../lib/api';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate } from 'react-router';
import { useCurrency } from '../../lib/currencyContext';
import { localMonthKey, purchaseMonth, purchasedSpend, itemSpend, round2 } from './budgetMath';

/**
 * Shared family monthly budget goal. FamilyBudgetGoal calls
 * `setFamilyBudget` after saving so alerts and Analytics update right away;
 * `refreshFamilyBudget` re-reads it from the server.
 */
interface BudgetGoalContextType {
  familyBudget: number | null;
  setFamilyBudget: (amount: number | null) => void;
  refreshFamilyBudget: () => Promise<void>;
}

const BUDGET_CTX_KEY = '__trolleybee_budget_goal_ctx__';
const BudgetGoalContext: React.Context<BudgetGoalContextType | null> =
  (globalThis as any)[BUDGET_CTX_KEY] ??= createContext<BudgetGoalContextType | null>(null);

const budgetGoalFallback: BudgetGoalContextType = {
  familyBudget: null,
  setFamilyBudget: () => {},
  refreshFamilyBudget: async () => {},
};

export function useBudgetGoal(): BudgetGoalContextType {
  return useContext(BudgetGoalContext) ?? budgetGoalFallback;
}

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
    const currentMonth = localMonthKey();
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
  try {
    const dismissed = getDismissedAlerts();
    dismissed.add(id);
    localStorage.setItem(DISMISSED_KEY, JSON.stringify([...dismissed]));
  } catch { /* storage unavailable */ }
}

export function BudgetAlertProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { lists, items, loadItems } = useData();
  const { language } = useLanguage();
  const { currency } = useCurrency();
  const [alerts, setAlerts] = useState<BudgetAlert[]>([]);
  const [showPanel, setShowPanel] = useState(false);
  const [familyBudget, setFamilyBudgetState] = useState<number | null>(null);
  const checkedRef = useRef(false);
  const lastCheckRef = useRef<string>('');
  const loadRequestedRef = useRef<Set<string>>(new Set());
  const navigate = useNavigate();
  const familyId = user?.family_group_id ?? null;
  // Which family the current familyBudget belongs to (ignore late responses)
  const familyIdRef = useRef(familyId);
  familyIdRef.current = familyId;

  // Clean up stale dismissed alert IDs from previous months on mount
  useEffect(() => {
    cleanupOldDismissedAlerts();
  }, []);

  // Fetch the family monthly budget goal from the server
  const refreshFamilyBudget = useCallback(async () => {
    const fid = familyIdRef.current;
    if (!fid) return;
    try {
      const data = await apiFetch(`/family/${fid}/monthly-budget`);
      if (familyIdRef.current !== fid) return; // family switched meanwhile
      const amount = Number(data?.amount);
      setFamilyBudgetState(amount > 0 ? amount : null);
    } catch (err) {
      console.error('BudgetAlertProvider: failed to fetch family monthly budget:', err);
    }
  }, []);

  const setFamilyBudget = useCallback((amount: number | null) => {
    setFamilyBudgetState(amount != null && amount > 0 ? amount : null);
  }, []);

  // Reload the goal whenever the family changes, and again when the app regains focus
  // (another member may have changed it).
  useEffect(() => {
    setFamilyBudgetState(null);
    setAlerts([]);
    checkedRef.current = false;
    lastCheckRef.current = '';
    loadRequestedRef.current = new Set();
    if (!familyId) return;
    refreshFamilyBudget();
    const onFocus = () => { refreshFamilyBudget(); };
    const onVisible = () => { if (document.visibilityState === 'visible') refreshFamilyBudget(); };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [familyId, refreshFamilyBudget]);

  // The current family's lists only (archived ones included for monthly spend)
  const familyLists = useMemo(
    () => lists.filter(l => !familyId || !l.family_group_id || l.family_group_id === familyId),
    [lists, familyId],
  );

  // Make sure we have items for the lists we need: budgeted active lists and,
  // when there's a monthly goal, every list (archived lists can hold this month's spend).
  useEffect(() => {
    for (const list of familyLists) {
      const needed = (familyBudget != null && familyBudget > 0) || (!list.is_archived && (list.budget ?? 0) > 0);
      if (needed && !items[list.id] && !loadRequestedRef.current.has(list.id)) {
        loadRequestedRef.current.add(list.id);
        loadItems(list.id);
      }
    }
  }, [familyLists, items, familyBudget, loadItems]);

  // Compute alerts client-side from the same data the Analytics page uses
  const computeAlerts = useCallback(() => {
    if (!familyId) return;

    const dismissed = getDismissedAlerts();
    const currentMonth = localMonthKey();
    const newAlerts: BudgetAlert[] = [];

    // Per-list budget alerts (active lists with a budget)
    const budgetedLists = familyLists.filter(l => !l.is_archived && l.budget && l.budget > 0);
    for (const list of budgetedLists) {
      const spent = purchasedSpend(items[list.id] || []);
      const budget = list.budget!;
      const percentage = Math.round((spent / budget) * 100);

      if (percentage >= 100 || percentage >= 80) {
        const critical = percentage >= 100;
        const id = `list_${critical ? 100 : 80}_${list.id}_${currentMonth}`;
        if (!dismissed.has(id)) {
          newAlerts.push({
            id,
            type: critical ? 'list_over_budget' : 'list_near_budget',
            listId: list.id,
            listName: list.name,
            listIcon: list.icon,
            percentage,
            spent: round2(spent),
            budget,
            severity: critical ? 'critical' : 'warning',
          });
        }
      }
    }

    // ── Family-level monthly budget alerts ──
    if (familyBudget != null && familyBudget > 0) {
      // Everything bought this (local) month, archived lists included
      let familySpent = 0;
      for (const list of familyLists) {
        for (const item of items[list.id] || []) {
          if (item.is_purchased && purchaseMonth(item) === currentMonth) {
            familySpent += itemSpend(item);
          }
        }
      }

      const familyPct = Math.round((familySpent / familyBudget) * 100);
      if (familyPct >= 80) {
        const critical = familyPct >= 100;
        const id = `family_${critical ? 100 : 80}_${familyId}_${currentMonth}`;
        if (!dismissed.has(id)) {
          newAlerts.push({
            id,
            type: critical ? 'family_over_budget' : 'family_near_budget',
            percentage: familyPct,
            spent: round2(familySpent),
            budget: familyBudget,
            severity: critical ? 'critical' : 'warning',
          });
        }
      }
    }

    setAlerts(newAlerts);
    if (newAlerts.length > 0 && !checkedRef.current) {
      setShowPanel(true);
      checkedRef.current = true;
    }
  }, [familyLists, items, familyId, familyBudget]);

  // Recompute only when budget-related numbers actually change
  useEffect(() => {
    const currentMonth = localMonthKey();
    const fingerprint = familyLists
      .map(l => {
        const listItems = items[l.id] || [];
        const monthSpent = listItems
          .filter(i => i.is_purchased && purchaseMonth(i) === currentMonth)
          .reduce((s, i) => s + itemSpend(i), 0);
        return `${l.id}:${l.is_archived ? 'a' : ''}:${l.budget ?? ''}:${purchasedSpend(listItems)}:${monthSpent}`;
      })
      .join('|') + `||family:${familyId}:${familyBudget}:${currentMonth}`;

    if (fingerprint !== lastCheckRef.current) {
      lastCheckRef.current = fingerprint;
      computeAlerts();
    }
  }, [computeAlerts, familyLists, items, familyBudget, familyId]);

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
  const fmt = (n: number) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n || 0);

  return (
    <BudgetGoalContext.Provider value={{ familyBudget, setFamilyBudget, refreshFamilyBudget }}>
      {children}

      {/* Floating alert bell */}
      <AnimatePresence>
        {alerts.length > 0 && (
          <motion.button
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            onClick={() => setShowPanel(true)}
            aria-label={`${t('budget.budget_alerts', language)} (${alerts.length})`}
            // Stacked above the AI button (bottom-[6.5rem], 48–56px tall) so they never overlap
            className="fixed bottom-[calc(10.5rem+env(safe-area-inset-bottom))] xl:bottom-24 right-4 z-40 w-12 h-12 rounded-full shadow-lg flex items-center justify-center"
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
              className="bg-card rounded-t-2xl shadow-2xl border border-border w-full max-w-lg max-h-[70dvh] overflow-hidden"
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
                    aria-label="Close budget alerts"
                    className="p-1.5 rounded-lg hover:bg-muted transition-colors"
                  >
                    <X className="w-5 h-5 text-muted-foreground" />
                  </button>
                </div>
              </div>

              {/* Alert list */}
              <div className="overflow-y-auto max-h-[50dvh] p-4 space-y-3">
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
                            ? `${alert.listName}: ${fmt(alert.spent)} / ${fmt(alert.budget)} (${alert.percentage}%)`
                            : `${fmt(alert.spent)} / ${fmt(alert.budget)} (${alert.percentage}%)`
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
                        aria-label="Dismiss alert"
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
    </BudgetGoalContext.Provider>
  );
}