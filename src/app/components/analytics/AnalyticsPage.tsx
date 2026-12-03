import React, { useEffect, useMemo, useRef } from 'react';
import {
  TrendingUp, ShoppingBag, List, Wallet, Target, PieChart as PieChartIcon,
} from 'lucide-react';
import { useData } from '../../lib/DataContext';
import { useLanguage } from '../../lib/LanguageContext';
import { t } from '../../lib/i18n';
import type { GroceryItem, ItemCategory } from '../../lib/types';
import { GlassArt, GlassTile, CATEGORY_ART, artForItem, type GlassArtKey } from '../glass/GlassArt';
import { getLocalizedItemName } from '../../lib/i18n';
import { motion } from 'motion/react';
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, LabelList,
} from 'recharts';
import { FamilyBudgetGoal } from '../settings/FamilyBudgetGoal';
import { BudgetReportExport } from './BudgetReportExport';
import { useBudgetGoal } from './BudgetAlertProvider';
import { useAuth } from '../../lib/AuthContext';
import { useCurrency } from '../../lib/currencyContext';
import { localMonthKey, purchaseMonth, itemSpend, monthLabel, round2 } from './budgetMath';

const tooltipStyle = {
  borderRadius: '16px', border: '1px solid var(--glass-border)',
  backgroundColor: 'var(--glass-solid)', color: 'var(--foreground)', fontSize: '12px',
  boxShadow: 'var(--glass-shadow)',
};

/** Orchard Glass chart palette. "Ink" uses --foreground so it flips light in dark mode. */
const INK = 'var(--foreground)';
const LIME = '#DCF24A';
const APRICOT = '#F7BE8A';
const BLUSH = '#F2B6C6';
const SAGE = '#CFE2B0';

const CATEGORY_COLORS: Record<string, string> = {
  dairy: INK,
  grains: LIME,
  vegetables: SAGE,
  fruits: BLUSH,
  meat: APRICOT,
  seafood: INK,
  beverages: LIME,
  snacks: APRICOT,
  spices: BLUSH,
  bakery: SAGE,
  frozen: INK,
  household: LIME,
  personal_care: BLUSH,
  baby: APRICOT,
  other: SAGE,
};

/** Shared Orchard Glass card shell for each analytics section. */
const SECTION_CARD = 'glass rounded-[28px] p-5 mb-6';

/**
 * Custom Y-axis tick for the Top Items chart.
 * Renders a single line: rank + glass item art + name (truncated with …),
 * laid out inside the axis width so long grocery names never wrap or overlap.
 */
function TopItemTick({ x, y, payload, data }: any) {
  const idx: number = payload?.index ?? 0;
  const item = (data && data[idx]) || {};
  const art: GlassArtKey = item.art ?? 'box';
  const name: string = payload?.value ?? '';
  const MAX = 15;
  const shown = name.length > MAX ? name.slice(0, MAX - 1).trimEnd() + '…' : name;
  const left = x - 160;
  return (
    <g>
      <text x={left} y={y} dy={4} textAnchor="start" style={{ fontSize: 12, fontWeight: 600, fill: 'var(--muted-foreground)' }}>
        {idx + 1}
      </text>
      <g transform={`translate(${left + 16}, ${y - 11})`}>
        <GlassArt art={art} size={22} />
      </g>
      <text x={left + 44} y={y} dy={4} textAnchor="start" style={{ fontSize: 12, fill: 'var(--foreground)' }}>
        {shown}
      </text>
    </g>
  );
}

export function AnalyticsPage() {
  const { lists, items, loadItems, family } = useData();
  const { user } = useAuth();
  const { language } = useLanguage();
  const { currency, currencySymbol } = useCurrency();
  const { familyBudget } = useBudgetGoal();
  const familyId = user?.family_group_id ?? null;
  const loadedRef = useRef<Set<string>>(new Set());

  // Only the CURRENT family's lists (never another family's leftovers)
  const familyLists = useMemo(
    () => lists.filter(l => !familyId || !l.family_group_id || l.family_group_id === familyId),
    [lists, familyId],
  );

  // New family → allow its lists to be loaded
  useEffect(() => { loadedRef.current = new Set(); }, [familyId]);

  useEffect(() => {
    familyLists.forEach(list => {
      if (!items[list.id] && !loadedRef.current.has(list.id)) {
        loadedRef.current.add(list.id);
        loadItems(list.id);
      }
    });
  }, [familyLists, items, loadItems]);

  const analytics = useMemo(() => {
    // Items of the current family's lists only. Spend = sum of price (line totals).
    const allItems: GroceryItem[] = [];
    for (const list of familyLists) allItems.push(...(items[list.id] || []));

    const purchasedItems = allItems.filter(i => i.is_purchased);
    const totalSpent = purchasedItems.reduce((sum, i) => sum + itemSpend(i), 0);

    // Monthly spending aggregation (local months)
    const monthlyMap: Record<string, number> = {};
    for (const item of purchasedItems) {
      const month = purchaseMonth(item);
      const spend = itemSpend(item);
      if (month && spend > 0) {
        monthlyMap[month] = (monthlyMap[month] || 0) + spend;
      }
    }
    const monthlySpend = Object.entries(monthlyMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, amount]) => ({
        month: monthLabel(month),
        amount: round2(amount),
      }));

    // Most purchased items (track category for an emoji + the raw name for tooltips)
    const freq: Record<string, number> = {};
    const catByName: Record<string, ItemCategory> = {};
    for (const item of purchasedItems) {
      const name = item.canonical_name || item.display_name;
      freq[name] = (freq[name] || 0) + 1;
      if (!catByName[name]) catByName[name] = item.category;
    }
    const topItems = Object.entries(freq)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 10)
      .map(([name, count]) => ({
        name: getLocalizedItemName(name, language),
        count,
        art: artForItem(name, catByName[name]),
      }));

    // Average spend per item
    const avgSpend = purchasedItems.length > 0
      ? Math.round((totalSpent / purchasedItems.length) * 100) / 100
      : 0;

    // ── Budget tracking ────────────────────────────────
    // Per-list budget data
    const listsWithBudget = familyLists.filter(l => l.budget && l.budget > 0);
    const totalBudget = listsWithBudget.reduce((s, l) => s + (l.budget || 0), 0);
    let overBudgetCount = 0;
    let totalSavings = 0;

    const listBudgetData = listsWithBudget.map(list => {
      const listItems = items[list.id] || [];
      const purchased = listItems.filter(i => i.is_purchased);
      const spent = purchased.reduce((sum, i) => sum + itemSpend(i), 0);
      const remaining = (list.budget || 0) - spent;
      const percentage = list.budget! > 0 ? Math.round((spent / list.budget!) * 100) : 0;
      const isOver = spent > (list.budget || 0);
      if (isOver) overBudgetCount++;
      if (remaining > 0) totalSavings += remaining;
      return {
        id: list.id,
        name: list.name,
        icon: list.icon,
        budget: list.budget || 0,
        spent: Math.round(spent * 100) / 100,
        remaining: Math.round(remaining * 100) / 100,
        percentage,
        isOver,
      };
    });

    const overallBudgetPercentage = totalBudget > 0
      ? Math.round((listBudgetData.reduce((s, l) => s + l.spent, 0) / totalBudget) * 100)
      : 0;

    // ── Category breakdown ────────────────────────────
    const categoryMap: Record<string, number> = {};
    for (const item of purchasedItems) {
      const cat = item.category || 'other';
      categoryMap[cat] = (categoryMap[cat] || 0) + itemSpend(item);
    }
    const categoryBreakdown = Object.entries(categoryMap)
      .filter(([, v]) => v > 0)
      .sort(([, a], [, b]) => b - a)
      .map(([cat, amount]) => ({
        name: cat,
        displayName: `${cat.charAt(0).toUpperCase() + cat.slice(1).replace('_', ' ')}`,
        art: (CATEGORY_ART[cat as ItemCategory] ?? 'box') as GlassArtKey,
        value: Math.round(amount * 100) / 100,
        color: CATEGORY_COLORS[cat] || SAGE,
      }));

    // ── This month spending (for family budget goal) ─
    // Local calendar month; archived lists are included (they're in familyLists)
    const currentMonth = localMonthKey();
    const thisMonthSpent = purchasedItems.reduce((sum, item) => (
      purchaseMonth(item) === currentMonth ? sum + itemSpend(item) : sum
    ), 0);

    // ── Budget vs Actual bar chart data ──
    const budgetVsActual = listBudgetData.slice(0, 8).map(l => ({
      name: l.name.length > 10 ? l.name.substring(0, 10) + '...' : l.name,
      budget: l.budget,
      spent: l.spent,
    }));

    return {
      totalSpent,
      totalBought: purchasedItems.length,
      totalLists: familyLists.length,
      archivedLists: familyLists.filter(l => l.is_archived).length,
      activeLists: familyLists.filter(l => !l.is_archived).length,
      monthlySpend,
      topItems,
      avgSpend,
      // Budget
      totalBudget,
      overBudgetCount,
      totalSavings: Math.round(totalSavings * 100) / 100,
      overallBudgetPercentage,
      listBudgetData,
      budgetVsActual,
      // Category
      categoryBreakdown,
      // This month
      thisMonthSpent: Math.round(thisMonthSpent * 100) / 100,
      purchasedItems,
    };
  }, [items, familyLists, language]);

  // Amount with the family's currency symbol, no decimals (e.g. "₹1,250")
  const money = (n: number) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(Number(n) || 0);

  const StatCard = ({ icon, label, value, color, sub }: {
    icon: React.ReactNode; label: string; value: string; color: string; sub?: React.ReactNode;
  }) => (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="glass rounded-[28px] p-4"
    >
      {/* Narrow phones: icon above the text so labels aren't cut off; side by side from 420px */}
      <div className="flex flex-col items-start gap-2 min-[420px]:flex-row min-[420px]:items-center min-[420px]:gap-3">
        <div className={`w-9 h-9 min-[420px]:w-10 min-[420px]:h-10 flex-shrink-0 rounded-full flex items-center justify-center ${color}`}>{icon}</div>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground leading-tight line-clamp-2">{label}</p>
          <p className="font-display text-2xl leading-tight text-foreground break-words">{value}</p>
          {sub}
        </div>
      </div>
    </motion.div>
  );

  const CustomPieLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent, index }: any) => {
    if (percent < 0.05) return null;
    const RADIAN = Math.PI / 180;
    const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
    const x = cx + radius * Math.cos(-midAngle * RADIAN);
    const y = cy + radius * Math.sin(-midAngle * RADIAN);
    return (
      <text x={x} y={y} fill={analytics.categoryBreakdown[index]?.color === INK ? 'var(--background)' : '#1C1C1E'} textAnchor="middle" dominantBaseline="central" fontSize={11} fontWeight={600}>
        {`${(percent * 100).toFixed(0)}%`}
      </text>
    );
  };

  return (
    <div className="p-4 max-w-3xl mx-auto">
      <h1 className="font-display text-4xl text-foreground mb-6">{t('analytics.title', language)}</h1>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-3 mb-8">
        <StatCard
          icon={<Wallet className="w-5 h-5 text-[#1C1C1E]" />}
          label={t('analytics.total_spent', language)}
          value={money(analytics.totalSpent)}
          color="bg-highlight"
        />
        <StatCard
          icon={<ShoppingBag className="w-5 h-5 text-foreground" />}
          label={t('analytics.items_bought', language)}
          value={String(analytics.totalBought)}
          color="glass-tile bg-[var(--glass-tile)]"
        />
        <StatCard
          icon={<List className="w-5 h-5 text-foreground" />}
          label={t('analytics.lists_completed', language)}
          value={String(analytics.archivedLists)}
          color="glass-tile bg-[var(--glass-tile)]"
        />
        <StatCard
          icon={<TrendingUp className="w-5 h-5 text-background" />}
          label={t('analytics.active_lists', language)}
          value={String(analytics.activeLists)}
          color="bg-foreground"
        />
      </div>

      {/* ═══════ Family Monthly Budget Goal ═══════ */}
      <FamilyBudgetGoal thisMonthSpent={analytics.thisMonthSpent} />

      {/* ═══════ Budget vs Actual ═══════ */}
      {analytics.budgetVsActual.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className={SECTION_CARD}
        >
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-foreground" />
              <h3 className="font-display text-xl text-foreground">{t('analytics.budget_vs_actual', language)}</h3>
            </div>
            {analytics.listBudgetData.length > 0 && (
              <BudgetReportExport
                language={language}
                familyName={family?.name || 'Family'}
                totalBudget={analytics.totalBudget}
                totalSpent={analytics.listBudgetData.reduce((s, l) => s + l.spent, 0)}
                overallPercentage={analytics.overallBudgetPercentage}
                overBudgetCount={analytics.overBudgetCount}
                totalSavings={analytics.totalSavings}
                listBreakdowns={analytics.listBudgetData}
                thisMonthSpent={analytics.thisMonthSpent}
                familyMonthlyBudget={familyBudget}
              />
            )}
          </div>

          {/* Overall budget bar */}
          <div className="mb-4">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs text-muted-foreground">{t('analytics.budget_used', language)}</span>
              <span className={`text-xs font-bold ${
                analytics.overallBudgetPercentage > 100 ? 'text-destructive'
                  : analytics.overallBudgetPercentage > 80 ? 'text-warning'
                    : 'text-success'
              }`}>
                {analytics.overallBudgetPercentage}%
              </span>
            </div>
            <div className="h-2.5 bg-foreground/10 rounded-full overflow-hidden">
              <motion.div
                className={`h-full rounded-full ${
                  analytics.overallBudgetPercentage > 100 ? 'bg-destructive'
                    : analytics.overallBudgetPercentage > 80 ? 'bg-warning'
                      : 'bg-highlight'
                }`}
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(analytics.overallBudgetPercentage, 100)}%` }}
                transition={{ duration: 0.8, ease: 'easeOut' }}
              />
            </div>
            <div className="flex justify-between mt-1">
              <span className="text-[10px] text-muted-foreground">
                {money(analytics.listBudgetData.reduce((s, l) => s + l.spent, 0))} {t('analytics.spent', language).toLowerCase()}
              </span>
              <span className="text-[10px] text-muted-foreground">
                {money(analytics.totalBudget)} {t('analytics.budget', language).toLowerCase()}
              </span>
            </div>
          </div>

          {/* Bar chart */}
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.budgetVsActual} barGap={2}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} stroke="var(--muted-foreground)" />
                <YAxis tick={{ fontSize: 10 }} stroke="var(--muted-foreground)" tickFormatter={v => `${currencySymbol}${v}`} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value: number, name: string) => [
                    money(value),
                    name === 'budget' ? t('analytics.budget', language) : t('analytics.spent', language),
                  ]}
                />
                <Legend
                  formatter={(value: string) =>
                    value === 'budget' ? t('analytics.budget', language) : t('analytics.spent', language)
                  }
                />
                <Bar dataKey="budget" fill={LIME} radius={[8, 8, 0, 0]} />
                <Bar dataKey="spent" fill={INK} radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Per-list breakdown */}
          {analytics.listBudgetData.length > 0 && (
            <div className="mt-4 space-y-2.5">
              <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                {t('analytics.budget_utilization', language)}
              </h4>
              {analytics.listBudgetData.map((list) => (
                <div key={list.id} className="flex items-center gap-3">
                  <span className="w-8 h-8 rounded-full glass-tile bg-[var(--glass-tile)] flex items-center justify-center text-sm flex-shrink-0">{list.icon}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-0.5">
                      <span className="text-xs font-medium text-foreground truncate max-w-[60%]">
                        {list.name}
                      </span>
                      <span className={`text-[10px] font-bold ${
                        list.isOver ? 'text-destructive' : list.percentage >= 80 ? 'text-warning' : 'text-success'
                      }`}>
                        {list.percentage}%
                      </span>
                    </div>
                    <div className="h-1.5 bg-foreground/10 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          list.isOver ? 'bg-destructive' : list.percentage >= 80 ? 'bg-warning' : 'bg-highlight'
                        }`}
                        style={{ width: `${Math.min(list.percentage, 100)}%` }}
                      />
                    </div>
                    <div className="flex justify-between gap-2 mt-0.5">
                      <span className={`text-[11px] min-w-0 break-words ${list.isOver ? 'text-destructive font-semibold' : 'text-muted-foreground'}`}>
                        {money(list.spent)}{list.isOver ? ` · over by ${money(list.spent - list.budget)}` : ''}
                      </span>
                      <span className="text-[11px] text-muted-foreground flex-shrink-0">{money(list.budget)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </motion.div>
      )}

      {/* ═══════ Category Breakdown ═══════ */}
      {analytics.categoryBreakdown.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.15 }}
          className={SECTION_CARD}
        >
          <div className="flex items-center gap-2 mb-4">
            <PieChartIcon className="w-4 h-4 text-foreground" />
            <h3 className="font-display text-xl text-foreground">{t('analytics.category_breakdown', language)}</h3>
          </div>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={analytics.categoryBreakdown}
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={85}
                  paddingAngle={2}
                  dataKey="value"
                  labelLine={false}
                  label={CustomPieLabel}
                >
                  {analytics.categoryBreakdown.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} stroke="var(--glass-border)" strokeWidth={1} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value: number) => [money(value), t('analytics.spent', language)]}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          {/* Legend */}
          <div className="grid grid-cols-2 gap-x-4 gap-y-2 mt-2">
            {analytics.categoryBreakdown.map((cat) => (
              <div key={cat.name} className="flex items-center gap-2 text-xs">
                <div className="w-2.5 h-2.5 rounded-full flex-shrink-0 border border-[var(--glass-border)]" style={{ backgroundColor: cat.color }} />
                <GlassTile art={cat.art} size={26} />
                <span className="truncate text-muted-foreground">{cat.displayName}</span>
                <span className="ml-auto font-medium text-foreground">{money(cat.value)}</span>
              </div>
            ))}
          </div>
        </motion.div>
      )}

      {/* ═══════ Monthly Spending Chart ═══════ */}
      {analytics.monthlySpend.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className={SECTION_CARD}
        >
          <h3 className="font-display text-xl text-foreground mb-4">{t('analytics.monthly_spend', language)}</h3>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={analytics.monthlySpend}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12 }} stroke="var(--muted-foreground)" />
                <YAxis tick={{ fontSize: 12 }} stroke="var(--muted-foreground)" tickFormatter={v => `${currencySymbol}${v}`} />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value: number) => [money(value), t('analytics.spent', language)]}
                />
                <Line
                  type="monotone"
                  dataKey="amount"
                  stroke={INK}
                  strokeWidth={2.5}
                  dot={{ fill: LIME, stroke: INK, strokeWidth: 2, r: 4 }}
                  activeDot={{ r: 6, fill: LIME, stroke: INK, strokeWidth: 2 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      )}

      {/* ═══════ Top Items Chart ═══════ */}
      {analytics.topItems.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.25 }}
          className={SECTION_CARD}
        >
          <h3 className="font-display text-xl text-foreground mb-4">{t('analytics.top_items', language)}</h3>
          <div style={{ height: Math.max(300, analytics.topItems.length * 38) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={analytics.topItems}
                layout="vertical"
                margin={{ top: 4, right: 34, bottom: 4, left: 8 }}
                barCategoryGap="22%"
              >
                <XAxis type="number" hide />
                <YAxis
                  dataKey="name"
                  type="category"
                  width={168}
                  interval={0}
                  axisLine={false}
                  tickLine={false}
                  tick={(props) => <TopItemTick {...props} data={analytics.topItems} />}
                />
                <Tooltip
                  cursor={{ fill: 'var(--muted)', opacity: 0.4 }}
                  contentStyle={tooltipStyle}
                  formatter={(value: number, _n, entry: any) => [
                    `${value}× ${t('analytics.times_bought', language)}`,
                    entry?.payload?.name,
                  ]}
                />
                <Bar dataKey="count" fill={INK} radius={[0, 999, 999, 0]} barSize={16}>
                  <LabelList
                    dataKey="count"
                    position="right"
                    offset={8}
                    style={{ fontSize: 12, fontWeight: 600, fill: 'var(--foreground)' }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      )}

      {/* Empty state */}
      {analytics.totalBought === 0 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-center py-16 text-muted-foreground"
        >
          <div className="flex justify-center mb-4"><GlassTile art="trolley" size={84} /></div>
          <p className="font-display text-2xl text-foreground">{t('analytics.no_data', language)}</p>
          <p className="text-sm">{t('analytics.no_data_desc', language)}</p>
        </motion.div>
      )}
    </div>
  );
}