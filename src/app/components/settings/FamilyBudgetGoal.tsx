import React, { useState, useEffect, useCallback } from 'react';
import { Target, Pencil, Check, Loader2, Lock, ChevronRight, X } from 'lucide-react';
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

  // Compact mode for the Settings page: one row in the preferences card
  // (label on the left, amount + chevron on the right), as in the design.
  if (compact) {
    return (
      <>
        <button
          type="button"
          onClick={handleOpenSheet}
          className="w-full min-h-[58px] py-2 flex items-center justify-between gap-3 text-left border-b border-foreground/[0.07] dark:border-white/10"
        >
          <span className="min-w-0">
            <span className="block text-base text-foreground">{t('budget.family_monthly', language)}</span>
            {!hasBudget && !loading && (
              <span className="block text-xs text-muted-foreground">{t('budget.family_monthly_desc', language)}</span>
            )}
          </span>
          <span className="flex items-center gap-1.5 text-[15px] text-muted-foreground shrink-0">
            {loading ? '…' : hasBudget ? fmt(monthlyBudget!) : '—'}
            {isAdmin ? (
              <ChevronRight className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
            ) : (
              <Lock className="w-3.5 h-3.5" aria-label={t('budget.admin_only', language)} />
            )}
          </span>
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

  if (loading) return null;

  // Full card mode for Analytics page
  return (
    <>
      <div className="glass rounded-[28px] p-[18px] mb-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-full bg-[#DCF24A] flex items-center justify-center">
              <Target className="w-4 h-4 text-[#1C1C1E]" />
            </div>
            <h3 className="card-title text-foreground">
              {t('budget.family_monthly', language)}
            </h3>
          </div>
          {isAdmin && (
            <button
              onClick={handleOpenSheet}
              className="text-xs text-foreground font-semibold h-8 px-3 rounded-full glass-tile bg-[var(--glass-tile)] hover:bg-[var(--glass-strong)] transition-colors flex items-center gap-1"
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
              <span className={`font-display text-lg ${
                isOver ? 'text-destructive' : isNear ? 'text-warning' : 'text-success'
              }`}>
                {percentage}%
              </span>
            </div>
            <div className="h-3 bg-foreground/10 rounded-full overflow-hidden mb-3">
              <motion.div
                className={`h-full rounded-full bg-gradient-to-r ${
                  isOver
                    ? 'from-destructive to-destructive'
                    : isNear
                      ? 'from-warning to-warning'
                      : 'from-[#DCF24A] to-[#DCF24A]'
                }`}
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(percentage, 100)}%` }}
                transition={{ duration: 0.8, ease: 'easeOut' }}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="text-center p-2.5 glass-tile bg-[var(--glass-tile)] rounded-[18px]">
                <p className="text-xs text-muted-foreground">{t('budget.this_month_spending', language)}</p>
                <p className={`font-display text-base ${isOver ? 'text-destructive' : 'text-foreground'}`}>
                  {fmt(thisMonthSpent)}
                </p>
              </div>
              <div className="text-center p-2.5 glass-tile bg-[var(--glass-tile)] rounded-[18px]">
                <p className="text-xs text-muted-foreground">{isOver ? 'Over budget' : t('analytics.remaining', language)}</p>
                <p className={`font-display text-base ${isOver ? 'text-destructive' : 'text-success'}`}>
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
                className="h-10 px-5 rounded-full bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary-hover transition-colors"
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
        <Drawer.Overlay className="fixed inset-0 z-50 bg-[rgba(60,40,48,0.16)] dark:bg-black/40" />
        <Drawer.Content className="fixed bottom-0 left-0 right-0 z-50 outline-none sm:max-w-lg sm:mx-auto" aria-describedby={undefined}>
          <div
            className="rounded-t-[36px] border border-[var(--glass-border)] pt-2.5 px-5 pb-[max(2.125rem,calc(env(safe-area-inset-bottom)+1rem))] flex flex-col gap-[18px]"
            style={{
              background: 'var(--glass-strong)',
              backdropFilter: 'blur(40px) saturate(1.3)',
              WebkitBackdropFilter: 'blur(40px) saturate(1.3)',
              boxShadow: '0 -20px 60px rgba(120,70,80,0.14)',
            }}
          >
            <div aria-hidden="true" className="self-center w-11 h-[5px] rounded-full bg-foreground/20" />

            <div className="flex items-center justify-between gap-3">
              <Drawer.Title className="m-0 text-[30px] font-light tracking-[-0.02em] text-foreground leading-tight">
                {hasBudget ? t('budget.edit_monthly_goal', language) : t('budget.set_monthly_goal', language)}
              </Drawer.Title>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label={t('common.close', language)}
                className="shrink-0 w-11 h-11 rounded-full glass-tile bg-[var(--glass-tile)] text-foreground flex items-center justify-center"
              >
                <X className="w-[18px] h-[18px]" strokeWidth={2.2} />
              </button>
            </div>

            <p className="m-0 -mt-2 text-sm text-muted-foreground">
              {t('budget.family_monthly_desc', language)}
            </p>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="family-monthly-budget-input" className="section-label pl-1.5">
                {t('budget.family_monthly', language)} ({currencySymbol})
              </label>
              <div className="relative">
                <span aria-hidden="true" className="absolute left-5 top-1/2 -translate-y-1/2 text-lg font-semibold text-muted-foreground">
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
                  className="w-full h-14 pl-10 pr-5 text-2xl font-medium tabular-nums rounded-full border border-[var(--glass-border)] bg-[var(--glass-strong)] text-foreground shadow-[0_8px_20px_rgba(120,70,80,0.08)] focus:ring-2 focus:ring-ring/30 outline-none transition-all"
                  autoFocus
                />
              </div>
            </div>

            {/* Quick amounts */}
            <div className="flex flex-wrap gap-2">
              {[5000, 10000, 15000, 20000, 30000, 50000].map((amount) => (
                <button
                  key={amount}
                  type="button"
                  onClick={() => setBudgetInput(String(amount))}
                  className={`px-4 h-11 rounded-full text-sm font-medium transition-all ${
                    budgetInput === String(amount)
                      ? 'bg-[#DCF24A] text-[#1C1C1E]'
                      : 'glass-tile bg-[var(--glass-tile)] text-foreground hover:bg-[var(--glass-strong)]'
                  }`}
                >
                  {currencySymbol}{amount.toLocaleString('en-IN')}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={onSave}
                disabled={saving || !budgetInput || parseFloat(budgetInput) <= 0}
                className="w-full h-14 pl-[22px] pr-1.5 rounded-full bg-[#1C1C1E] text-white text-base font-medium flex items-center justify-between disabled:opacity-60 transition-transform active:scale-[0.98] dark:ring-1 dark:ring-white/10"
              >
                {saving ? t('common.loading', language) : t('common.save', language)}
                <span className="w-11 h-11 rounded-full bg-[#DCF24A] text-[#1C1C1E] flex items-center justify-center">
                  {saving ? <Loader2 className="w-[18px] h-[18px] animate-spin" /> : <Check className="w-[18px] h-[18px]" strokeWidth={2.4} />}
                </span>
              </button>

              {hasBudget && (
                <button
                  type="button"
                  onClick={onRemove}
                  disabled={saving}
                  className="w-full h-12 rounded-full text-[15px] font-medium text-destructive hover:bg-destructive/10 transition-colors"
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