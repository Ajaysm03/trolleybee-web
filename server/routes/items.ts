/**
 * Grocery items. Every route checks the caller can see the item's list.
 *
 * `price` is the LINE TOTAL for the whole quantity (not a per-unit price).
 * Whenever a list's items change, grocery_lists.updated_at is bumped so the
 * app can poll for changes.
 */
import { Hono } from 'hono';
import { query, queryOne, transaction } from '../db.js';
import { getUserName, isUuid, logActivity, requireItemAccess, requireListAccess, type ListRow } from '../lib/access.js';
import { HttpError, readJson, type AppEnv } from '../lib/http.js';
import { chat, isOpenAIConfigured } from '../lib/openai.js';

export const itemRoutes = new Hono<AppEnv>();

// ── Constants & validation helpers ──────────────────────────────────────────

const CATEGORIES = [
  'dairy', 'grains', 'vegetables', 'fruits', 'meat', 'seafood', 'beverages', 'snacks',
  'spices', 'bakery', 'frozen', 'household', 'personal_care', 'baby', 'other',
];
const LANGUAGES = ['en', 'hi', 'ml', 'ta', 'te', 'kn'];

/** Days until a freshly bought item expires, by category (same table as before). */
const EXPIRY_DAYS: Record<string, number> = {
  dairy: 5, meat: 3, seafood: 3, vegetables: 7, fruits: 7,
  bakery: 4, beverages: 30, snacks: 30, frozen: 30,
  grains: 180, spices: 365, household: 365, personal_care: 365, baby: 365, other: 14,
};
const expiryDays = (category: string | null | undefined) => EXPIRY_DAYS[category ?? 'other'] ?? 14;

const MAX_PRICE = 9_999_999_999; // numeric(12,2)
const MAX_QUANTITY = 9_999_999; // numeric(10,3)
const MAX_BULK = 200;

const bad = (msg: string) => new HttpError(400, msg);

function str(value: unknown, field: string, max: number, opts: { required?: boolean } = {}): string | undefined {
  if (value === undefined || value === null) {
    if (opts.required) throw bad(`${field} is required`);
    return undefined;
  }
  if (typeof value !== 'string') throw bad(`${field} must be text`);
  const v = value.trim();
  if (opts.required && !v) throw bad(`${field} is required`);
  if (v.length > max) throw bad(`${field} is too long`);
  return v;
}

/** Text that may be cleared: null or "" → null. */
function nullableStr(value: unknown, field: string, max: number): string | null {
  if (value === null || value === '') return null;
  return str(value, field, max) || null;
}

function quantity(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > MAX_QUANTITY) {
    throw bad('Quantity must be a positive number');
  }
  return value;
}

function price(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > MAX_PRICE) {
    throw bad('Price must be a positive number');
  }
  return Math.round(value * 100) / 100;
}

function category(value: unknown): string {
  if (typeof value !== 'string' || !CATEGORIES.includes(value)) throw bad('Unknown category');
  return value;
}

function date(value: unknown, field: string): Date | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string' || value.length > 40) throw bad(`${field} must be a date`);
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) throw bad(`${field} must be a date`);
  return d;
}

function translations(value: unknown): Record<string, string> | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'object' || Array.isArray(value)) throw bad('display_name_translations must be an object');
  const out: Record<string, string> = {};
  for (const [lang, text] of Object.entries(value as Record<string, unknown>)) {
    if (LANGUAGES.includes(lang) && typeof text === 'string' && text.trim() && text.length <= 200) out[lang] = text.trim();
  }
  return Object.keys(out).length ? out : null;
}

async function touchList(listId: string) {
  await query(`UPDATE grocery_lists SET updated_at = now() WHERE id = $1`, [listId]);
}

/** Sorts items by the list's saved order; items not in it go last, oldest first. */
function sortItems<T extends { id: string; created_at: Date | string }>(items: T[], order: string[] | null | undefined): T[] {
  const byCreated = (a: T, b: T) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
  const pos = new Map((order ?? []).map((id, i) => [id, i]));
  return [...items].sort((a, b) => {
    const ai = pos.get(a.id);
    const bi = pos.get(b.id);
    if (ai !== undefined && bi !== undefined) return ai - bi;
    if (ai !== undefined) return -1;
    if (bi !== undefined) return 1;
    return byCreated(a, b);
  });
}

// ── AI helpers (never fail the request) ─────────────────────────────────────

async function aiNormalize(displayName: string): Promise<{ canonical_name?: string; category?: string }> {
  try {
    const out = await chat({
      json: true,
      temperature: 0,
      maxTokens: 60,
      timeoutMs: 8_000,
      messages: [
        {
          role: 'system',
          content:
            'You are a grocery item normalizer. Given an item name, return ONLY valid JSON with two fields: ' +
            '"canonical_name" (corrected spelling, lowercase, singular) and "category" (one of: ' +
            CATEGORIES.join(', ') + '). No markdown, no explanation.',
        },
        { role: 'user', content: displayName },
      ],
    });
    return {
      canonical_name: typeof out?.canonical_name === 'string' && out.canonical_name.trim() ? out.canonical_name.trim().toLowerCase().slice(0, 200) : undefined,
      category: typeof out?.category === 'string' && CATEGORIES.includes(out.category) ? out.category : undefined,
    };
  } catch (err) {
    console.error('[items] AI normalise failed (item still added)', err);
    return {};
  }
}

async function aiTranslate(displayName: string, language: string): Promise<Record<string, string> | null> {
  try {
    const targets = LANGUAGES.filter((l) => l !== language);
    const out = await chat({
      json: true,
      temperature: 0,
      maxTokens: 150,
      timeoutMs: 8_000,
      messages: [
        {
          role: 'system',
          content:
            `Translate this grocery item name into these languages: ${targets.join(', ')}. ` +
            'Return ONLY valid JSON: {"en":"...","hi":"...","ml":"...","ta":"...","te":"...","kn":"..."}. ' +
            'Keep brand names in English. Use common household names, not formal translations.',
        },
        { role: 'user', content: displayName },
      ],
    });
    const result = translations(out) ?? {};
    result[language] = displayName;
    return result;
  } catch (err) {
    console.error('[items] AI translate failed (item still added)', err);
    return null;
  }
}

// ── Routes ──────────────────────────────────────────────────────────────────

// GET /items/:listId → items in the list's saved order
itemRoutes.get('/items/:listId', async (c) => {
  const { list } = await requireListAccess(c.get('user').id, c.req.param('listId'));
  const items = await query(`SELECT * FROM grocery_items WHERE list_id = $1 ORDER BY created_at`, [list.id]);
  return c.json(sortItems(items, list.item_order));
});

// PUT /items/reorder — { listId, itemIds } → { success: true }
// The ids are merged into the saved order: they take the positions those items
// already had (in the given order); every other item keeps its place.
// (Registered before PUT /items/:itemId so "reorder" is not taken as an id.)
itemRoutes.put('/items/reorder', async (c) => {
  const userId = c.get('user').id;
  const body = await readJson<{ listId?: string; itemIds?: unknown }>(c);
  const { list } = await requireListAccess(userId, body.listId);
  if (!Array.isArray(body.itemIds) || body.itemIds.length > 5000 || !body.itemIds.every(isUuid)) {
    throw bad('itemIds must be an array of item ids');
  }
  const given = [...new Set(body.itemIds as string[])];

  await transaction(async (tx) => {
    const locked = await tx.queryOne<Pick<ListRow, 'item_order'>>(
      `SELECT item_order FROM grocery_lists WHERE id = $1 FOR UPDATE`,
      [list.id],
    );
    const items = await tx.query<{ id: string; created_at: Date }>(
      `SELECT id, created_at FROM grocery_items WHERE list_id = $1`,
      [list.id],
    );
    const current = sortItems(items, locked?.item_order).map((i) => i.id);
    const inList = new Set(current);
    const moving = given.filter((id) => inList.has(id));
    const movingSet = new Set(moving);
    let next = 0;
    const merged = current.map((id) => (movingSet.has(id) ? moving[next++] : id));
    await tx.query(`UPDATE grocery_lists SET item_order = $2::uuid[], updated_at = now() WHERE id = $1`, [list.id, merged]);
  });

  return c.json({ success: true });
});

// POST /items — { list_id, display_name, canonical_name?, quantity?, unit?, category?,
//                 brand?, price?, notes?, expires_at?, language? } → item
itemRoutes.post('/items', async (c) => {
  const userId = c.get('user').id;
  const body = await readJson<Record<string, unknown>>(c);
  const { list } = await requireListAccess(userId, body.list_id as string);

  const displayName = str(body.display_name, 'display_name', 200, { required: true })!;
  let canonicalName = (str(body.canonical_name, 'canonical_name', 200) || displayName).toLowerCase();
  const clientCategory = body.category === undefined || body.category === null ? undefined : category(body.category);
  let itemCategory = clientCategory ?? 'other';
  const qty = body.quantity === undefined || body.quantity === null ? 1 : quantity(body.quantity);
  const unit = str(body.unit, 'unit', 30) || 'pieces';
  const brand = nullableStr(body.brand, 'brand', 100);
  const linePrice = price(body.price);
  const notes = nullableStr(body.notes, 'notes', 1000);
  const expiresAt = date(body.expires_at, 'expires_at');
  const language = typeof body.language === 'string' && LANGUAGES.includes(body.language) ? body.language : 'en';
  let nameTranslations = translations(body.display_name_translations);

  // AI: tidy spelling / pick a category, and translate non-English names.
  if (isOpenAIConfigured()) {
    const [norm, tr] = await Promise.all([
      aiNormalize(displayName),
      language !== 'en' ? aiTranslate(displayName, language) : Promise.resolve(null),
    ]);
    if (norm.canonical_name) canonicalName = norm.canonical_name;
    // A specific category chosen by the app wins over the AI's guess.
    if (norm.category && (!clientCategory || clientCategory === 'other')) itemCategory = norm.category;
    if (tr) nameTranslations = tr;
  }

  const userName = await getUserName(userId);
  const item = await queryOne(
    `INSERT INTO grocery_items
       (list_id, canonical_name, display_name, display_name_translations, quantity, unit, category,
        brand, price, notes, expires_at, created_by, created_by_name)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     RETURNING *`,
    [list.id, canonicalName, displayName, nameTranslations ? JSON.stringify(nameTranslations) : null,
      qty, unit, itemCategory, brand, linePrice, notes, expiresAt, userId, userName],
  );
  await touchList(list.id);

  await logActivity({
    family_group_id: list.family_group_id,
    type: 'item_added',
    item_name: displayName,
    list_id: list.id,
    list_name: list.name,
    user_id: userId,
    user_name: userName,
  });

  return c.json(item);
});

// POST /items/bulk — { items: [{ list_id, display_name, ..., is_purchased?, purchased_at? }] } → item[]
// Used by voice/quick add and receipt import (which adds already-purchased items).
itemRoutes.post('/items/bulk', async (c) => {
  const userId = c.get('user').id;
  const body = await readJson<{ items?: unknown }>(c);
  if (!Array.isArray(body.items) || body.items.length === 0) throw bad('items must be a non-empty array');
  if (body.items.length > MAX_BULK) throw bad(`You can add at most ${MAX_BULK} items at once`);

  // Check access once per list.
  const lists = new Map<string, ListRow>();
  for (const raw of body.items as Record<string, unknown>[]) {
    if (!raw || typeof raw !== 'object') throw bad('Each item must be an object');
    const listId = raw.list_id as string;
    if (!lists.has(listId)) lists.set(listId, (await requireListAccess(userId, listId)).list);
  }

  const now = Date.now();
  const rows = (body.items as Record<string, unknown>[]).map((raw) => {
    const displayName = str(raw.display_name, 'display_name', 200) || str(raw.canonical_name, 'canonical_name', 200) || '';
    if (!displayName) throw bad('Each item needs a name');
    const cat = raw.category === undefined || raw.category === null ? 'other' : category(raw.category);
    const isPurchased = raw.is_purchased === true;
    let purchasedAt: Date | null = null;
    if (isPurchased) {
      purchasedAt = date(raw.purchased_at, 'purchased_at') ?? new Date(now);
      // No purchases in the future (allow a day for time zones).
      if (purchasedAt.getTime() > now + 86_400_000) purchasedAt = new Date(now);
    }
    const expiresAt = date(raw.expires_at, 'expires_at') ??
      (purchasedAt ? new Date(purchasedAt.getTime() + expiryDays(cat) * 86_400_000) : null);
    return {
      list_id: raw.list_id as string,
      canonical_name: (str(raw.canonical_name, 'canonical_name', 200) || displayName).toLowerCase(),
      display_name: displayName,
      translations: translations(raw.display_name_translations),
      quantity: raw.quantity === undefined || raw.quantity === null ? 1 : quantity(raw.quantity),
      unit: str(raw.unit, 'unit', 30) || 'pieces',
      category: cat,
      brand: nullableStr(raw.brand, 'brand', 100),
      price: price(raw.price),
      notes: nullableStr(raw.notes, 'notes', 1000),
      is_purchased: isPurchased,
      purchased_at: purchasedAt,
      expires_at: expiresAt,
    };
  });

  const userName = await getUserName(userId);
  const created = await transaction(async (tx) => {
    const out: any[] = [];
    for (const r of rows) {
      out.push(await tx.queryOne(
        `INSERT INTO grocery_items
           (list_id, canonical_name, display_name, display_name_translations, quantity, unit, category,
            brand, price, notes, is_purchased, purchased_by, purchased_by_name, purchased_at, expires_at,
            created_by, created_by_name)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
         RETURNING *`,
        [r.list_id, r.canonical_name, r.display_name, r.translations ? JSON.stringify(r.translations) : null,
          r.quantity, r.unit, r.category, r.brand, r.price, r.notes, r.is_purchased,
          r.is_purchased ? userId : null, r.is_purchased ? userName : null, r.purchased_at, r.expires_at,
          userId, userName],
      ));
    }
    await tx.query(`UPDATE grocery_lists SET updated_at = now() WHERE id = ANY($1::uuid[])`, [[...lists.keys()]]);
    return out;
  });

  return c.json(created);
});

// PUT /items/:itemId/toggle — { is_purchased?: boolean } → item
// With is_purchased the call is idempotent; without it the state is flipped.
itemRoutes.put('/items/:itemId/toggle', async (c) => {
  const userId = c.get('user').id;
  const { item, list } = await requireItemAccess(userId, c.req.param('itemId'));
  const body = await readJson<{ is_purchased?: unknown }>(c);
  if (body.is_purchased !== undefined && typeof body.is_purchased !== 'boolean') {
    throw bad('is_purchased must be true or false');
  }
  const target = typeof body.is_purchased === 'boolean' ? body.is_purchased : !item.is_purchased;
  if (item.is_purchased === target) return c.json(item); // already in that state

  let updated;
  if (target) {
    const userName = await getUserName(userId);
    updated = await queryOne(
      `UPDATE grocery_items
          SET is_purchased = true, purchased_by = $2, purchased_by_name = $3, purchased_at = now(),
              expires_at = COALESCE(expires_at, now() + make_interval(days => $4)), updated_at = now()
        WHERE id = $1 AND is_purchased = false
        RETURNING *`,
      [item.id, userId, userName, expiryDays(item.category)],
    );
    if (updated) {
      await logActivity({
        family_group_id: list.family_group_id,
        type: 'item_purchased',
        item_name: updated.display_name,
        list_id: list.id,
        list_name: list.name,
        user_id: userId,
        user_name: userName,
      });
    }
  } else {
    updated = await queryOne(
      `UPDATE grocery_items
          SET is_purchased = false, purchased_by = NULL, purchased_by_name = NULL, purchased_at = NULL,
              expires_at = NULL, updated_at = now()
        WHERE id = $1 AND is_purchased = true
        RETURNING *`,
      [item.id],
    );
  }
  // Someone else changed it at the same moment → return the current state.
  if (!updated) return c.json(await queryOne(`SELECT * FROM grocery_items WHERE id = $1`, [item.id]));

  await touchList(list.id);
  return c.json(updated);
});

// PUT /items/:itemId — any of { display_name, canonical_name, quantity, unit, category,
// brand, price, notes, expires_at, display_name_translations } → item.
// Sending null for brand / price / notes / expires_at / display_name_translations clears it.
itemRoutes.put('/items/:itemId', async (c) => {
  const userId = c.get('user').id;
  const { item, list } = await requireItemAccess(userId, c.req.param('itemId'));
  const body = await readJson<Record<string, unknown>>(c);
  const has = (k: string) => Object.prototype.hasOwnProperty.call(body, k) && body[k] !== undefined;

  // Column names come from this fixed list only — never from the request.
  const set: Array<[column: string, value: unknown]> = [];
  if (has('display_name')) set.push(['display_name', str(body.display_name, 'display_name', 200, { required: true })]);
  if (has('canonical_name')) set.push(['canonical_name', (str(body.canonical_name, 'canonical_name', 200) ?? '').toLowerCase()]);
  if (has('quantity')) set.push(['quantity', quantity(body.quantity)]);
  if (has('unit')) set.push(['unit', str(body.unit, 'unit', 30, { required: true })]);
  if (has('category')) set.push(['category', category(body.category)]);
  if (has('brand')) set.push(['brand', nullableStr(body.brand, 'brand', 100)]);
  if (has('price')) set.push(['price', price(body.price)]);
  if (has('notes')) set.push(['notes', nullableStr(body.notes, 'notes', 1000)]);
  if (has('expires_at')) set.push(['expires_at', date(body.expires_at, 'expires_at')]);
  if (has('display_name_translations')) {
    const tr = translations(body.display_name_translations);
    set.push(['display_name_translations', tr ? JSON.stringify(tr) : null]);
  }

  if (set.length === 0) return c.json(item);

  const assignments = set.map(([col], i) => `${col} = $${i + 2}`).join(', ');
  const updated = await queryOne(
    `UPDATE grocery_items SET ${assignments}, updated_at = now() WHERE id = $1 RETURNING *`,
    [item.id, ...set.map(([, v]) => v)],
  );
  await touchList(list.id);
  return c.json(updated);
});

// DELETE /items/:itemId → { success: true }
itemRoutes.delete('/items/:itemId', async (c) => {
  const userId = c.get('user').id;
  const { item, list } = await requireItemAccess(userId, c.req.param('itemId'));
  await query(`DELETE FROM grocery_items WHERE id = $1`, [item.id]);
  await query(
    `UPDATE grocery_lists SET item_order = array_remove(item_order, $2::uuid), updated_at = now() WHERE id = $1`,
    [list.id, item.id],
  );
  await logActivity({
    family_group_id: list.family_group_id,
    type: 'item_deleted',
    item_name: item.display_name,
    list_id: list.id,
    list_name: list.name,
    user_id: userId,
    user_name: await getUserName(userId),
  });
  return c.json({ success: true });
});
