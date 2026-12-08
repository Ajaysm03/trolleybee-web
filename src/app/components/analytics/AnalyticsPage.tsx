import React, { useEffect, useMemo, useRef } from 'react';
import { useData } from '../../lib/DataContext';
import { useLanguage } from '../../lib/LanguageContext';
import { t } from '../../lib/i18n';
import type { GroceryItem, ItemCategory } from '../../lib/types';
import { GlassArt, GlassTile, CATEGORY_ART, artForItem, artForListIcon, type GlassArtKey } from '../glass/GlassArt';
import { getLocalizedItemName } from '../../lib/i18n';
import { motion } from 'motion/react';
import { PieChart as PieChartIcon, Wallet, ShoppingBag, ListChecks, TrendingUp } from 'lucide-react';
import {
  BarChart, Bar, Cell, PieChart, Pie, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend, LabelList,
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

/** Items saved as "other" get a category from their name (curd -> dairy, chips -> snacks ...). */
const ART_CATEGORY: Partial<Record<GlassArtKey, ItemCategory>> = {
  rice: 'grains', dal: 'grains', atta: 'grains', oil: 'grains', sugar: 'grains', pasta: 'grains', noodles: 'grains',
  milk: 'dairy', eggs: 'dairy', paneer: 'dairy', curd: 'dairy', icecream: 'frozen',
  onion: 'vegetables', tomato: 'vegetables', potato: 'vegetables', carrot: 'vegetables', chilli: 'vegetables',
  capsicum: 'vegetables', coriander: 'vegetables', cucumber: 'vegetables', cauliflower: 'vegetables',
  cabbage: 'vegetables', brinjal: 'vegetables', beans: 'vegetables', garlic: 'vegetables', ginger: 'vegetables',
  banana: 'fruits', apple: 'fruits', mango: 'fruits', lemon: 'fruits', orange: 'fruits', grapes: 'fruits',
  watermelon: 'fruits', coconut: 'fruits',
  bread: 'bakery', biscuits: 'snacks', chips: 'snacks', chocolate: 'snacks', popcorn: 'snacks', nuts: 'snacks',
  tea: 'beverages', juice: 'beverages', water: 'beverages', colddrink: 'beverages',
  salt: 'spices', honey: 'spices', jam: 'spices', sauce: 'spices',
  detergent: 'household', tissue: 'household', garbagebag: 'household', batteries: 'household',
  soap: 'personal_care', toothpaste: 'personal_care', razor: 'personal_care', cottonbuds: 'personal_care',
  drumstick: 'meat', fish: 'seafood',
};

function effectiveCategory(item: GroceryItem): ItemCategory {
  if (item.category && item.category !== 'other') return item.category;
  const art = artForItem(item.canonical_name || item.display_name, null);
  return ART_CATEGORY[art] ?? 'other';
}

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
      const cat = effectiveCategory(item);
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
  // Short amount for tiles and the bar tag (e.g. "₹8.4K")
  const moneyShort = (n: number) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 }).format(Number(n) || 0);

  // ── Last six local months for the bar chart (empty months show as 0) ──
  const sixMonths = useMemo(() => {
    const byMonth: Record<string, number> = {};
    for (const item of analytics.purchasedItems) {
      const m = purchaseMonth(item);
      const spend = itemSpend(item);
      if (m && spend > 0) byMonth[m] = (byMonth[m] || 0) + spend;
    }
    const now = new Date();
    const rows = [];
    for (let k = 5; k >= 0; k--) {
      const d = new Date(now.getFullYear(), now.getMonth() - k, 1);
      const key = localMonthKey(d);
      rows.push({
        key,
        month: d.toLocaleDateString('en', { month: 'short' }),
        full: monthLabel(key),
        amount: round2(byMonth[key] || 0),
        current: k === 0,
      });
    }
    return rows;
  }, [analytics.purchasedItems]);

  // Family monthly goal → "x% under / over budget" chip
  const budgetChip = (() => {
    if (!familyBudget || familyBudget <= 0) return null;
    const pct = Math.round((analytics.thisMonthSpent / familyBudget) * 100);
    if (pct > 100) return { text: `${pct - 100}% · ${t('analytics.over_budget', language)}`, over: true };
    return { text: `${100 - pct}% · ${t('analytics.under_budget', language)}`, over: false };
  })();

  const listSpentTotal = analytics.listBudgetData.reduce((s, l) => s + l.spent, 0);
  const hasPurchases = analytics.totalBought > 0;

  const exportButton = analytics.listBudgetData.length > 0 ? (
    <BudgetReportExport
      language={language}
      familyName={family?.name || 'Family'}
      totalBudget={analytics.totalBudget}
      totalSpent={listSpentTotal}
      overallPercentage={analytics.overallBudgetPercentage}
      overBudgetCount={analytics.overBudgetCount}
      totalSavings={analytics.totalSavings}
      listBreakdowns={analytics.listBudgetData}
      thisMonthSpent={analytics.thisMonthSpent}
      familyMonthlyBudget={familyBudget}
    />
  ) : null;

  const rise = (delay: number) => ({
    initial: { opacity: 0, y: 18 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.7, delay, ease: [0.2, 0.8, 0.2, 1] as const },
  });

  const SectionLabel = ({ children }: { children: React.ReactNode }) => (
    <h2 className="mx-1 mt-2 text-[13px] font-medium uppercase tracking-[0.04em] text-muted-foreground">{children}</h2>
  );

  const pctTone = (pct: number, over: boolean) =>
    over ? 'text-destructive' : pct >= 80 ? 'text-warning' : 'text-success';
  const barTone = (pct: number, over: boolean) =>
    over ? 'bg-destructive' : pct >= 80 ? 'bg-warning' : 'bg-[#DCF24A]';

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
    <div className="px-4 pt-2 pb-4 max-w-3xl mx-auto flex flex-col gap-3.5">
      {/* Header: title + export report */}
      <div className="px-1 flex items-center justify-between gap-3">
        <h1 className="m-0 text-[36px] leading-[1.05] font-light tracking-[-0.03em] text-foreground">{t('analytics.title', language)}</h1>
        {exportButton}
      </div>

      {!hasPurchases ? (
        /* Empty state */
        <motion.div {...rise(0)} className="glass rounded-[32px] px-5 py-8 flex flex-col items-center text-center gap-2">
          <GlassTile art="trolley" size={72} radius={26} />
          <p className="mt-1 text-[22px] leading-tight font-medium tracking-[-0.01em] text-foreground">{t('analytics.no_data', language)}</p>
          <p className="text-[15px] leading-[1.45] text-muted-foreground">{t('analytics.no_data_desc', language)}</p>
        </motion.div>
      ) : (
        <>
          {/* Hero: this month's spend */}
          <div className="px-1 flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[15px] text-muted-foreground">{t('budget.this_month_spending', language)}</span>
              {budgetChip && (
                <span className={`h-6 px-2.5 rounded-full flex items-center text-xs font-semibold ${
                  budgetChip.over ? 'bg-[#F2B6C6] text-[#7A0F24]' : 'bg-[#DCF24A] text-[#1C1C1E]'
                }`}>
                  {budgetChip.text}
                </span>
              )}
            </div>
          </div>

          {/* Totals */}
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: t('analytics.total_spent', language), value: money(analytics.totalSpent), Icon: Wallet, chip: 'bg-[#DCF24A] text-[#1C1C1E]' },
              { label: t('analytics.items_bought', language), value: String(analytics.totalBought), Icon: ShoppingBag, chip: 'bg-[var(--glass-strong)] text-foreground' },
              { label: t('analytics.lists_completed', language), value: String(analytics.archivedLists), Icon: ListChecks, chip: 'bg-[var(--glass-strong)] text-foreground' },
              { label: t('analytics.active_lists', language), value: String(analytics.activeLists), Icon: TrendingUp, chip: 'bg-[var(--scan-bg)] text-[var(--scan-fg)]' },
            ].map((s, i) => (
              <motion.div key={s.label} {...rise(0.02 + i * 0.03)} className="glass rounded-[28px] p-4 flex flex-col gap-3">
                <span className={`size-11 rounded-full flex items-center justify-center ${s.chip}`}>
                  <s.Icon className="size-5" strokeWidth={1.75} />
                </span>
                <div>
                  <p className="text-[13px] leading-tight text-muted-foreground">{s.label}</p>
                  <p className="mt-1 text-[24px] leading-tight font-medium tracking-[-0.01em] text-foreground break-words">{s.value}</p>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Monthly spend — six pill bars, current month in lime */}
          <motion.figure {...rise(0.05)} className="glass m-0 rounded-[30px] px-4 pt-[18px] pb-3">
            <figcaption className="sr-only">
              {t('analytics.monthly_spend', language)}: {sixMonths.map(m => `${m.full} ${money(m.amount)}`).join(', ')}
            </figcaption>
            <div className="h-[178px]" aria-hidden="true">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sixMonths} margin={{ top: 20, right: 0, bottom: 0, left: 0 }} barCategoryGap={12}>
                  <defs>
                    <linearGradient id="insights-bar" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" className="[stop-color:rgba(255,255,255,0.95)] dark:[stop-color:rgba(255,255,255,0.32)]" />
                      <stop offset="100%" className="[stop-color:rgba(255,255,255,0.45)] dark:[stop-color:rgba(255,255,255,0.08)]" />
                    </linearGradient>
                    <linearGradient id="insights-bar-now" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#DCF24A" />
                      <stop offset="100%" stopColor="#B9D42A" />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="month"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }}
                    dy={4}
                  />
                  <YAxis hide domain={[0, (max: number) => Math.max(max, 1)]} />
                  <Tooltip
                    cursor={{ fill: 'var(--muted)', radius: 16 } as any}
                    contentStyle={tooltipStyle}
                    labelFormatter={(_l, p: any) => p?.[0]?.payload?.full ?? _l}
                    formatter={(value: number) => [money(value), t('analytics.spent', language)]}
                  />
                  <Bar dataKey="amount" radius={999} minPointSize={6} isAnimationActive>
                    {sixMonths.map(m => (
                      <Cell
                        key={m.key}
                        fill={m.current ? 'url(#insights-bar-now)' : 'url(#insights-bar)'}
                        stroke="var(--glass-border)"
                        strokeWidth={m.current ? 0 : 1}
                      />
                    ))}
                    <LabelList
                      dataKey="amount"
                      position="top"
                      offset={6}
                      content={(props: any) => {
                        const row = sixMonths[props.index];
                        if (!row?.current || !row.amount) return null;
                        return (
                          <text x={props.x + props.width / 2} y={props.y - 6} textAnchor="middle"
                            style={{ fontSize: 11, fontWeight: 600, fill: 'var(--foreground)' }}>
                            {moneyShort(row.amount)}
                          </text>
                        );
                      }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </motion.figure>

          {/* Category breakdown — donut chart with legend */}
          {analytics.categoryBreakdown.length > 0 && (
            <motion.section {...rise(0.12)} className="glass rounded-[28px] p-[18px]">
              <div className="flex items-center gap-2 mb-2">
                <PieChartIcon className="w-5 h-5 text-foreground" aria-hidden="true" />
                <h3 className="card-title text-foreground">{t('analytics.category_breakdown', language)}</h3>
              </div>
              <div className="h-56" aria-hidden="true">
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
              <ul className="grid grid-cols-2 gap-x-4 gap-y-2 mt-2">
                {analytics.categoryBreakdown.map((cat) => (
                  <li key={cat.name} className="flex items-center gap-2 text-xs">
                    <span className="w-2.5 h-2.5 rounded-full flex-shrink-0 border border-[var(--glass-border)]" style={{ backgroundColor: cat.color }} />
                    <GlassTile art={cat.art} size={26} />
                    <span className="truncate text-muted-foreground">{cat.displayName}</span>
                    <span className="ml-auto font-medium text-foreground">{money(cat.value)}</span>
                  </li>
                ))}
              </ul>
            </motion.section>
          )}
        </>
      )}

      {/* Family monthly budget goal (set / edit) */}
      <div className="mt-1">
        <FamilyBudgetGoal thisMonthSpent={analytics.thisMonthSpent} />
      </div>

      {/* Budget vs actual per list */}
      {analytics.budgetVsActual.length > 0 && (
        <>
          <SectionLabel>{t('analytics.budget_vs_actual', language)}</SectionLabel>
          <motion.section {...rise(0.1)} className="glass rounded-[28px] p-[18px] flex flex-col gap-4">
            {/* Overall */}
            <div>
              <div className="flex items-baseline justify-between mb-2">
                <span className="text-[15px] text-muted-foreground">{t('analytics.budget_used', language)}</span>
                <span className={`text-[22px] leading-none font-medium ${pctTone(analytics.overallBudgetPercentage, analytics.overallBudgetPercentage > 100)}`}>
                  {analytics.overallBudgetPercentage}%
                </span>
              </div>
              <div className="h-3 rounded-full bg-foreground/10 overflow-hidden">
                <motion.div
                  className={`h-full rounded-full ${barTone(analytics.overallBudgetPercentage, analytics.overallBudgetPercentage > 100)}`}
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min(analytics.overallBudgetPercentage, 100)}%` }}
                  transition={{ duration: 0.8, ease: 'easeOut' }}
                />
              </div>
              <div className="flex justify-between mt-1.5 text-xs text-muted-foreground">
                <span>{money(listSpentTotal)} {t('analytics.spent', language).toLowerCase()}</span>
                <span>{money(analytics.totalBudget)} {t('analytics.budget', language).toLowerCase()}</span>
              </div>
            </div>

            {/* Budget (lime) vs spent (ink) pill bars */}
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics.budgetVsActual} barGap={4} margin={{ top: 4, right: 0, bottom: 0, left: -8 }}>
                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} />
                  <YAxis axisLine={false} tickLine={false} width={44} tick={{ fontSize: 10, fill: 'var(--muted-foreground)' }} tickFormatter={v => `${currencySymbol}${v}`} />
                  <Tooltip
                    cursor={{ fill: 'var(--muted)' }}
                    contentStyle={tooltipStyle}
                    formatter={(value: number, name: string) => [
                      money(value),
                      name === 'budget' ? t('analytics.budget', language) : t('analytics.spent', language),
                    ]}
                  />
                  <Legend
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ fontSize: 12 }}
                    formatter={(value: string) =>
                      value === 'budget' ? t('analytics.budget', language) : t('analytics.spent', language)
                    }
                  />
                  <Bar dataKey="budget" fill={LIME} radius={999} maxBarSize={18} />
                  <Bar dataKey="spent" fill={INK} radius={999} maxBarSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Per-list rows */}
            <div className="flex flex-col gap-1 border-t border-foreground/[0.08] pt-2">
              <h3 className="sr-only">{t('analytics.budget_utilization', language)}</h3>
              {analytics.listBudgetData.map((list) => (
                <div key={list.id} className="min-h-[56px] flex items-center gap-3">
                  <GlassTile art={artForListIcon(list.icon)} size={40} radius={14} fill={0.8} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[15px] font-medium text-foreground truncate">{list.name}</span>
                      <span className={`text-sm font-semibold flex-shrink-0 ${pctTone(list.percentage, list.isOver)}`}>{list.percentage}%</span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-foreground/10 overflow-hidden">
                      <div className={`h-full rounded-full transition-all ${barTone(list.percentage, list.isOver)}`} style={{ width: `${Math.min(list.percentage, 100)}%` }} />
                    </div>
                    <div className="flex justify-between gap-2 mt-0.5">
                      <span className={`text-xs min-w-0 break-words ${list.isOver ? 'text-destructive font-semibold' : 'text-muted-foreground'}`}>
                        {money(list.spent)}{list.isOver ? ` · over by ${money(list.spent - list.budget)}` : ''}
                      </span>
                      <span className="text-xs text-muted-foreground flex-shrink-0">{money(list.budget)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </motion.section>
        </>
      )}

      {/* Top items */}
      {analytics.topItems.length > 0 && (
        <>
          <SectionLabel>{t('analytics.top_items', language)}</SectionLabel>
          <motion.section {...rise(0.15)} className="glass rounded-[28px] px-3 py-3">
            <div style={{ height: Math.max(220, analytics.topItems.length * 40) }}>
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
                  <Bar dataKey="count" fill={INK} radius={999} barSize={14}>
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
          </motion.section>
        </>
      )}
    </div>
  );
}
