import React, { useState } from 'react';
import { Wallet, Pencil, AlertTriangle, Check } from 'lucide-react';
import { Drawer } from 'vaul';
import { useData } from '../../lib/DataContext';
import { useAuth } from '../../lib/AuthContext';
import { motion, AnimatePresence } from 'motion/react';
import type { GroceryList, SupportedLanguage } from '../../lib/types';
import { useCurrency } from '../../lib/currencyContext';
import { formatCurrency } from '../../lib/formatCurrency';
import { t } from '../../lib/i18n';

interface BudgetTrackerProps {
  list: GroceryList;
  /** Sum of prices of PURCHASED items (prices are line totals). */
  spentTotal: number;
  /** Sum of prices of ALL items on the list, purchased or not (null if no item has a price). */
  estimatedTotal: number | null;
  language: SupportedLanguage;
}

export function BudgetTracker({ list, spentTotal, estimatedTotal, language }: BudgetTrackerProps) {
  const { setListBudget } = useData();
  const { user } = useAuth();
  // Same rule as the server: only the list's creator or a family admin may change
  // the budget. Everyone else still sees it, just without the edit controls.
  const canManage = !!user && (list.created_by === user.id || user.role === 'admin');
  const { currency, currencySymbol } = useCurrency();
  const [showBudgetSheet, setShowBudgetSheet] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');
  const [saving, setSaving] = useState(false);

  const money = (amount: number) => formatCurrency(amount, currency);

  const budget = list.budget;
  const spent = spentTotal;
  // The budget is compared against the whole list's estimated cost (purchased + still to buy).
  const estimated = estimatedTotal ?? 0;
  const hasBudget = budget != null && budget > 0;
  const percentage = hasBudget ? Math.min(Math.round((estimated / budget!) * 100), 150) : 0;
  const remaining = hasBudget ? budget! - estimated : 0;
  const isOverBudget = hasBudget && estimated > budget!;
  const isNearBudget = hasBudget && !isOverBudget && percentage >= 80;

  const budgetColor = isOverBudget
    ? 'text-red-500 dark:text-red-400'
    : isNearBudget
      ? 'text-amber-500 dark:text-amber-400'
      : 'text-green-600 dark:text-green-400';

  const barColor = isOverBudget
    ? 'from-red-400 to-red-500'
    : isNearBudget
      ? 'from-amber-400 to-amber-500'
      : 'from-green-400 to-emerald-500';

  const handleOpenSheet = () => {
    if (!canManage) return;
    setBudgetInput(budget ? String(budget) : '');
    setShowBudgetSheet(true);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const val = parseFloat(budgetInput);
      await setListBudget(list.id, val > 0 ? val : null);
      setShowBudgetSheet(false);
    } catch {
      // Error handled in context
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveBudget = async () => {
    setSaving(true);
    try {
      await setListBudget(list.id, null);
      setShowBudgetSheet(false);
    } catch {
      // Error handled in context
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {/* Budget display */}
      {hasBudget ? (
        <div className="mt-2">
          <div className="flex items-center justify-between mb-1">
            {canManage ? (
              <button
                onClick={handleOpenSheet}
                // py-2/-my-2 enlarges the tap area without changing the layout
                className="flex items-center gap-1 py-2 -my-2 pr-3 text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                <Wallet className="w-3 h-3" />
                <span className="font-medium">{t('budget.label', language)}</span>
                <Pencil className="w-2.5 h-2.5 ml-0.5 opacity-50" />
              </button>
            ) : (
              // Read-only label for people who can't change the budget
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <Wallet className="w-3 h-3" />
                <span className="font-medium">{t('budget.label', language)}</span>
              </span>
            )}
            <span className={`text-xs font-semibold ${budgetColor}`}>
              {isOverBudget ? (
                <span className="flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  {t('budget.over_by', language).replace('{amount}', money(Math.abs(remaining)))}
                </span>
              ) : (
                <span>{t('budget.remaining', language).replace('{amount}', money(remaining))}</span>
              )}
            </span>
          </div>
          <div className="h-1.5 bg-muted rounded-full overflow-hidden">
            <motion.div
              className={`h-full bg-gradient-to-r ${barColor} rounded-full`}
              initial={{ width: 0 }}
              animate={{ width: `${Math.min(percentage, 100)}%` }}
              transition={{ duration: 0.6, ease: 'easeOut' }}
            />
          </div>
          <div className="flex items-center justify-between gap-2 mt-0.5">
            <span className="text-[11px] text-muted-foreground">
              {t('budget.spent_of_estimated', language)
                .replace('{spent}', money(spent))
                .replace('{estimated}', money(estimated))}
            </span>
            <span className="text-[11px] text-muted-foreground whitespace-nowrap">
              {t('budget.of_budget', language).replace('{amount}', money(budget!))}
            </span>
          </div>
        </div>
      ) : canManage ? (
        <button
          onClick={handleOpenSheet}
          className="mt-0.5 flex items-center gap-1.5 py-2 pr-3 text-xs text-primary hover:text-primary-hover font-medium transition-colors"
        >
          <Wallet className="w-3 h-3" />
          {t('budget.set', language)}
        </button>
      ) : null}

      {/* Over-budget warning banner */}
      <AnimatePresence>
        {isOverBudget && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-2 overflow-hidden"
          >
            <div className="flex items-center gap-2 px-3 py-2 bg-red-50 dark:bg-red-500/10 rounded-xl border border-red-100 dark:border-red-500/20">
              <AlertTriangle className="w-4 h-4 text-red-500 flex-shrink-0" />
              <span className="text-xs text-red-700 dark:text-red-400 font-medium">
                {t('budget.exceeded_by', language).replace('{amount}', money(Math.abs(remaining)))}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Budget edit sheet */}
      <Drawer.Root open={canManage && showBudgetSheet} onOpenChange={setShowBudgetSheet}>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 bg-black/30 z-50" />
          <Drawer.Content className="fixed bottom-0 left-0 right-0 z-50 outline-none" aria-describedby={undefined}>
            <div className="bg-card rounded-t-2xl shadow-2xl pb-[env(safe-area-inset-bottom)]">
              <div className="flex justify-center pt-3 pb-1">
                <div className="w-10 h-1 rounded-full bg-muted-foreground/30" />
              </div>

              <Drawer.Title className="text-center text-lg font-bold text-foreground pb-2">
                {hasBudget ? t('budget.edit', language) : t('budget.set', language)}
              </Drawer.Title>

              <div className="px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
                <p className="text-sm text-muted-foreground text-center mb-5">
                  {t('budget.sheet_desc', language)}
                </p>

                <div className="relative mb-5">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-semibold text-muted-foreground">{currencySymbol}</span>
                  <input
                    type="number"
                    value={budgetInput}
                    onChange={e => setBudgetInput(e.target.value)}
                    placeholder="0"
                    aria-label={t('budget.label', language)}
                    min="0"
                    step="50"
                    className="w-full pl-10 pr-4 py-4 text-2xl font-bold text-center rounded-xl border border-border bg-input-background text-foreground focus:bg-card focus:border-primary focus:ring-2 focus:ring-primary/20 dark:focus:ring-primary/20 outline-none transition-all"
                    autoFocus
                  />
                </div>

                {/* Quick amounts */}
                <div className="flex flex-wrap gap-2 mb-5">
                  {[500, 1000, 2000, 3000, 5000].map(amount => (
                    <button
                      key={amount}
                      type="button"
                      onClick={() => setBudgetInput(String(amount))}
                      className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                        budgetInput === String(amount)
                          ? 'bg-primary/15 dark:bg-primary/20 text-primary ring-1 ring-primary/30'
                          : 'bg-muted text-muted-foreground hover:bg-muted/80'
                      }`}
                    >
                      {currencySymbol}{amount.toLocaleString()}
                    </button>
                  ))}
                </div>

                <button
                  onClick={handleSave}
                  disabled={saving || !budgetInput || parseFloat(budgetInput) <= 0}
                  className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary-hover disabled:opacity-60 flex items-center justify-center gap-2 shadow-lg shadow-primary/20 dark:shadow-primary/20 transition-all active:scale-[0.98] mb-2"
                >
                  <Check className="w-4 h-4" />
                  {saving ? t('items.saving', language) : t('budget.save', language)}
                </button>

                {hasBudget && (
                  <button
                    onClick={handleRemoveBudget}
                    disabled={saving}
                    className="w-full py-2.5 rounded-xl text-sm font-medium text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
                  >
                    {t('budget.remove', language)}
                  </button>
                )}
              </div>
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    </>
  );
}

/** Compact budget indicator for list cards on the home page */
export function BudgetIndicator({ list, className = '' }: { list: GroceryList; className?: string }) {
  const { currency } = useCurrency();
  const budget = list.budget;
  if (!budget || budget <= 0) return null;

  return (
    <span className={`text-[11px] text-muted-foreground flex whitespace-nowrap items-center gap-0.5 ${className}`}>
      <Wallet className="w-2.5 h-2.5" />
      {formatCurrency(budget, currency)}
    </span>
  );
}
