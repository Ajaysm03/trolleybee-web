/**
 * Receipt scanning (OpenAI vision) and the family's receipt history.
 *
 *   POST   /api/receipt/scan                                 read a receipt photo (1–8 pages)
 *   POST   /api/receipt/history                              save a scanned receipt
 *   GET    /api/receipt/history/:familyGroupId               list saved receipts
 *   DELETE /api/receipt/history/:familyGroupId/:receiptId    delete one
 *
 * Privacy: a receipt that was added to a private list is only shown to people
 * who can see that list (and to whoever scanned it).
 */
import { Hono } from 'hono';
import { query, queryOne } from '../db.js';
import { isUuid, requireFamilyMember, requireListAccess, getUserName, type FamilyRole } from '../lib/access.js';
import { HttpError, rateLimit, readJson, type AppEnv } from '../lib/http.js';
import { chat } from '../lib/openai.js';

export const receiptRoutes = new Hono<AppEnv>();

// ── Shared helpers (also used by ai.ts) ─────────────────────────────────────

export const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English', ml: 'Malayalam', hi: 'Hindi', ta: 'Tamil', te: 'Telugu', kn: 'Kannada',
};

/** Returns a supported language code, falling back to English. */
export function cleanLanguage(lang: unknown): string {
  return typeof lang === 'string' && LANGUAGE_NAMES[lang] ? lang : 'en';
}

/**
 * SQL condition: "the caller can see list `alias`". Mirrors canSeeList() in
 * lib/access.ts. `userParam` / `roleParam` are placeholder numbers, e.g. 2 → $2.
 */
export function visibleListSql(alias: string, userParam: number, roleParam: number): string {
  return `($${roleParam}::text = 'admin' OR cardinality(${alias}.member_ids) = 0
           OR $${userParam}::text = ANY(${alias}.member_ids) OR ${alias}.created_by = $${userParam}::text)`;
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

function toNumberOrNull(v: unknown): number | null {
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) ? round2(n) : null;
}

function cleanText(v: unknown, max: number): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

// ── POST /receipt/scan ──────────────────────────────────────────────────────
// Body: { images: string[] (1–8 data URLs, pages of ONE receipt) | image: string,
//         language?: string, familyGroupId?: string }
// When familyGroupId is sent, scanned lines are matched against unpurchased
// items on the caller's visible, non-archived lists (matched_list_items).

const MAX_IMAGES = 8;
// Vercel rejects request bodies over 4.5 MB before our code runs, so keep a
// little headroom and give a friendly message for anything close to it.
const MAX_SCAN_BYTES = 4_000_000;
const IMAGE_DATA_URL = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const TOO_LARGE_MESSAGE =
  'These photos are too large to scan together. Try fewer pages, or retake the photos a little further away.';

receiptRoutes.post('/receipt/scan', async (c) => {
  const userId = c.get('user').id;
  rateLimit(`scan:${userId}`, 10, 10 * 60_000);

  const declaredSize = Number(c.req.header('content-length') || 0);
  if (declaredSize > MAX_SCAN_BYTES) throw new HttpError(413, TOO_LARGE_MESSAGE);

  const body = await readJson<{ image?: unknown; images?: unknown; language?: unknown; familyGroupId?: unknown }>(c);

  const images: unknown[] = Array.isArray(body.images) && body.images.length > 0
    ? body.images
    : body.image !== undefined ? [body.image] : [];
  if (images.length === 0) throw new HttpError(400, 'Please add a photo of the receipt');
  if (images.length > MAX_IMAGES) throw new HttpError(400, `You can scan up to ${MAX_IMAGES} photos of one receipt`);
  let totalChars = 0;
  for (const img of images) {
    if (typeof img !== 'string' || !IMAGE_DATA_URL.test(img)) {
      throw new HttpError(400, 'Receipt photos must be JPEG, PNG or WebP images');
    }
    totalChars += img.length;
  }
  if (totalChars > MAX_SCAN_BYTES) throw new HttpError(413, TOO_LARGE_MESSAGE);
  const imageList = images as string[];

  // Check family membership before spending money on the AI call.
  let familyId: string | null = null;
  let role: FamilyRole | null = null;
  if (body.familyGroupId !== undefined && body.familyGroupId !== null && body.familyGroupId !== '') {
    familyId = String(body.familyGroupId);
    role = await requireFamilyMember(userId, familyId);
  }

  const language = cleanLanguage(body.language);
  const isMultiPage = imageList.length > 1;
  const multiPageRule = isMultiPage
    ? `
- IMPORTANT: You are given ${imageList.length} images. They are SEQUENTIAL PAGES / PARTS OF ONE SINGLE RECEIPT (a long bill photographed in sections). Treat them as ONE receipt: ONE store_name, ONE date, ONE currency, and ONE continuous list of items combined across all images.
- Do NOT repeat a line item that is visible on more than one image due to overlap between the photos — include it only once.
- Use the subtotal/tax/total from whichever image shows the final bill summary (usually the last one).`
    : '';

  // NOTE: "price" is the LINE TOTAL (quantity × unit price), not the unit price.
  // The rest of the app (grocery_items.price, budgets, spend totals) treats an
  // item's price as the line total, so keep this rule in the prompt.
  const systemPrompt = `You are a receipt/bill OCR parser that handles receipts from any country. Extract grocery items from the receipt image(s). Return ONLY valid JSON with this exact structure:
{
  "store_name": "string or null",
  "date": "YYYY-MM-DD or null",
  "currency": "INR|USD|EUR|AED|SGD or detected currency code",
  "items": [
    {
      "name": "item name in English",
      "local_name": "item name in original language if different from English, else null",
      "quantity": 1,
      "unit": "kg|g|liter|ml|pieces|pack|dozen|bundle",
      "price": 0.00,
      "low_confidence": false
    }
  ],
  "subtotal": null,
  "tax": null,
  "total": null
}

Rules:
- Extract ALL line items from the receipt
- This receipt may show prices in any currency. Extract amounts as numbers only (no currency symbols). Identify the currency from symbols or context (₹/Rs=INR, $=USD, €=EUR, AED=AED, S$=SGD).
- "price" is the LINE TOTAL for that line item (quantity × unit price) as a plain number — NOT the unit price. Example: 3 × 20.00 → "quantity": 3, "price": 60.00
- Preserve exact decimal precision from the receipt (e.g. 12.50, 9.99) — never round to whole numbers
- If quantity is not explicitly stated, default to 1
- Guess the most appropriate unit based on the item type
- Item names should be in English. If the receipt is in ${LANGUAGE_NAMES[language]} or another language, translate item names to English
- Set "low_confidence": true for any item where the name or price was hard to read, ambiguous, or you are guessing — otherwise false
- Include store name and date if visible
- Identify and extract pre-tax subtotal and total separately if visible on the receipt
- Handle GST (India), VAT (EU/UAE), or Sales Tax (US) line items correctly — record them in the "tax" field, not as items
- "total" should be the final bill amount as shown on the receipt (plain number, no currency symbol)${multiPageRule}
- If the image is not a receipt or no items can be extracted, return {"error": "not_a_receipt", "items": []}`;

  const userContent: Array<
    { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string; detail?: 'low' | 'high' | 'auto' } }
  > = imageList.map((url) => ({ type: 'image_url' as const, image_url: { url, detail: 'high' as const } }));
  userContent.push({
    type: 'text',
    text: isMultiPage
      ? `These ${imageList.length} images are pages of ONE receipt. Merge all items into a single structured JSON receipt.`
      : 'Extract all grocery/food items from this receipt. Return structured JSON.',
  });

  const parsed = await chat({
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userContent },
    ],
    json: true,
    temperature: 0.1,
    maxTokens: 3000,
    timeoutMs: 55_000,
  });

  if (!parsed || typeof parsed !== 'object' || parsed.error === 'not_a_receipt' || !Array.isArray(parsed.items)) {
    return c.json({ error: 'not_a_receipt', items: [] });
  }

  // Normalise each line. `price` stays the line total (see prompt above).
  const rawItems = (parsed.items as any[]).slice(0, 300).map((item) => {
    const price = Math.max(0, parseFloat(item?.price) || 0);
    const name = cleanText(item?.name, 200) || 'Unknown Item';
    return {
      name,
      local_name: cleanText(item?.local_name, 200) || null,
      quantity: Math.max(0.01, parseFloat(item?.quantity) || 1),
      unit: cleanText(item?.unit, 30) || 'pieces',
      price: round2(price),
      // Trust the model's flag, but also flag obviously-bad rows.
      low_confidence: Boolean(item?.low_confidence) || price <= 0 || /unknown item/i.test(name),
    };
  });

  // Merge duplicates (same name + unit) into one line, summing quantity and line total.
  const merged = new Map<string, (typeof rawItems)[number]>();
  for (const it of rawItems) {
    const key = `${it.name.toLowerCase()}|${it.unit.toLowerCase()}`;
    const existing = merged.get(key);
    if (existing) {
      existing.quantity = round2(existing.quantity + it.quantity);
      existing.price = round2(existing.price + it.price);
      existing.low_confidence = existing.low_confidence || it.low_confidence;
    } else {
      merged.set(key, { ...it });
    }
  }
  const items = Array.from(merged.values());

  // ── Match scanned lines to unpurchased items on lists the caller can see ──
  const matched_list_items: Array<{ listId: string; listName: string; itemId: string; itemName: string; confidence: number }> = [];
  if (familyId && role && items.length > 0) {
    try {
      const listItems = await query<{ list_id: string; list_name: string; id: string; canonical_name: string; display_name: string }>(
        `SELECT i.id, i.canonical_name, i.display_name, l.id AS list_id, l.name AS list_name
           FROM grocery_items i JOIN grocery_lists l ON l.id = i.list_id
          WHERE l.family_group_id = $1 AND NOT l.is_archived AND NOT i.is_purchased
            AND ${visibleListSql('l', 2, 3)}
          LIMIT 1000`,
        [familyId, userId, role],
      );
      for (const receiptItem of items) {
        for (const li of listItems) {
          const listItemName = li.canonical_name || li.display_name || '';
          if (!listItemName) continue;
          const sim = jaroWinkler(receiptItem.name, listItemName);
          if (sim >= 0.82) {
            matched_list_items.push({
              listId: li.list_id,
              listName: li.list_name,
              itemId: li.id,
              itemName: li.display_name || listItemName,
              confidence: Math.round(sim * 100) / 100,
            });
          }
        }
      }
    } catch (err) {
      console.error('[receipt] list matching failed (non-fatal)', err);
    }
  }

  return c.json({
    store_name: cleanText(parsed.store_name, 120) || null,
    date: typeof parsed.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date) ? parsed.date : null,
    currency: cleanText(parsed.currency, 10) || 'INR',
    items,
    subtotal: toNumberOrNull(parsed.subtotal),
    tax: toNumberOrNull(parsed.tax),
    total: toNumberOrNull(parsed.total),
    page_count: imageList.length,
    matched_list_items,
  });
});

// ── POST /receipt/history ───────────────────────────────────────────────────
// Body: { familyGroupId, storeName?, receiptDate?, items: [{name, quantity, unit, price}],
//         total?, listId? }   (userId / userName / listName from the browser are ignored)
receiptRoutes.post('/receipt/history', async (c) => {
  const userId = c.get('user').id;
  const body = await readJson<{
    familyGroupId?: string; storeName?: unknown; receiptDate?: unknown; items?: unknown; total?: unknown; listId?: unknown;
  }>(c);
  await requireFamilyMember(userId, body.familyGroupId);
  const familyId = body.familyGroupId as string;

  if (body.items !== undefined && !Array.isArray(body.items)) throw new HttpError(400, 'items must be a list');
  const rawItems = (body.items as any[] | undefined) ?? [];
  if (rawItems.length > 300) throw new HttpError(400, 'A receipt can have at most 300 items');
  const items = rawItems.map((it) => ({
    name: cleanText(it?.name, 200) || 'Unknown Item',
    quantity: Math.max(0, parseFloat(it?.quantity) || 1),
    unit: cleanText(it?.unit, 30) || 'pieces',
    price: round2(Math.max(0, parseFloat(it?.price) || 0)), // line total
  }));

  let listId: string | null = null;
  let listName: string | null = null;
  if (body.listId) {
    const { list } = await requireListAccess(userId, String(body.listId));
    if (list.family_group_id !== familyId) throw new HttpError(400, 'That list belongs to a different family');
    listId = list.id;
    listName = `${list.icon} ${list.name}`;
  }

  const receiptDate = typeof body.receiptDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.receiptDate)
    ? body.receiptDate
    : new Date().toISOString().slice(0, 10);
  const givenTotal = toNumberOrNull(body.total);
  const total = givenTotal !== null && givenTotal >= 0 ? givenTotal : round2(items.reduce((s, i) => s + i.price, 0));

  const record = await queryOne(
    `INSERT INTO receipts (family_group_id, user_id, user_name, store_name, receipt_date, items, total, item_count, list_id, list_name)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10)
     RETURNING *`,
    [
      familyId, userId, await getUserName(userId), cleanText(body.storeName, 120) || 'Unknown Store',
      receiptDate, JSON.stringify(items), total, items.length, listId, listName,
    ],
  );
  return c.json(record);
});

// ── GET /receipt/history/:familyGroupId ─────────────────────────────────────
// Newest first (max 200). Hides receipts filed under private lists the caller can't see.
receiptRoutes.get('/receipt/history/:familyGroupId', async (c) => {
  const userId = c.get('user').id;
  const familyId = c.req.param('familyGroupId');
  const role = await requireFamilyMember(userId, familyId);
  const rows = await query(
    `SELECT r.* FROM receipts r
       LEFT JOIN grocery_lists l ON l.id = r.list_id
      WHERE r.family_group_id = $1
        AND (r.list_id IS NULL OR r.user_id = $2 OR ${visibleListSql('l', 2, 3)})
      ORDER BY r.created_at DESC
      LIMIT 200`,
    [familyId, userId, role],
  );
  return c.json(rows);
});

// ── DELETE /receipt/history/:familyGroupId/:receiptId ───────────────────────
// Any family member who can see the receipt may delete it (same as before).
receiptRoutes.delete('/receipt/history/:familyGroupId/:receiptId', async (c) => {
  const userId = c.get('user').id;
  const familyId = c.req.param('familyGroupId');
  const receiptId = c.req.param('receiptId');
  const role = await requireFamilyMember(userId, familyId);
  if (!isUuid(receiptId)) throw new HttpError(404, 'Receipt not found');

  const deleted = await queryOne(
    `DELETE FROM receipts r
      WHERE r.id = $4 AND r.family_group_id = $1
        AND (r.list_id IS NULL OR r.user_id = $2 OR EXISTS (
              SELECT 1 FROM grocery_lists l WHERE l.id = r.list_id AND ${visibleListSql('l', 2, 3)}))
      RETURNING r.id`,
    [familyId, userId, role, receiptId],
  );
  if (!deleted) throw new HttpError(404, 'Receipt not found');
  return c.json({ success: true });
});

// ── Jaro-Winkler string similarity (0..1), used for receipt → list matching ──
function jaroWinkler(a: string, b: string): number {
  a = a.toLowerCase();
  b = b.toLowerCase();
  if (a === b) return 1;
  const len1 = a.length, len2 = b.length;
  if (len1 === 0 || len2 === 0) return 0;
  const matchDist = Math.max(Math.floor(Math.max(len1, len2) / 2) - 1, 0);
  const aMatches = new Array<boolean>(len1).fill(false);
  const bMatches = new Array<boolean>(len2).fill(false);
  let matches = 0;
  for (let i = 0; i < len1; i++) {
    const start = Math.max(0, i - matchDist);
    const end = Math.min(i + matchDist + 1, len2);
    for (let j = start; j < end; j++) {
      if (bMatches[j] || a[i] !== b[j]) continue;
      aMatches[i] = true;
      bMatches[j] = true;
      matches++;
      break;
    }
  }
  if (matches === 0) return 0;
  let k = 0, transpositions = 0;
  for (let i = 0; i < len1; i++) {
    if (!aMatches[i]) continue;
    while (!bMatches[k]) k++;
    if (a[i] !== b[k]) transpositions++;
    k++;
  }
  const jaro = (matches / len1 + matches / len2 + (matches - transpositions / 2) / matches) / 3;
  let prefix = 0;
  for (let i = 0; i < Math.min(4, len1, len2); i++) {
    if (a[i] === b[i]) prefix++;
    else break;
  }
  return jaro + prefix * 0.1 * (1 - jaro);
}
