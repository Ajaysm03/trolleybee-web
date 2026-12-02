/**
 * AI features: budget advisor, nutrition insights, expiry tracker, shopping
 * coach, predicted list, store aisle order and item-name translation.
 *
 * Cost control:
 *  - Each family gets DAILY_AI_QUOTA AI calls per (UTC) day, counted in ai_quota.
 *  - Results are cached in ai_cache. The cache is checked BEFORE the quota, so
 *    cache hits are free. Only validated results are cached.
 *  - If the AI call fails, the quota unit is given back.
 */
import { Hono } from 'hono';
import { query, queryOne, transaction } from '../db.js';
import { requireFamilyMember } from '../lib/access.js';
import { HttpError, rateLimit, readJson, type AppEnv } from '../lib/http.js';
import { chat } from '../lib/openai.js';
import { cleanLanguage, LANGUAGE_NAMES, visibleListSql } from './receipts.js';

export const aiRoutes = new Hono<AppEnv>();

const DAILY_AI_QUOTA = 50;
const HOUR = 60 * 60 * 1000;

// ── Cache ───────────────────────────────────────────────────────────────────

async function getCached<T = any>(key: string): Promise<T | null> {
  const row = await queryOne<{ data: T }>(`SELECT data FROM ai_cache WHERE key = $1 AND expires_at > now()`, [key]);
  if (row) return row.data;
  // Opportunistic clean-up of expired rows (roughly 1 in 20 misses).
  if (Math.random() < 0.05) {
    query(`DELETE FROM ai_cache WHERE expires_at <= now()`).catch(() => {});
  }
  return null;
}

async function setCached(key: string, data: unknown, ttlMs: number): Promise<void> {
  await query(
    `INSERT INTO ai_cache (key, data, expires_at) VALUES ($1, $2::jsonb, now() + ($3::float8 * interval '1 second'))
     ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, expires_at = EXCLUDED.expires_at`,
    [key, JSON.stringify(data), ttlMs / 1000],
  );
}

// ── Quota ───────────────────────────────────────────────────────────────────

/** Uses one AI call from the family's daily quota, or throws 429. */
async function consumeQuota(familyId: string): Promise<void> {
  const row = await queryOne<{ count: number }>(
    `INSERT INTO ai_quota (family_group_id, day, count) VALUES ($1, (now() AT TIME ZONE 'UTC')::date, 1)
     ON CONFLICT (family_group_id, day) DO UPDATE SET count = ai_quota.count + 1
     RETURNING count`,
    [familyId],
  );
  if (!row || row.count > DAILY_AI_QUOTA) {
    throw new HttpError(429, "Your family has used today's AI requests. Please try again tomorrow.");
  }
}

async function refundQuota(familyId: string): Promise<void> {
  await query(
    `UPDATE ai_quota SET count = GREATEST(count - 1, 0)
      WHERE family_group_id = $1 AND day = (now() AT TIME ZONE 'UTC')::date`,
    [familyId],
  ).catch(() => {});
}

/** Runs `fn` after taking one unit of quota; gives it back if `fn` fails. */
async function withQuota<T>(familyId: string, fn: () => Promise<T>): Promise<T> {
  await consumeQuota(familyId);
  try {
    return await fn();
  } catch (err) {
    await refundQuota(familyId);
    throw err;
  }
}

// ── Small helpers ───────────────────────────────────────────────────────────

const incomplete = () => new HttpError(502, 'AI returned an incomplete answer. Please try again.');

const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown, max = 500): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : null;
};
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const oneOf = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(v as T) ? (v as T) : fallback;

/** 'YYYY-MM' (UTC) */
const monthKey = (d = new Date()) => d.toISOString().slice(0, 7);

const CURRENCY_SYMBOLS: Record<string, string> = { INR: '₹', USD: '$', EUR: '€', GBP: '£', AED: 'AED ', SGD: 'S$' };

async function familyContext(familyId: string) {
  const row = await queryOne<{ currency: string; budget: number | null; member_count: number }>(
    `SELECT f.currency, b.amount AS budget,
            (SELECT count(*)::int FROM family_members m WHERE m.family_id = f.id) AS member_count
       FROM families f LEFT JOIN family_budgets b ON b.family_id = f.id
      WHERE f.id = $1`,
    [familyId],
  );
  const currency = row?.currency || 'INR';
  const symbol = CURRENCY_SYMBOLS[currency] ?? `${currency} `;
  return {
    currency,
    budget: row?.budget ?? null,
    memberCount: row?.member_count ?? 0,
    money: (n: number) => `${symbol}${Math.round(n).toLocaleString('en-US')}`,
  };
}

/** Common start for the family-insight routes: auth, rate limit, body parsing. */
async function startFamilyAiRequest(c: any) {
  const userId: string = c.get('user').id;
  rateLimit(`ai:${userId}`, 10, 60_000);
  const body = await readJson<{ familyGroupId?: string; language?: string }>(c);
  const role = await requireFamilyMember(userId, body.familyGroupId);
  return { userId, role, familyId: body.familyGroupId as string, language: cleanLanguage(body.language) };
}

// ── POST /ai/budget-advisor ─────────────────────────────────────────────────
// Body: { familyGroupId, language? }
// Returns: { tips: [{icon,title,description,type,priority}],
//            summary: { health_score, trend, headline },
//            spending: { currentMonth, lastMonth, budget, categories } }
aiRoutes.post('/ai/budget-advisor', async (c) => {
  const { userId, role, familyId, language } = await startFamilyAiRequest(c);

  // Spending only covers lists the caller can see, so the cache key includes the user.
  const cacheKey = `budget_advisor:${familyId}:${userId}:${monthKey()}:${language}`;
  const cached = await getCached(cacheKey);
  if (cached) return c.json(cached);

  // Month boundaries in UTC. Date.UTC handles month -1 / 12 correctly, unlike
  // setMonth(getMonth() - 1), which skips February on the 29th–31st.
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth() + 1; // 1–12
  const lastMonthStart = new Date(Date.UTC(y, m - 2, 1));
  const thisMonthStart = new Date(Date.UTC(y, m - 1, 1));
  const nextMonthStart = new Date(Date.UTC(y, m, 1));

  // Spend = SUM(price) of purchased items. price is already the line total
  // (quantity × unit price), so it is NOT multiplied by quantity. Only lists the
  // caller can see are included (private lists of other members are skipped),
  // archived ones too. The family budget goal itself stays family-wide.
  const spend = await queryOne<{ current_month: number; last_month: number }>(
    `SELECT COALESCE(SUM(i.price) FILTER (WHERE i.purchased_at >= $4 AND i.purchased_at < $5), 0)::float8 AS current_month,
            COALESCE(SUM(i.price) FILTER (WHERE i.purchased_at >= $6 AND i.purchased_at < $4), 0)::float8 AS last_month
       FROM grocery_items i JOIN grocery_lists l ON l.id = i.list_id
      WHERE l.family_group_id = $1 AND i.is_purchased AND i.price IS NOT NULL
        AND ${visibleListSql('l', 2, 3)}`,
    [familyId, userId, role, thisMonthStart, nextMonthStart, lastMonthStart],
  );
  const categoryRows = await query<{ category: string; amount: number }>(
    `SELECT COALESCE(NULLIF(i.category, ''), 'other') AS category, SUM(i.price)::float8 AS amount
       FROM grocery_items i JOIN grocery_lists l ON l.id = i.list_id
      WHERE l.family_group_id = $1 AND i.is_purchased AND i.price IS NOT NULL
        AND ${visibleListSql('l', 2, 3)}
      GROUP BY 1 ORDER BY 2 DESC`,
    [familyId, userId, role],
  );
  // Receipts: those not tied to a list, the caller's own, or tied to a list they can see.
  const visibleReceiptSql = `(r.list_id IS NULL OR r.user_id = $2 OR ${visibleListSql('l', 2, 3)})`;
  const storeRows = await query<{ store_name: string; amount: number }>(
    `SELECT r.store_name, COALESCE(SUM(r.total), 0)::float8 AS amount
       FROM receipts r LEFT JOIN grocery_lists l ON l.id = r.list_id
      WHERE r.family_group_id = $1 AND ${visibleReceiptSql}
      GROUP BY r.store_name ORDER BY 2 DESC LIMIT 5`,
    [familyId, userId, role],
  );
  const counts = await queryOne<{ receipts: number; active_lists: number }>(
    `SELECT (SELECT count(*)::int FROM receipts r LEFT JOIN grocery_lists l ON l.id = r.list_id
              WHERE r.family_group_id = $1 AND ${visibleReceiptSql}) AS receipts,
            (SELECT count(*)::int FROM grocery_lists l
              WHERE l.family_group_id = $1 AND NOT l.is_archived AND ${visibleListSql('l', 2, 3)}) AS active_lists`,
    [familyId, userId, role],
  );
  const fam = await familyContext(familyId);

  const currentMonth = spend?.current_month ?? 0;
  const lastMonth = spend?.last_month ?? 0;
  const categories: Record<string, number> = {};
  for (const r of categoryRows) categories[r.category] = Math.round(r.amount * 100) / 100;

  const langName = LANGUAGE_NAMES[language];
  const systemPrompt = `You are a smart budget advisor for a family grocery app called TrolleyBee (most families are in India). Respond ONLY in ${langName}. Return ONLY a JSON object.

Analyze the family's grocery spending and give 4-6 actionable, personalized tips. Each tip has:
- "icon": an emoji
- "title": short title (max 8 words)
- "description": 1-2 sentence advice
- "type": one of "saving", "warning", "insight", "tip"
- "priority": "high", "medium", or "low"

JSON format: { "tips": [...], "summary": { "health_score": 1-100, "trend": "up"|"down"|"stable", "headline": "one sentence summary" } }`;

  const userPrompt = `Family grocery data (currency ${fam.currency}):
- Monthly budget goal: ${fam.budget ? fam.money(fam.budget) : 'Not set'}
- This month's spending so far: ${fam.money(currentMonth)}
- Last month's spending: ${fam.money(lastMonth)}
- Change: ${lastMonth > 0 ? `${Math.round(((currentMonth - lastMonth) / lastMonth) * 100)}%` : 'N/A'}
- Top category spending (all time): ${categoryRows.slice(0, 8).map((r) => `${r.category}: ${fam.money(r.amount)}`).join(', ') || 'No data'}
- Top stores: ${storeRows.map((r) => `${r.store_name}: ${fam.money(r.amount)}`).join(', ') || 'No data'}
- Total receipts scanned: ${counts?.receipts ?? 0}
- Active lists: ${counts?.active_lists ?? 0}

Please provide budget advice in ${langName}.`;

  const raw = await withQuota(familyId, () =>
    chat({ messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }], json: true, temperature: 0.7, maxTokens: 2000 }),
  );

  // Validate before caching / returning.
  if (!isObj(raw) || !isObj(raw.summary) || !Array.isArray(raw.tips)) throw incomplete();
  const healthScore = num(raw.summary.health_score);
  if (healthScore === null) throw incomplete();
  const tips = raw.tips
    .filter((t: any) => isObj(t) && str(t.title) && str(t.description))
    .slice(0, 8)
    .map((t: any) => ({
      icon: str(t.icon, 16) || '💡',
      title: str(t.title, 120),
      description: str(t.description, 600),
      type: oneOf(t.type, ['saving', 'warning', 'insight', 'tip'] as const, 'tip'),
      priority: oneOf(t.priority, ['high', 'medium', 'low'] as const, 'medium'),
    }));
  if (tips.length === 0) throw incomplete();

  const result = {
    tips,
    summary: {
      health_score: Math.round(clamp(healthScore, 1, 100)),
      trend: oneOf(raw.summary.trend, ['up', 'down', 'stable'] as const, 'stable'),
      headline: str(raw.summary.headline, 300),
    },
    spending: {
      currentMonth: Math.round(currentMonth),
      lastMonth: Math.round(lastMonth),
      budget: fam.budget,
      categories,
    },
  };
  await setCached(cacheKey, result, 6 * HOUR);
  return c.json(result);
});

// ── POST /ai/nutrition-insights ─────────────────────────────────────────────
// Body: { familyGroupId, language? }
// Returns: { score, grade, categories: [{name,emoji,percentage,status}], insights: [{icon,text,type}],
//            missing_nutrients: string[], healthier_swaps: [{current,suggested,reason}],
//            total_items, category_distribution }
// Uses only lists the caller can see, so the cache key includes the user.
aiRoutes.post('/ai/nutrition-insights', async (c) => {
  const { userId, role, familyId, language } = await startFamilyAiRequest(c);

  const cacheKey = `nutrition:${familyId}:${userId}:${monthKey()}:${language}`;
  const cached = await getCached(cacheKey);
  if (cached) return c.json(cached);

  const recentItems = await query<{ name: string; category: string; quantity: number; unit: string }>(
    `SELECT COALESCE(NULLIF(i.display_name, ''), i.canonical_name) AS name,
            COALESCE(NULLIF(i.category, ''), 'other') AS category, i.quantity, i.unit
       FROM grocery_items i JOIN grocery_lists l ON l.id = i.list_id
      WHERE l.family_group_id = $1 AND i.is_purchased AND ${visibleListSql('l', 2, 3)}
      ORDER BY COALESCE(i.purchased_at, i.created_at) DESC
      LIMIT 60`,
    [familyId, userId, role],
  );
  const categoryRows = await query<{ category: string; qty: number; n: number }>(
    `SELECT COALESCE(NULLIF(i.category, ''), 'other') AS category, SUM(i.quantity)::float8 AS qty, count(*)::int AS n
       FROM grocery_items i JOIN grocery_lists l ON l.id = i.list_id
      WHERE l.family_group_id = $1 AND i.is_purchased AND ${visibleListSql('l', 2, 3)}
      GROUP BY 1 ORDER BY 2 DESC`,
    [familyId, userId, role],
  );
  const totalItems = categoryRows.reduce((s, r) => s + r.n, 0);
  const categoryCount: Record<string, number> = {};
  for (const r of categoryRows) categoryCount[r.category] = Math.round(r.qty * 100) / 100;

  const langName = LANGUAGE_NAMES[language];
  const systemPrompt = `You are a nutritionist analyzing a family's grocery purchases (most families are in India) for the app TrolleyBee. Respond ONLY in ${langName}. Return ONLY a JSON object.

Analyze the purchased grocery items and provide nutritional insights. Return JSON with:
{
  "score": 1-100 (overall nutrition score),
  "grade": "A"|"B"|"C"|"D"|"F",
  "categories": [
    { "name": "Protein", "emoji": "🥩", "percentage": 0-100, "status": "good"|"low"|"high" },
    { "name": "Vegetables & Fruits", "emoji": "🥗", "percentage": 0-100, "status": "good"|"low"|"high" },
    { "name": "Grains & Carbs", "emoji": "🌾", "percentage": 0-100, "status": "good"|"low"|"high" },
    { "name": "Dairy", "emoji": "🥛", "percentage": 0-100, "status": "good"|"low"|"high" },
    { "name": "Fats & Oils", "emoji": "🫒", "percentage": 0-100, "status": "good"|"low"|"high" }
  ],
  "insights": [ { "icon": "emoji", "text": "insight text", "type": "positive"|"warning"|"suggestion" } ],
  "missing_nutrients": ["nutrient1", "nutrient2"],
  "healthier_swaps": [ { "current": "item name", "suggested": "healthier item", "reason": "brief reason" } ]
}`;

  const userPrompt = `Family grocery purchases (${totalItems} total items, most recent shown):
Items: ${recentItems.map((i) => `${i.name} (${i.quantity} ${i.unit}, ${i.category})`).join('; ') || 'No items'}
Category distribution: ${categoryRows.map((r) => `${r.category}: ${r.n} items`).join(', ') || 'No data'}

Analyze the nutritional balance and provide insights in ${langName}.`;

  const raw = await withQuota(familyId, () =>
    chat({ messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }], json: true, temperature: 0.7, maxTokens: 2000 }),
  );

  if (!isObj(raw) || !Array.isArray(raw.categories)) throw incomplete();
  const score = num(raw.score);
  if (score === null) throw incomplete();
  const categories = raw.categories
    .filter((x: any) => isObj(x) && str(x.name))
    .slice(0, 10)
    .map((x: any) => ({
      name: str(x.name, 60),
      emoji: str(x.emoji, 16) || '🍽️',
      percentage: Math.round(clamp(num(x.percentage) ?? 0, 0, 100)),
      status: oneOf(x.status, ['good', 'low', 'high'] as const, 'good'),
    }));
  if (categories.length === 0) throw incomplete();
  const s = Math.round(clamp(score, 1, 100));
  const gradeFromScore = s >= 85 ? 'A' : s >= 70 ? 'B' : s >= 55 ? 'C' : s >= 40 ? 'D' : 'F';

  const result = {
    score: s,
    grade: oneOf(raw.grade, ['A', 'B', 'C', 'D', 'F'] as const, gradeFromScore),
    categories,
    insights: (Array.isArray(raw.insights) ? raw.insights : [])
      .filter((x: any) => isObj(x) && str(x.text))
      .slice(0, 10)
      .map((x: any) => ({
        icon: str(x.icon, 16) || '💡',
        text: str(x.text, 600),
        type: oneOf(x.type, ['positive', 'warning', 'suggestion'] as const, 'suggestion'),
      })),
    missing_nutrients: (Array.isArray(raw.missing_nutrients) ? raw.missing_nutrients : [])
      .map((x: unknown) => str(x, 60))
      .filter(Boolean)
      .slice(0, 10),
    healthier_swaps: (Array.isArray(raw.healthier_swaps) ? raw.healthier_swaps : [])
      .filter((x: any) => isObj(x) && str(x.current) && str(x.suggested))
      .slice(0, 8)
      .map((x: any) => ({ current: str(x.current, 120), suggested: str(x.suggested, 120), reason: str(x.reason, 300) })),
    total_items: totalItems,
    category_distribution: categoryCount,
  };
  await setCached(cacheKey, result, 6 * HOUR);
  return c.json(result);
});

// ── POST /ai/expiry-tracker ─────────────────────────────────────────────────
// Body: { familyGroupId, language? }
// Returns: { items: [{name,emoji,purchased_at,estimated_expiry,days_remaining,urgency,storage_tip,recipe_suggestion}],
//            summary: { total_tracked, expiring_soon, expired, fresh, headline }, weekly_tip }
// Uses only active lists the caller can see; cache key includes the user and the day.
const URGENCIES = ['expired', 'critical', 'soon', 'fresh', 'stable'] as const;

aiRoutes.post('/ai/expiry-tracker', async (c) => {
  const { userId, role, familyId, language } = await startFamilyAiRequest(c);
  const today = new Date().toISOString().slice(0, 10);

  const cacheKey = `expiry:${familyId}:${userId}:${today}:${language}`;
  const cached = await getCached(cacheKey);
  if (cached) return c.json(cached);

  const recentItems = await query<{ name: string; category: string; quantity: number; unit: string; purchased_on: string }>(
    `SELECT COALESCE(NULLIF(i.display_name, ''), i.canonical_name) AS name,
            COALESCE(NULLIF(i.category, ''), 'other') AS category, i.quantity, i.unit,
            to_char(COALESCE(i.purchased_at, i.created_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS purchased_on
       FROM grocery_items i JOIN grocery_lists l ON l.id = i.list_id
      WHERE l.family_group_id = $1 AND NOT l.is_archived AND i.is_purchased
        AND COALESCE(i.purchased_at, i.created_at) >= now() - interval '14 days'
        AND ${visibleListSql('l', 2, 3)}
      ORDER BY COALESCE(i.purchased_at, i.created_at) DESC
      LIMIT 50`,
    [familyId, userId, role],
  );

  const langName = LANGUAGE_NAMES[language];
  const systemPrompt = `You are a food freshness expert for the grocery app TrolleyBee (most families are in India). Respond ONLY in ${langName}. Return ONLY a JSON object.

Today's date: ${today}.

For each perishable item, estimate its expiry/freshness window and provide:
{
  "items": [
    {
      "name": "item name",
      "emoji": "relevant emoji",
      "purchased_at": "YYYY-MM-DD",
      "estimated_expiry": "YYYY-MM-DD",
      "days_remaining": number (can be negative if expired),
      "urgency": "expired"|"critical"|"soon"|"fresh"|"stable",
      "storage_tip": "brief storage tip",
      "recipe_suggestion": "a quick recipe using this item before it expires (or null if stable/non-perishable)"
    }
  ],
  "summary": { "total_tracked": number, "expiring_soon": number, "expired": number, "fresh": number, "headline": "one sentence summary" },
  "weekly_tip": "A general food preservation tip for the week"
}

Skip non-perishable items (grains, canned goods, spices, household, personal_care). Focus on dairy, vegetables, fruits, meat, seafood, bakery items.`;

  const userPrompt = `Recently purchased items (last 14 days):
${recentItems.map((i) => `${i.name} (${i.category}, bought ${i.purchased_on}, qty: ${i.quantity} ${i.unit})`).join('; ') || 'No recent purchases'}

Provide expiry estimates and recipe suggestions in ${langName}.`;

  const raw = await withQuota(familyId, () =>
    chat({ messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }], json: true, temperature: 0.7, maxTokens: 3000 }),
  );

  if (!isObj(raw) || !Array.isArray(raw.items)) throw incomplete();
  const todayMs = Date.parse(today);
  const items = raw.items
    .filter((x: any) => isObj(x) && str(x.name))
    .slice(0, 60)
    .map((x: any) => {
      const expiry = typeof x.estimated_expiry === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.estimated_expiry) ? x.estimated_expiry : null;
      let days = num(x.days_remaining);
      if (days === null && expiry) days = Math.round((Date.parse(expiry) - todayMs) / (24 * HOUR));
      days = days === null ? 0 : Math.round(days);
      const derived = days < 0 ? 'expired' : days <= 1 ? 'critical' : days <= 3 ? 'soon' : days <= 14 ? 'fresh' : 'stable';
      return {
        name: str(x.name, 120),
        emoji: str(x.emoji, 16) || '🥫',
        purchased_at: str(x.purchased_at, 10) || null,
        estimated_expiry: expiry,
        days_remaining: days,
        urgency: oneOf(x.urgency, URGENCIES, derived),
        storage_tip: str(x.storage_tip, 400),
        recipe_suggestion: str(x.recipe_suggestion, 400) || null,
      };
    });
  const summaryIn = isObj(raw.summary) ? raw.summary : {};
  const countOf = (...u: string[]) => items.filter((i: { urgency: string }) => u.includes(i.urgency)).length;

  const result = {
    items,
    summary: {
      total_tracked: items.length,
      expiring_soon: countOf('critical', 'soon'),
      expired: countOf('expired'),
      fresh: countOf('fresh', 'stable'),
      headline: str(summaryIn.headline, 300),
    },
    weekly_tip: str(raw.weekly_tip, 600),
  };
  await setCached(cacheKey, result, 3 * HOUR);
  return c.json(result);
});

// ── POST /ai/coach ──────────────────────────────────────────────────────────
// Body: { message, history?: [{role:'user'|'assistant', content}], familyGroupId? }
// Returns: { reply: string }   (plain JSON — no streaming)
const MAX_COACH_CHARS = 2000;

aiRoutes.post('/ai/coach', async (c) => {
  const userId = c.get('user').id;
  rateLimit(`coach:${userId}`, 20, 60_000);
  const body = await readJson<{ message?: unknown; history?: unknown; familyGroupId?: unknown }>(c);

  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!message) throw new HttpError(400, 'Please type a message');
  if (message.length > MAX_COACH_CHARS) throw new HttpError(400, `Messages can be at most ${MAX_COACH_CHARS} characters`);

  let familyId: string;
  if (body.familyGroupId) {
    familyId = String(body.familyGroupId);
    await requireFamilyMember(userId, familyId);
  } else {
    // Fall back to the caller's active family (or any family they belong to).
    const row = await queryOne<{ family_id: string }>(
      `SELECT m.family_id FROM family_members m LEFT JOIN profiles p ON p.user_id = m.user_id
        WHERE m.user_id = $1
        ORDER BY (m.family_id = p.active_family_id) DESC NULLS LAST, m.joined_at
        LIMIT 1`,
      [userId],
    );
    if (!row) throw new HttpError(400, 'Join or create a family to use the shopping coach');
    familyId = row.family_id;
  }

  const history = (Array.isArray(body.history) ? body.history : [])
    .filter((h: any) => isObj(h) && (h.role === 'user' || h.role === 'assistant') && typeof h.content === 'string' && h.content.trim())
    .slice(-10)
    .map((h: any) => ({ role: h.role as 'user' | 'assistant', content: (h.content as string).slice(0, MAX_COACH_CHARS) }));

  const fam = await familyContext(familyId);
  const systemPrompt = `You are TrolleyBee's AI shopping coach — a friendly, practical assistant helping families (mostly in India) plan grocery shopping.

Family context:
- Monthly budget: ${fam.budget ? fam.money(fam.budget) : 'not set'}
- Currency: ${fam.currency}
- Family members: ${fam.memberCount || 'unknown'}

Help with: budget planning, shopping lists, meal suggestions, price comparisons, and reducing grocery waste.
Be concise (2-4 sentences unless asked for more). Use the family's currency for prices.
Never make up specific prices — base suggestions on the family's actual budget.
Stay on the topic of groceries, cooking and household shopping; politely decline anything else.`;

  const reply = await withQuota(familyId, async () => {
    const text: string = await chat({
      messages: [{ role: 'system', content: systemPrompt }, ...history, { role: 'user', content: message }],
      temperature: 0.7,
      maxTokens: 400,
    });
    if (!text || !text.trim()) throw incomplete();
    return text.trim();
  });
  return c.json({ reply });
});

// ── GET /ai/predict-list?familyGroupId= ─────────────────────────────────────
// Items bought on 2+ receipts in the last 8 weeks.
// Returns: { predicted: [...], items: [...] } — the same array under both keys
// (`items` is what PredictiveListCard reads; each entry has `name` and `display_name`).
aiRoutes.get('/ai/predict-list', async (c) => {
  const userId = c.get('user').id;
  rateLimit(`predict:${userId}`, 20, 60_000);
  const familyId = c.req.query('familyGroupId');
  const role = await requireFamilyMember(userId, familyId);

  const cacheKey = `predict:${familyId}:${userId}`;
  const cached = await getCached(cacheKey);
  if (cached) return c.json(cached);

  const result = await withQuota(familyId as string, async () => {
    const receipts = await query<{ items: any[]; created_at: Date }>(
      `SELECT r.items, r.created_at FROM receipts r LEFT JOIN grocery_lists l ON l.id = r.list_id
        WHERE r.family_group_id = $1 AND r.created_at > now() - interval '56 days'
          AND (r.list_id IS NULL OR r.user_id = $2 OR ${visibleListSql('l', 2, 3)})
        ORDER BY r.created_at DESC LIMIT 200`,
      [familyId, userId, role],
    );

    const counts = new Map<string, { count: number; displayName: string; category: string }>();
    for (const r of receipts) {
      const seenInThisReceipt = new Set<string>();
      for (const item of Array.isArray(r.items) ? r.items : []) {
        const displayName = str(item?.name, 120);
        const key = str(item?.canonical_name, 120).toLowerCase() || displayName.toLowerCase();
        if (!key || seenInThisReceipt.has(key)) continue;
        seenInThisReceipt.add(key);
        const existing = counts.get(key);
        if (existing) existing.count++;
        else counts.set(key, { count: 1, displayName: displayName || key, category: str(item?.category, 40) || 'other' });
      }
    }

    const predicted = Array.from(counts.entries())
      .filter(([, v]) => v.count >= 2)
      .map(([canonical, v]) => ({
        name: v.displayName,
        display_name: v.displayName,
        canonical_name: canonical,
        category: v.category,
        confidence: Math.min(v.count / Math.max(receipts.length, 1), 1),
        times_purchased: v.count,
      }))
      .sort((a, b) => b.confidence - a.confidence)
      .slice(0, 20);
    return { predicted, items: predicted };
  });

  await setCached(cacheKey, result, HOUR);
  return c.json(result);
});

// ── POST /ai/aisle-order/record ─────────────────────────────────────────────
// Body: { familyGroupId, storeName, items: [{ canonical_name }] in the order they were bought }
// Returns: { ok: true }
aiRoutes.post('/ai/aisle-order/record', async (c) => {
  const userId = c.get('user').id;
  const body = await readJson<{ familyGroupId?: string; storeName?: unknown; items?: unknown }>(c);
  await requireFamilyMember(userId, body.familyGroupId);
  const familyId = body.familyGroupId as string;

  const storeKey = str(body.storeName, 100).toLowerCase();
  const items = Array.isArray(body.items) ? body.items.slice(0, 300) : [];
  if (!storeKey || items.length === 0) return c.json({ ok: true });

  await transaction(async (tx) => {
    await tx.query(
      `INSERT INTO aisle_order (family_group_id, store_key) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [familyId, storeKey],
    );
    const row = await tx.queryOne<{ data: Record<string, number[]> }>(
      `SELECT data FROM aisle_order WHERE family_group_id = $1 AND store_key = $2 FOR UPDATE`,
      [familyId, storeKey],
    );
    const data: Record<string, number[]> = isObj(row?.data) ? (row!.data as Record<string, number[]>) : {};
    items.forEach((item: any, idx: number) => {
      const cn = str(item?.canonical_name, 100);
      if (!cn) return;
      const positions = Array.isArray(data[cn]) ? data[cn] : [];
      positions.push(idx);
      data[cn] = positions.slice(-20); // keep the last 20 observations
    });
    await tx.query(
      `UPDATE aisle_order SET data = $3::jsonb, updated_at = now() WHERE family_group_id = $1 AND store_key = $2`,
      [familyId, storeKey, JSON.stringify(data)],
    );
  });
  return c.json({ ok: true });
});

// ── GET /ai/aisle-order?familyGroupId=&store= ───────────────────────────────
// Returns: { store, order: [{ canonical_name, avg_position }] } sorted by position.
aiRoutes.get('/ai/aisle-order', async (c) => {
  const userId = c.get('user').id;
  const familyId = c.req.query('familyGroupId');
  await requireFamilyMember(userId, familyId);
  const store = c.req.query('store') ?? '';
  const storeKey = store.trim().slice(0, 100).toLowerCase();
  if (!storeKey) return c.json({ store, order: [] });

  const row = await queryOne<{ data: Record<string, number[]> }>(
    `SELECT data FROM aisle_order WHERE family_group_id = $1 AND store_key = $2`,
    [familyId, storeKey],
  );
  const data = isObj(row?.data) ? (row!.data as Record<string, number[]>) : {};
  const order = Object.entries(data)
    .filter(([, positions]) => Array.isArray(positions) && positions.length > 0)
    .map(([canonical_name, positions]) => ({
      canonical_name,
      avg_position: positions.reduce((a, b) => a + b, 0) / positions.length,
    }))
    .sort((a, b) => a.avg_position - b.avg_position);
  return c.json({ store, order });
});

// ── POST /ai/translate-item ─────────────────────────────────────────────────
// Body: { displayName, sourceLanguage?, familyGroupId? }  (family defaults to the active one; used for quota)
// Returns: { translations: { en, hi, ml, ta, te, kn } }
// Translations don't depend on the family, so they are cached globally for 30 days.
const SUPPORTED_LANGUAGES = Object.keys(LANGUAGE_NAMES);

aiRoutes.post('/ai/translate-item', async (c) => {
  const userId = c.get('user').id;
  rateLimit(`translate:${userId}`, 30, 60_000);
  const body = await readJson<{ displayName?: unknown; sourceLanguage?: unknown; familyGroupId?: unknown }>(c);

  const displayName = str(body.displayName, 100);
  if (!displayName) throw new HttpError(400, 'displayName is required');
  const sourceLanguage = cleanLanguage(body.sourceLanguage);

  let familyId: string;
  if (body.familyGroupId) {
    familyId = String(body.familyGroupId);
    await requireFamilyMember(userId, familyId);
  } else {
    const row = await queryOne<{ family_id: string }>(
      `SELECT m.family_id FROM family_members m LEFT JOIN profiles p ON p.user_id = m.user_id
        WHERE m.user_id = $1
        ORDER BY (m.family_id = p.active_family_id) DESC NULLS LAST, m.joined_at
        LIMIT 1`,
      [userId],
    );
    if (!row) throw new HttpError(400, 'Join or create a family to use translations');
    familyId = row.family_id;
  }

  const cacheKey = `translate:${sourceLanguage}:${displayName.toLowerCase()}`;
  const cached = await getCached<{ translations: Record<string, string> }>(cacheKey);
  if (cached) return c.json({ translations: { ...cached.translations, [sourceLanguage]: displayName } });

  const targetLangs = SUPPORTED_LANGUAGES.filter((l) => l !== sourceLanguage);
  const raw = await withQuota(familyId, () =>
    chat({
      messages: [
        {
          role: 'system',
          content: `Translate the grocery item name the user sends into these languages: ${targetLangs.join(', ')}. Return ONLY a JSON object: {"en":"...","hi":"...","ml":"...","ta":"...","te":"...","kn":"..."}. Keep brand names in English. Use common household names, not formal translations.`,
        },
        { role: 'user', content: displayName },
      ],
      json: true,
      temperature: 0,
      maxTokens: 200,
    }),
  );

  const translations: Record<string, string> = {};
  if (isObj(raw)) {
    for (const lang of SUPPORTED_LANGUAGES) {
      const v = str(raw[lang], 100);
      if (v) translations[lang] = v;
    }
  }
  translations[sourceLanguage] = displayName;

  // Only cache a complete answer; an incomplete one is still returned.
  if (SUPPORTED_LANGUAGES.every((l) => translations[l])) {
    await setCached(cacheKey, { translations }, 30 * 24 * HOUR);
  }
  return c.json({ translations });
});

