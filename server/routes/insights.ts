/**
 * Read-only family insights: budget alerts, recurring-purchase suggestions,
 * spending analytics and the activity feed.
 *
 * Spend is always SUM(price) of purchased items — price is the line total,
 * so it is never multiplied by quantity.
 *
 * Month boundaries use UTC unless the app sends `?tz_offset_minutes=N`, the
 * user's offset from UTC in minutes (local − UTC, e.g. 330 for India; in the
 * browser that is `-new Date().getTimezoneOffset()`).
 */
import { Hono } from 'hono';
import { query, queryOne } from '../db.js';
import { canSeeList, requireFamilyMember, type ListRow } from '../lib/access.js';
import type { AppEnv } from '../lib/http.js';

export const insightRoutes = new Hono<AppEnv>();

const DAY_MS = 24 * 60 * 60 * 1000;
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Reads ?tz_offset_minutes, clamped to real-world offsets; 0 (UTC) if missing or invalid. */
function tzOffsetMinutes(raw: string | undefined): number {
  const n = raw === undefined ? NaN : Number(raw);
  if (!Number.isInteger(n) || n < -720 || n > 840) return 0;
  return n;
}

/** Start/end (as Date) of the caller's current calendar month, plus its 'YYYY-MM' label. */
function currentMonthRange(offsetMin: number) {
  const offsetMs = offsetMin * 60_000;
  const local = new Date(Date.now() + offsetMs); // read with getUTC* = local wall-clock time
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth();
  return {
    label: `${y}-${String(m + 1).padStart(2, '0')}`,
    start: new Date(Date.UTC(y, m, 1) - offsetMs),
    end: new Date(Date.UTC(y, m + 1, 1) - offsetMs), // Date.UTC handles m + 1 = 12 → next January
  };
}

// GET /budget-alerts/:familyGroupId[?tz_offset_minutes=N] → alert[]
insightRoutes.get('/budget-alerts/:familyGroupId', async (c) => {
  const userId = c.get('user').id;
  const familyId = c.req.param('familyGroupId');
  const role = await requireFamilyMember(userId, familyId);
  const month = currentMonthRange(tzOffsetMinutes(c.req.query('tz_offset_minutes')));
  const alerts: any[] = [];

  // Per-list alerts: active lists with a budget that the caller can see.
  const lists = await query<ListRow & { spent: number }>(
    `SELECT l.id, l.name, l.icon, l.budget, l.member_ids, l.created_by,
            COALESCE(SUM(i.price) FILTER (WHERE i.is_purchased), 0) AS spent
       FROM grocery_lists l
       LEFT JOIN grocery_items i ON i.list_id = l.id
      WHERE l.family_group_id = $1 AND NOT l.is_archived AND l.budget > 0
      GROUP BY l.id
      ORDER BY l.created_at DESC`,
    [familyId],
  );
  for (const list of lists) {
    if (!canSeeList(list, userId, role)) continue;
    const budget = Number(list.budget);
    const spent = Number(list.spent);
    const percentage = budget > 0 ? Math.round((spent / budget) * 100) : 0;
    if (percentage < 80) continue;
    const over = percentage >= 100;
    alerts.push({
      id: `list_${over ? 100 : 80}_${list.id}_${month.label}`,
      type: over ? 'list_over_budget' : 'list_near_budget',
      listId: list.id,
      listName: list.name,
      listIcon: list.icon,
      percentage,
      spent: round2(spent),
      budget,
      severity: over ? 'critical' : 'warning',
    });
  }

  // Family monthly budget: everything bought this month across ALL family lists (archived too).
  const familyBudget = await queryOne<{ amount: number | null }>(
    `SELECT amount FROM family_budgets WHERE family_id = $1`,
    [familyId],
  );
  const monthlyBudget = familyBudget?.amount ? Number(familyBudget.amount) : null;
  if (monthlyBudget) {
    const row = await queryOne<{ spent: number }>(
      `SELECT COALESCE(SUM(i.price), 0) AS spent
         FROM grocery_items i JOIN grocery_lists l ON l.id = i.list_id
        WHERE l.family_group_id = $1 AND i.is_purchased
          AND i.purchased_at >= $2 AND i.purchased_at < $3`,
      [familyId, month.start, month.end],
    );
    const spent = Number(row?.spent ?? 0);
    const percentage = Math.round((spent / monthlyBudget) * 100);
    if (percentage >= 80) {
      const over = percentage >= 100;
      alerts.push({
        id: `family_${over ? 100 : 80}_${familyId}_${month.label}`,
        type: over ? 'family_over_budget' : 'family_near_budget',
        percentage,
        spent: round2(spent),
        budget: monthlyBudget,
        severity: over ? 'critical' : 'warning',
      });
    }
  }

  return c.json(alerts);
});

// GET /recurring/:familyGroupId → up to 15 suggestions, most overdue first
insightRoutes.get('/recurring/:familyGroupId', async (c) => {
  const familyId = c.req.param('familyGroupId');
  await requireFamilyMember(c.get('user').id, familyId);

  // One row per item name with ≥ 2 purchases, across every list of the family (archived too).
  // The average gap between consecutive purchases = (last − first) / (count − 1).
  const rows = await query<{
    name: string; display_name: string; category: string; unit: string; quantity: number;
    purchase_count: number; first_at: Date; last_at: Date;
  }>(
    `WITH p AS (
       SELECT COALESCE(NULLIF(i.canonical_name, ''), lower(i.display_name)) AS name,
              i.display_name, i.category, i.unit, i.quantity, i.purchased_at
         FROM grocery_items i JOIN grocery_lists l ON l.id = i.list_id
        WHERE l.family_group_id = $1 AND i.is_purchased AND i.purchased_at IS NOT NULL
     )
     SELECT name,
            (array_agg(display_name ORDER BY purchased_at DESC))[1] AS display_name,
            (array_agg(category     ORDER BY purchased_at DESC))[1] AS category,
            (array_agg(unit         ORDER BY purchased_at DESC))[1] AS unit,
            (array_agg(quantity     ORDER BY purchased_at DESC))[1] AS quantity,
            count(*)::int AS purchase_count,
            min(purchased_at) AS first_at,
            max(purchased_at) AS last_at
       FROM p
      WHERE name <> ''
      GROUP BY name
     HAVING count(*) >= 2`,
    [familyId],
  );

  const now = Date.now();
  const suggestions: any[] = [];
  for (const r of rows) {
    const first = new Date(r.first_at).getTime();
    const last = new Date(r.last_at).getTime();
    const avgIntervalDays = Math.round((last - first) / (r.purchase_count - 1) / DAY_MS);
    // Skip items bought more than daily or less often than every 90 days.
    if (avgIntervalDays < 1 || avgIntervalDays > 90) continue;
    const daysSinceLast = Math.round((now - last) / DAY_MS);
    // Suggest when overdue or within 20% of the usual gap.
    const threshold = Math.max(1, Math.round(avgIntervalDays * 0.8));
    if (daysSinceLast < threshold) continue;
    suggestions.push({
      canonicalName: r.name,
      displayName: r.display_name || r.name,
      category: r.category || 'other',
      unit: r.unit || 'pieces',
      quantity: Number(r.quantity) || 1,
      avgIntervalDays,
      daysSinceLast,
      overdueDays: Math.max(0, daysSinceLast - avgIntervalDays),
      purchaseCount: r.purchase_count,
    });
  }
  suggestions.sort((a, b) => b.overdueDays - a.overdueDays);
  return c.json(suggestions.slice(0, 15));
});

// GET /analytics/:familyGroupId[?tz_offset_minutes=N]
// → { totalSpent, totalItemsBought, totalLists, archivedLists, monthlySpend, topItems, priceHistory }
insightRoutes.get('/analytics/:familyGroupId', async (c) => {
  const familyId = c.req.param('familyGroupId');
  await requireFamilyMember(c.get('user').id, familyId);
  const offset = tzOffsetMinutes(c.req.query('tz_offset_minutes'));

  // All queries cover every list of the family, archived ones included.
  const PURCHASED = `
    FROM grocery_items i JOIN grocery_lists l ON l.id = i.list_id
   WHERE l.family_group_id = $1 AND i.is_purchased`;

  const [totals, listCounts, monthly, top, prices] = await Promise.all([
    queryOne<{ total_spent: number; total_items: number }>(
      `SELECT COALESCE(SUM(i.price), 0) AS total_spent, count(*)::int AS total_items ${PURCHASED}`,
      [familyId],
    ),
    queryOne<{ total: number; archived: number }>(
      `SELECT count(*)::int AS total, count(*) FILTER (WHERE is_archived)::int AS archived
         FROM grocery_lists WHERE family_group_id = $1`,
      [familyId],
    ),
    query<{ month: string; amount: number }>(
      `SELECT to_char(i.purchased_at + make_interval(mins => $2), 'YYYY-MM') AS month, SUM(i.price) AS amount
         ${PURCHASED} AND i.purchased_at IS NOT NULL AND i.price IS NOT NULL
        GROUP BY 1 ORDER BY 1`,
      [familyId, offset],
    ),
    query<{ name: string; count: number }>(
      `SELECT COALESCE(NULLIF(i.canonical_name, ''), i.display_name) AS name, count(*)::int AS count
         ${PURCHASED}
        GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 10`,
      [familyId],
    ),
    query<{ name: string; date: string; price: number }>(
      `SELECT COALESCE(NULLIF(i.canonical_name, ''), i.display_name) AS name,
              to_char(i.purchased_at + make_interval(mins => $2), 'YYYY-MM-DD') AS date,
              i.price
         ${PURCHASED} AND i.purchased_at IS NOT NULL AND i.price IS NOT NULL
        ORDER BY i.purchased_at`,
      [familyId, offset],
    ),
  ]);

  const priceHistory: Record<string, Array<{ date: string; price: number }>> = {};
  for (const p of prices) (priceHistory[p.name] ??= []).push({ date: p.date, price: Number(p.price) });

  return c.json({
    totalSpent: round2(Number(totals?.total_spent ?? 0)),
    totalItemsBought: totals?.total_items ?? 0,
    totalLists: listCounts?.total ?? 0,
    archivedLists: listCounts?.archived ?? 0,
    monthlySpend: monthly.map((m) => ({ month: m.month, amount: round2(Number(m.amount)) })),
    topItems: top,
    priceHistory,
  });
});

// GET /activity/:familyGroupId → newest 30 entries, normalised for both web and Flutter clients.
// Entries about private lists the caller cannot see are left out.
const ACTIONS: Record<string, string> = {
  item_added: 'added',
  item_purchased: 'purchased',
  item_deleted: 'deleted',
  list_created: 'created_list',
};

insightRoutes.get('/activity/:familyGroupId', async (c) => {
  const userId = c.get('user').id;
  const familyId = c.req.param('familyGroupId');
  const role = await requireFamilyMember(userId, familyId);

  const rows = await query(
    `SELECT a.id, a.family_group_id, a.type, a.item_name, a.list_id, a.list_name, a.user_id, a.user_name, a.created_at
       FROM activity a
       LEFT JOIN grocery_lists l ON l.id = a.list_id
      WHERE a.family_group_id = $1
        AND (l.id IS NULL OR $2 = 'admin' OR cardinality(l.member_ids) = 0
             OR $3 = ANY(l.member_ids) OR l.created_by = $3)
      ORDER BY a.created_at DESC
      LIMIT 30`,
    [familyId, role, userId],
  );

  return c.json(rows.map((e) => {
    const ts = e.created_at ? new Date(e.created_at).toISOString() : null;
    return {
      id: e.id,
      family_group_id: e.family_group_id,
      list_id: e.list_id,
      type: e.type || null,
      action: ACTIONS[e.type] ?? String(e.type || '').replace(/^item_/, ''),
      item_name: e.item_name ?? null,
      list_name: e.list_name ?? null,
      user_name: e.user_name ?? '',
      user_id: e.user_id ?? '',
      itemName: e.item_name ?? null,
      listName: e.list_name ?? null,
      userName: e.user_name ?? '',
      timestamp: ts,
      created_at: ts,
    };
  }));
});
