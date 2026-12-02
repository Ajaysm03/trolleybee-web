import React, { useState, useEffect, useCallback } from 'react';
import { Target, Pencil, Check, Loader2, Lock } from 'lucide-react';
import { Drawer } from 'vaul';
import { useData } from '../../lib/DataContext';
import { useAuth } from '../../lib/AuthContext';
import { useLanguage } from '../../lib/LanguageContext';
import { apiFetch } from '../../lib/api';
import { t } from '../../lib/i18n';
import { toast } from 'sonner';
import { motion } from 'motion/react';
import type { SupportedLanguage } from '../../lib/types';
import { useCurrency } from '../../lib/currencyContext';
import { useBudgetGoal } from '../analytics/BudgetAlertProvider';

interface FamilyBudgetGoalProps {
  compact?: boolean;
  thisMonthSpent?: number;
}

export function FamilyBudgetGoal({ compact = false, thisMonthSpent = 0 }: FamilyBudgetGoalProps) {
  const { user } = useAuth();
  const { family } = useData();
  const { language } = useLanguage();
  const { currency, currencySymbol } = useCurrency();
  const { setFamilyBudget: shareFamilyBudget } = useBudgetGoal();
  const [monthlyBudget, setMonthlyBudget] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [showSheet, setShowSheet] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');
  const [saving, setSaving] = useState(false);

  const isAdmin = user?.role === 'admin';

  useEffect(() => {
    const familyId = family?.id;
    setMonthlyBudget(null);
    if (!familyId) { setLoading(false); return; }
    let cancelled = false; // ignore a late answer after switching family
    setLoading(true);
    apiFetch(`/family/${familyId}/monthly-budget`)
      .then((data) => {
        if (cancelled) return;
        const amount = Number(data?.amount);
        setMonthlyBudget(amount > 0 ? amount : null);
      })
      .catch((err) => console.error('Load family monthly budget error:', err))
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [family?.id]);

  const handleOpenSheet = () => {
    if (!isAdmin) {
      toast.error(t('budget.admin_only', language));
      return;
    }
    setBudgetInput(monthlyBudget ? String(monthlyBudget) : '');
    setShowSheet(true);
  };

  const handleSave = async () => {
    if (!family?.id || !user?.id) return;
    setSaving(true);
    try {
      const val = parseFloat(budgetInput);
      const data = await apiFetch(`/family/${family.id}/monthly-budget`, {
        method: 'PUT',
        body: JSON.stringify({ amount: val > 0 ? val : null, userId: user.id }),
      });
      const saved = Number(data?.amount);
      const amount = saved > 0 ? saved : (val > 0 ? val : null);
      setMonthlyBudget(amount);
      shareFamilyBudget(amount); // update alerts + analytics immediately
      setShowSheet(false);
      toast.success(t('budget.monthly_goal_saved', language));
    } catch (err: any) {
      toast.error(err.message || 'Failed to save budget goal');
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    if (!family?.id || !user?.id) return;
    setSaving(true);
    try {
      await apiFetch(`/family/${family.id}/monthly-budget`, {
        method: 'PUT',
        body: JSON.stringify({ amount: null, userId: user.id }),
      });
      setMonthlyBudget(null);
      shareFamilyBudget(null);
      setShowSheet(false);
      toast.success(t('budget.monthly_goal_removed', language));
    } catch (err: any) {
      toast.error(err.message || 'Failed to remove budget goal');
    } finally {
      setSaving(false);
    }
  };

  const hasBudget = monthlyBudget != null && monthlyBudget > 0;
  const percentage = hasBudget ? Math.round((thisMonthSpent / monthlyBudget!) * 100) : 0;
  const isOver = hasBudget && thisMonthSpent > monthlyBudget!;
  const isNear = hasBudget && !isOver && percentage >= 80;

  const fmt = (n: number) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n || 0);

  if (loading) return null;

  // Compact mode for Settings page
  if (compact) {
    return (
      <>
        <button
          onClick={handleOpenSheet}
          className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-muted/50 transition-colors"
        >
          <div className="w-9 h-9 rounded-xl bg-amber-500/10 flex items-center justify-center flex-shrink-0">
            <Target className="w-5 h-5 text-amber-500" />
          </div>
          <div className="flex-1 text-left min-w-0">
            <p className="text-sm font-medium text-foreground">
              {t('budget.family_monthly', language)}
            </p>
            <p className="text-xs text-muted-foreground">
              {hasBudget
                ? `${fmt(monthlyBudget!)} / ${t('analytics.this_month', language).toLowerCase()}`
                : t('budget.family_monthly_desc', language)
              }
            </p>
          </div>
          {isAdmin ? (
            <Pencil className="w-4 h-4 text-muted-foreground flex-shrink-0" />
          ) : (
            <Lock className="w-4 h-4 text-muted-foreground flex-shrink-0" />
          )}
        </button>

        <BudgetGoalSheet
          open={showSheet}
          onOpenChange={setShowSheet}
          language={language}
          hasBudget={hasBudget}
          budgetInput={budgetInput}
          setBudgetInput={setBudgetInput}
          currencySymbol={currencySymbol}
          saving={saving}
          onSave={handleSave}
          onRemove={handleRemove}
        />
      </>
    );
  }

  // Full card mode for Analytics page
  return (
    <>
      <div className="bg-card rounded-2xl p-5 shadow-sm border border-border mb-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-amber-500/10 flex items-center justify-center">
              <Target className="w-4 h-4 text-amber-500" />
            </div>
            <h3 className="font-semibold text-foreground">
              {t('budget.family_monthly', language)}
            </h3>
          </div>
          {isAdmin && (
            <button
              onClick={handleOpenSheet}
              className="text-xs text-primary font-semibold hover:text-primary-hover transition-colors flex items-center gap-1"
            >
              <Pencil className="w-3 h-3" />
              {hasBudget ? t('budget.edit_monthly_goal', language) : t('budget.set_monthly_goal', language)}
            </button>
          )}
        </div>

        {hasBudget ? (
          <>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-sm font-medium text-foreground">
                {fmt(thisMonthSpent)}
                <span className="text-muted-foreground font-normal">
                  {' '}/ {fmt(monthlyBudget!)}
                </span>
              </span>
              <span className={`text-sm font-bold ${
                isOver ? 'text-red-500' : isNear ? 'text-amber-500' : 'text-green-600 dark:text-green-400'
              }`}>
                {percentage}%
              </span>
            </div>
            <div className="h-3 bg-muted rounded-full overflow-hidden mb-3">
              <motion.div
                className={`h-full rounded-full bg-gradient-to-r ${
                  isOver
                    ? 'from-red-400 to-red-500'
                    : isNear
                      ? 'from-amber-400 to-amber-500'
                      : 'from-green-400 to-emerald-500'
                }`}
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(percentage, 100)}%` }}
                transition={{ duration: 0.8, ease: 'easeOut' }}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="text-center p-2.5 bg-muted/50 rounded-xl">
                <p className="text-xs text-muted-foreground">{t('budget.this_month_spending', language)}</p>
                <p className={`text-sm font-bold ${isOver ? 'text-red-500' : 'text-foreground'}`}>
                  {fmt(thisMonthSpent)}
                </p>
              </div>
              <div className="text-center p-2.5 bg-muted/50 rounded-xl">
                <p className="text-xs text-muted-foreground">{isOver ? 'Over budget' : t('analytics.remaining', language)}</p>
                <p className={`text-sm font-bold ${isOver ? 'text-red-500' : 'text-green-600 dark:text-green-400'}`}>
                  {isOver
                    ? `Over by ${fmt(thisMonthSpent - monthlyBudget!)}`
                    : fmt(monthlyBudget! - thisMonthSpent)}
                </p>
              </div>
            </div>
          </>
        ) : (
          <div className="text-center py-4">
            <p className="text-sm text-muted-foreground mb-3">
              {t('budget.family_monthly_desc', language)}
            </p>
            {isAdmin ? (
              <button
                onClick={handleOpenSheet}
                className="px-4 py-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 font-semibold text-sm hover:bg-amber-500/20 transition-colors"
              >
                {t('budget.set_monthly_goal', language)}
              </button>
            ) : (
              <p className="text-xs text-muted-foreground flex items-center justify-center gap-1">
                <Lock className="w-3 h-3" />
                {t('budget.admin_only', language)}
              </p>
            )}
          </div>
        )}
      </div>

      <BudgetGoalSheet
        open={showSheet}
        onOpenChange={setShowSheet}
        language={language}
        hasBudget={hasBudget}
        budgetInput={budgetInput}
        setBudgetInput={setBudgetInput}
        currencySymbol={currencySymbol}
        saving={saving}
        onSave={handleSave}
        onRemove={handleRemove}
      />
    </>
  );
}

// Reusable sheet for setting budget goal
function BudgetGoalSheet({
  open,
  onOpenChange,
  language,
  hasBudget,
  budgetInput,
  setBudgetInput,
  currencySymbol,
  saving,
  onSave,
  onRemove,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  language: SupportedLanguage;
  hasBudget: boolean;
  budgetInput: string;
  setBudgetInput: (v: string) => void;
  currencySymbol: string;
  saving: boolean;
  onSave: () => void;
  onRemove: () => void;
}) {
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 bg-black/30 z-50" />
        <Drawer.Content className="fixed bottom-0 left-0 right-0 z-50 outline-none" aria-describedby={undefined}>
          <div className="bg-card rounded-t-2xl shadow-2xl pb-[env(safe-area-inset-bottom)]">
            <div className="flex justify-center pt-3 pb-1">
              <div className="w-10 h-1 rounded-full bg-muted-foreground/30" />
            </div>

            <Drawer.Title className="text-center text-lg font-bold text-foreground pb-2">
              {hasBudget ? t('budget.edit_monthly_goal', language) : t('budget.set_monthly_goal', language)}
            </Drawer.Title>

            <div className="px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
              <p className="text-sm text-muted-foreground text-center mb-5">
                {t('budget.family_monthly_desc', language)}
              </p>

              <div className="relative mb-5">
                <label htmlFor="family-monthly-budget-input" className="sr-only">
                  {t('budget.family_monthly', language)} ({currencySymbol})
                </label>
                <span aria-hidden="true" className="absolute left-4 top-1/2 -translate-y-1/2 text-lg font-semibold text-muted-foreground">
                  {currencySymbol}
                </span>
                <input
                  id="family-monthly-budget-input"
                  type="number"
                  inputMode="decimal"
                  value={budgetInput}
                  onChange={(e) => setBudgetInput(e.target.value)}
                  placeholder="0"
                  min="0"
                  step="500"
                  className="w-full pl-10 pr-4 py-4 text-2xl font-bold text-center rounded-xl border border-border bg-input-background text-foreground focus:bg-card focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                  autoFocus
                />
              </div>

              {/* Quick amounts */}
              <div className="flex flex-wrap gap-2 mb-5">
                {[5000, 10000, 15000, 20000, 30000, 50000].map((amount) => (
                  <button
                    key={amount}
                    type="button"
                    onClick={() => setBudgetInput(String(amount))}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                      budgetInput === String(amount)
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 ring-1 ring-amber-500/30'
                        : 'bg-muted text-muted-foreground hover:bg-muted/80'
                    }`}
                  >
                    {currencySymbol}{amount.toLocaleString('en-IN')}
                  </button>
                ))}
              </div>

              <button
                onClick={onSave}
                disabled={saving || !budgetInput || parseFloat(budgetInput) <= 0}
                className="w-full py-3 rounded-xl bg-amber-500 text-white font-semibold text-sm hover:bg-amber-600 disabled:opacity-60 flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 transition-all active:scale-[0.98] mb-2"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                {saving ? t('common.loading', language) : t('common.save', language)}
              </button>

              {hasBudget && (
                <button
                  onClick={onRemove}
                  disabled={saving}
                  className="w-full py-2.5 rounded-xl text-sm font-medium text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
                >
                  {t('budget.remove_monthly_goal', language)}
                </button>
              )}
            </div>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}