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
      {/* Budget chip (design: "₹2,140 of ₹3,000" next to the progress chip) */}
      {hasBudget ? (
        (() => {
          const status = isOverBudget
            ? t('budget.over_by', language).replace('{amount}', money(Math.abs(remaining)))
            : t('budget.remaining', language).replace('{amount}', money(remaining));
          const detail = `${status} · ${t('budget.spent_of_estimated', language)
            .replace('{spent}', money(spent))
            .replace('{estimated}', money(estimated))}`;
          const chipClass = `h-[26px] px-2.5 rounded-full flex items-center gap-1 text-xs font-medium whitespace-nowrap transition-colors ${
            isOverBudget
              ? 'bg-destructive/15 text-destructive'
              : isNearBudget
                ? 'bg-white/60 dark:bg-white/10 text-warning'
                : 'bg-white/60 dark:bg-white/10 text-foreground'
          }`;
          const content = (
            <>
              {isOverBudget ? <AlertTriangle className="w-3 h-3" aria-hidden="true" /> : <Wallet className="w-3 h-3 opacity-60" aria-hidden="true" />}
              <span>{money(estimated)} {t('budget.of_budget', language).replace('{amount}', money(budget!))}</span>
              <span className="sr-only">, {detail}</span>
              {canManage && <Pencil className="w-2.5 h-2.5 opacity-50" aria-hidden="true" />}
            </>
          );
          return canManage ? (
            <button onClick={handleOpenSheet} title={detail} className={`${chipClass} hover:bg-white/80`}>
              {content}
            </button>
          ) : (
            <span title={detail} className={chipClass}>{content}</span>
          );
        })()
      ) : canManage ? (
        <button
          onClick={handleOpenSheet}
          className="h-[26px] px-2.5 rounded-full flex items-center gap-1 text-xs font-medium bg-white/60 dark:bg-white/10 text-foreground hover:bg-white/80 transition-colors"
        >
          <Wallet className="w-3 h-3" aria-hidden="true" />
          {t('budget.set', language)}
        </button>
      ) : null}

      {/* Budget edit sheet */}
      <Drawer.Root open={canManage && showBudgetSheet} onOpenChange={setShowBudgetSheet}>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 bg-black/30 backdrop-blur-sm z-50" />
          <Drawer.Content className="fixed bottom-0 left-0 right-0 z-50 outline-none" aria-describedby={undefined}>
            <div className="glass-strong rounded-t-[28px] shadow-2xl pb-[env(safe-area-inset-bottom)]">
              <div className="flex justify-center pt-3 pb-1">
                <div className="w-10 h-1 rounded-full bg-muted-foreground/30" />
              </div>

              <Drawer.Title className="text-center font-display text-2xl text-foreground pb-2">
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
                    className="w-full pl-10 pr-4 py-4 font-display text-3xl text-center rounded-full border border-[var(--glass-border)] bg-[var(--glass-tile)] text-foreground focus:ring-2 focus:ring-highlight outline-none transition-all"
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
                      className={`px-3.5 py-1.5 rounded-full text-sm font-medium transition-all ${
                        budgetInput === String(amount)
                          ? 'bg-highlight text-highlight-foreground'
                          : 'glass-tile bg-[var(--glass-tile)] text-foreground/80 hover:text-foreground'
                      }`}
                    >
                      {currencySymbol}{amount.toLocaleString()}
                    </button>
                  ))}
                </div>

                <button
                  onClick={handleSave}
                  disabled={saving || !budgetInput || parseFloat(budgetInput) <= 0}
                  className="w-full py-3.5 rounded-full bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 disabled:opacity-60 flex items-center justify-center gap-2 shadow-lg transition-all active:scale-[0.98] mb-2"
                >
                  <Check className="w-4 h-4" />
                  {saving ? t('items.saving', language) : t('budget.save', language)}
                </button>

                {hasBudget && (
                  <button
                    onClick={handleRemoveBudget}
                    disabled={saving}
                    className="w-full py-2.5 rounded-full text-sm font-medium text-destructive hover:bg-destructive/10 transition-colors"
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

/** Over-budget warning shown under the list header (pairs with the budget chip). */
export function BudgetOverBanner({ list, estimatedTotal, language }: { list: GroceryList; estimatedTotal: number | null; language: SupportedLanguage }) {
  const { currency } = useCurrency();
  const budget = list.budget;
  const estimated = estimatedTotal ?? 0;
  const isOver = budget != null && budget > 0 && estimated > budget;
  return (
    <AnimatePresence>
      {isOver && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          className="overflow-hidden"
        >
          <div className="flex items-center gap-2 px-4 py-2.5 bg-destructive/10 rounded-[22px] border border-destructive/25">
            <AlertTriangle className="w-4 h-4 text-destructive flex-shrink-0" />
            <span className="text-[13px] text-destructive font-medium">
              {t('budget.exceeded_by', language).replace('{amount}', formatCurrency(Math.abs(budget! - estimated), currency))}
            </span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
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
