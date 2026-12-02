# TrolleyBee — Backend Schema Documentation

**Document version:** 1.0
**Last updated:** May 2026
**Source files:**
- `supabase/functions/server/index.tsx` (1,716 lines — Hono app)
- `supabase/functions/server/kv_store.tsx` (86 lines — KV helper)

**Function name:** `make-server-22eacafe`
**Base URL:** `https://vficvkicmazigttbwjir.supabase.co/functions/v1/make-server-22eacafe`
**Runtime:** Deno + Hono on Supabase Edge Functions.

---

## 1. Database Schema

### 1.1 Physical layer (one table)

```sql
CREATE TABLE kv_store_22eacafe (
  key   TEXT  PRIMARY KEY,
  value JSONB NOT NULL
);
```

There is **no** relational schema. All app data lives in this single KV table; logical "tables" are key namespaces.

The KV helper exposes:

```ts
get(key: string): Promise<any | null>
set(key: string, value: any): Promise<void>
del(key: string): Promise<void>
getByPrefix(prefix: string): Promise<any[]>   // WHERE key LIKE 'prefix%'
```

### 1.2 Logical namespaces (entities)

```
user:{userId}                         → AppUser
family:{familyId}                     → FamilyGroup
invite:{INVITE_CODE_UPPER}            → InviteRef
family_members:{familyId}             → string[] (userIds)
former_members:{familyId}             → { [userId]: FormerMember }
family_monthly_budget:{familyId}      → MonthlyBudget
list:{familyGroupId}:{listId}         → GroceryList
list_order:{listId}                   → string[] (itemIds, custom order)
item:{listId}:{itemId}                → GroceryItem
receipt:{familyGroupId}:{receiptId}   → ReceiptHistoryEntry
```

### 1.3 Storage bucket

| Bucket | Visibility | Purpose | Path scheme |
|---|---|---|---|
| `make-22eacafe-avatars` | private | User avatars | `{userId}/avatar_{timestamp}.{jpg\|png}` |

URLs are issued as **1-year signed URLs** (`60 × 60 × 24 × 365` seconds).

---

## 2. Entity Relationship Diagram

```mermaid
erDiagram
    USER ||--o{ FAMILY : "creator/member"
    FAMILY ||--o{ LIST : "contains"
    LIST ||--o{ ITEM : "contains"
    LIST }o--|| USER : "created_by"
    ITEM }o--|| USER : "created_by"
    ITEM }o--o| USER : "purchased_by"
    FAMILY ||--o{ RECEIPT : "history"
    USER ||--o| AVATAR : "stored in bucket"
    FAMILY ||--|| INVITE : "1 active code"
    FAMILY ||--o| MONTHLY_BUDGET : "0 or 1"
    FAMILY ||--o{ FORMER_MEMBER : "snapshots"

    USER {
      string id PK
      string name
      string email
      string avatar
      bool avatar_custom
      string language
      string theme_preference
      string family_group_id FK
      string role
      string created_at
    }
    FAMILY {
      string id PK
      string name
      string created_by FK
      string invite_code
      string created_at
    }
    LIST {
      string id PK
      string family_group_id FK
      string name
      string icon
      bool is_archived
      string created_by FK
      string created_by_name
      string[] member_ids
      number budget
      string created_at
    }
    ITEM {
      string id PK
      string list_id FK
      string canonical_name
      string display_name
      number quantity
      string unit
      string category
      string brand
      number price
      string notes
      bool is_purchased
      string created_by FK
      string created_by_name
      string purchased_by FK
      string purchased_by_name
      string created_at
      string purchased_at
    }
    RECEIPT {
      string id PK
      string family_group_id FK
      string user_id FK
      string user_name
      string store_name
      string receipt_date
      object[] items
      number total
      number item_count
      string list_id
      string list_name
      string created_at
    }
```

> "FK" is *logical* — there are no enforced foreign keys at the DB level.

---

## 3. Data Models

### 3.1 `AppUser` (`user:{id}`)
| Field | Type | Notes |
|---|---|---|
| id | string | 16-char hex |
| name | string | display name |
| email | string | from Supabase Auth |
| avatar | string\|null | signed URL for custom, or OAuth picture URL |
| avatar_custom | boolean | true if user uploaded their own; suppresses OAuth sync |
| language | string | `'en'\|'ml'\|'hi'\|'ta'\|'te'\|'kn'` (default `'en'`) |
| theme_preference | string | `'light'\|'dark'\|'system'` (default `'system'`) |
| family_group_id | string\|null | one-family-at-a-time |
| role | string | `'admin'\|'member'` |
| created_at | string | ISO 8601 |

### 3.2 `FamilyGroup` (`family:{id}`)
| Field | Type | Notes |
|---|---|---|
| id | string | 16-char hex |
| name | string | |
| created_by | string | userId of current admin |
| invite_code | string | 6 chars from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, stored uppercase |
| created_at | string | |

### 3.3 `InviteRef` (`invite:{CODE}`)
| Field | Type |
|---|---|
| family_id | string |
| family_name | string |
| created_by | string |
| created_at | string |

### 3.4 `family_members:{familyId}` → `string[]`
Plain array of userIds (admin + members).

### 3.5 `former_members:{familyId}` → `{[userId]: FormerMember}`
| Field | Type |
|---|---|
| name | string |
| email | string |
| avatar | string\|null |
| removedAt | string |

### 3.6 `MonthlyBudget` (`family_monthly_budget:{familyId}`)
| Field | Type |
|---|---|
| amount | number\|null (≤ 0 stored as null) |
| updated_at | string |
| updated_by | string |

### 3.7 `GroceryList` (`list:{familyGroupId}:{listId}`)
| Field | Type | Notes |
|---|---|---|
| id | string | |
| name | string | |
| icon | string | emoji default `🛒` |
| family_group_id | string | |
| is_archived | boolean | |
| created_by | string | |
| created_by_name | string | |
| created_at | string | |
| item_count | number | written on mutation; **recomputed on GET** |
| purchased_count | number | same |
| member_ids | string[] | list creator always in this list |
| budget | number\|null | ≤ 0 stored as null |

### 3.8 `list_order:{listId}` → `string[]`
Item ids in the user's chosen order. Optional; if absent, items render by `created_at` asc.

### 3.9 `GroceryItem` (`item:{listId}:{itemId}`)
| Field | Type | Notes |
|---|---|---|
| id | string | |
| list_id | string | |
| canonical_name | string | lowercase grouping key |
| display_name | string | user-facing |
| quantity | number | default 1 |
| unit | string | default `'pcs'` |
| category | string | enum: dairy, grains, vegetables, fruits, meat, seafood, beverages, snacks, spices, bakery, frozen, household, personal_care, baby, other |
| brand | string\|null | |
| price | number\|null | |
| notes | string\|null | |
| is_purchased | boolean | |
| created_by | string | |
| created_by_name | string | |
| purchased_by | string\|null | |
| purchased_by_name | string\|null | |
| created_at | string | |
| purchased_at | string\|null | |

### 3.10 `ReceiptHistoryEntry` (`receipt:{familyGroupId}:{receiptId}`)
| Field | Type |
|---|---|
| id | string |
| family_group_id | string |
| user_id | string |
| user_name | string |
| store_name | string |
| receipt_date | string |
| items | object[] |
| total | number |
| item_count | number |
| list_id | string\|null |
| list_name | string\|null |
| created_at | string |

---

## 4. API Endpoints

### 4.1 Conventions
- All endpoints prefixed with the function path; relative paths shown below.
- All responses are JSON with `Content-Type: application/json`.
- All errors share `{ error: string }`.
- All requests carry `Authorization: Bearer <anon-key>` (HS256 JWT).
- Caller identity is **not** verified from the JWT today; mutation endpoints accept `userId` / `requesterId` from the URL or body.

### 4.2 Health

**`GET /health`** — Liveness probe.
- Response: `{ status: "ok" }`.

### 4.3 Auth

**`POST /auth/signup`**
- Body:
  ```json
  { "email": "user@example.com", "password": "string", "name": "Display Name" }
  ```
- Response 200:
  ```json
  { "user": { "id": "...", "name": "...", "email": "...", "role": "admin", ... } }
  ```
- Behaviour: creates `auth.users` row with `email_confirm: true` and writes initial profile.
- Errors: 400 missing fields; 500 on Supabase Auth failure.

### 4.4 User

**`POST /user/ensure`** — Idempotent profile creator. Used after OAuth or signup.
- Body:
  ```json
  { "id": "user-uuid", "email": "user@example.com", "name": "Optional", "avatar_url": "https://..." }
  ```
- Response: full user profile (creates if missing; syncs name/avatar from OAuth if `avatar_custom` is false).
- Errors: 400 missing `id`; 500 on KV failure.

**`GET /user/:userId`** — Fetch profile.
- Response: user object.
- Errors: 404 if missing.

**`PUT /user/:userId`** — Shallow-merge updates.
- Body: any subset of user fields (e.g. `{ name }`, `{ language: 'ml' }`, `{ theme_preference: 'dark' }`).
- Response: updated user.

**`POST /user/:userId/avatar`** — Upload avatar to private bucket.
- Body:
  ```json
  { "imageBase64": "data:image/jpeg;base64,..." | "raw_base64_string" }
  ```
- Behaviour: deletes prior avatar files for the user, uploads new file, creates a 1-year signed URL, stores it in `user.avatar`, sets `avatar_custom = true`.
- Response: updated user.

### 4.5 Family

**`POST /family`** — Create family group.
- Body: `{ name, userId }`.
- Generates 16-char family id + 6-char invite code.
- Sets creator's `role='admin'`, `family_group_id=newId`.
- Response: `{ family, members: [admin] }`.

**`POST /family/join`** — Join via invite code.
- Body: `{ inviteCode, userId }`.
- Invite code upper-cased before lookup.
- Sets joiner's `role='member'`, `family_group_id`.
- Response: `{ family, members }`.
- Errors: 404 invalid code.

**`GET /family/:familyId`**
- Response:
  ```json
  {
    "family": { ... },
    "members": [ { "id": "...", "name": "...", "role": "admin", "avatar": "..." }, ... ],
    "formerMembers": [ { "id": "...", "name": "...", "removedAt": "..." }, ... ]
  }
  ```

**`DELETE /family/:familyId/members/:memberId`** — Admin removes a member.
- Body: `{ requesterId }`.
- Authorization: requester must be `role='admin'` in same family; cannot self-remove.
- Behaviour: snapshots member to `former_members:{familyId}`; strips them from all list `member_ids`; if removed user owned lists, ownership transfers to the requesting admin; resets removed user's role to `admin` and clears `family_group_id`.

**`PUT /family/:familyId/transfer-admin`**
- Body: `{ requesterId, newAdminId }`.
- Authorization: requester must be current admin.
- Swaps roles and updates `family.created_by`.

**`GET /family/:familyId/monthly-budget`**
- Response: `{ amount: number|null, updated_at, updated_by }`.

**`PUT /family/:familyId/monthly-budget`** — Admin-only.
- Body: `{ amount, userId }`. `amount <= 0` stores null ("no budget").
- Errors: 403 if requester is not admin.

### 4.6 Lists

**`GET /lists/:familyGroupId`** — All lists for a family, with computed counts. Sorted by `created_at` desc.

**`POST /lists`**
- Body: `{ name, icon?, familyGroupId, createdBy, createdByName, memberIds? }`.
- Creator is always forced into `member_ids`.
- Response: created list.

**`PUT /lists/:listId/members`**
- Body: `{ familyGroupId, requesterId, memberIds }`.
- Authorization: requester must be list creator OR family admin.
- Creator is always re-prepended to `member_ids`.

**`PUT /lists/:listId/archive`**
- Body: `{ familyGroupId? }`.
- Sets `is_archived = true`.

**`PUT /lists/:listId/unarchive`**
- Body: `{ familyGroupId? }`.
- Sets `is_archived = false`.

**`DELETE /lists/:listId`** *(`?family_group_id=...` query param)*
- Cascades all `item:{listId}:*` keys.
- ⚠ Does not clean up `list_order:{listId}`.

**`PUT /lists/:listId/budget`**
- Body: `{ familyGroupId, budget }`. `budget <= 0` → null.
- ⚠ **No admin/creator check** in current implementation — known gap.

### 4.7 Items

**`GET /items/:listId`** — Items sorted by `created_at` asc, then re-sorted by `list_order:{listId}` if present.

**`PUT /items/reorder`**
- Body: `{ listId, itemIds }`. Persists custom order.

**`POST /items`** — Create one item.
- Body example:
  ```json
  {
    "list_id": "...",
    "display_name": "Milk",
    "canonical_name": "milk",
    "quantity": 2,
    "unit": "L",
    "category": "dairy",
    "created_by": "...",
    "created_by_name": "Ajay"
  }
  ```
- `is_purchased` is forced to `false`.

**`POST /items/bulk`** — Used by receipt import.
- Body: `{ items: [ItemPayload, ...] }`.
- Honors caller-supplied `is_purchased`, `purchased_at`, `purchased_by`, `purchased_by_name` (so receipt scans can record retrospective purchases).

**`PUT /items/:itemId/toggle`**
- Body: `{ is_purchased, purchased_by, purchased_by_name, list_id? }`. Stamps `purchased_at`.

**`PUT /items/:itemId`** — Shallow-merge updates. Strips `list_id` from updates.

**`DELETE /items/:itemId`** *(`?list_id=...`)* — Hard delete.

### 4.8 Receipts

**`POST /receipt/scan`** — OpenAI GPT-4o-mini vision OCR.
- Body: `{ image: "base64", language: "en" }`.
- Response success:
  ```json
  {
    "store_name": "DMart",
    "date": "2026-05-01",
    "currency": "INR",
    "items": [
      { "display_name": "Onion 1kg", "canonical_name": "onion", "quantity": 1, "unit": "kg", "price": 35 },
      ...
    ],
    "subtotal": 235,
    "tax": 0,
    "total": 235
  }
  ```
- Response when not a receipt: `200 { "error": "not_a_receipt", "items": [] }` (intentionally a 200 to differentiate from server errors).
- Errors: 503 if `OPENAI_API_KEY` missing.

**`POST /receipt/history`** — Persist a scanned receipt.
- Body: `{ familyGroupId, userId, userName, storeName, receiptDate, items, total, listId?, listName? }`.

**`GET /receipt/history/:familyGroupId`** — Sorted by `created_at` desc.

**`DELETE /receipt/history/:familyGroupId/:receiptId`** — Hard delete.

### 4.9 AI

**`POST /ai/budget-advisor`**
- Body: `{ familyGroupId, language }`.
- Aggregates current-month + last-month spend, category totals, and store totals from receipts; asks GPT-4o-mini for 4–6 tips.
- Response:
  ```json
  {
    "tips": ["...", "..."],
    "summary": "...",
    "spending": { "currentMonth": 12500, "lastMonth": 14200, "byCategory": {...}, "byStore": {...} }
  }
  ```

**`POST /ai/nutrition-insights`**
- Body: `{ familyGroupId, language }`.
- Aggregates purchased items + category counts.
- Response: `{ score, grade, categories, insights, missing_nutrients, healthier_swaps }`.

**`POST /ai/expiry-tracker`**
- Body: `{ familyGroupId, language }`.
- Last 14 days of purchased items.
- Response: per-item expiry estimates, urgency, storage tip, recipe suggestion + `summary` + `weekly_tip`.

All three return `503` if `OPENAI_API_KEY` is missing, `502` if OpenAI errors or returns unparseable JSON.

### 4.10 Analytics

**`GET /analytics/:familyGroupId`**
- Aggregates from purchased items across non-archived lists.
- Response: `{ totalSpent, totalItemsBought, totalLists, archivedLists, monthlySpend[], topItems[], priceHistory }`.

### 4.11 Budget Alerts

**`GET /budget-alerts/:familyGroupId`**
- Computes per-list spend vs `list.budget` and family-wide month-to-date spend vs `family_monthly_budget`.
- Emits alerts at ≥80% (`warning`) and ≥100% (`critical`).

### 4.12 Recurring Suggestions

**`GET /recurring/:familyGroupId`**
- Heuristic: items purchased ≥2 times, average interval between 1–90 days.
- Suggests when `daysSinceLast ≥ max(1, round(avgInterval * 0.8))`.
- Returns top 15 sorted by `overdueDays` desc.

---

## 5. Request / Response Patterns

### 5.1 Success
```json
{ "...payload": "..." }
```

### 5.2 Error
```json
{ "error": "Human-readable message" }
```

Status codes used:
| Code | Meaning |
|---|---|
| 200 | OK |
| 400 | Missing / invalid input |
| 403 | Authorization check failed |
| 404 | Not found |
| 500 | Caught exception (look in function logs) |
| 502 | Upstream OpenAI failure or unparseable AI JSON |
| 503 | `OPENAI_API_KEY` not configured |

---

## 6. Validation Rules

Currently implemented per-handler (no schema validator). Examples:

| Endpoint | Required fields |
|---|---|
| POST /auth/signup | email, password, name |
| POST /user/ensure | id |
| POST /family | name, userId |
| POST /family/join | inviteCode, userId |
| POST /lists | name, familyGroupId, createdBy |
| POST /items | list_id, display_name, created_by |
| POST /receipt/scan | image |
| POST /ai/* | familyGroupId |

Soft constraints (coerced rather than rejected):
- `budget` / `monthly-budget` `amount ≤ 0` → stored as `null`.
- `quantity` defaults to 1.
- `unit` defaults to `'pcs'`.
- `category` defaults to `'other'`.

Currently **not** validated:
- Email format (relies on Supabase Auth).
- Password strength.
- File size on `imageBase64` (client-side only).
- Item category against the enum.
- `language` against the 6 supported codes.

---

## 7. Authentication / Authorization Structure

| Principle | Today | Recommendation |
|---|---|---|
| Bearer token | Anon key (HS256) | Verify the user's JWT (handle both HS256 + ES256) |
| Identity | From request body (`userId`) | From verified JWT |
| Admin check | Reads `user.role` from KV using the body's `requesterId` | Read role for the JWT-authenticated user |
| Service role usage | Inside backend only (signup, avatar storage, KV) | Keep as-is |

The current model is convenient for local development but is a **P0 security gap** for production — see `02-TRD.md` §11 and `07-Future-Roadmap.md`.

---

## 8. Background Jobs / Workers

**None.** No scheduled tasks, DB triggers, or webhook listeners. Everything is HTTP-driven. AI insights, budget alerts, and recurring suggestions are recomputed on demand per request.

---

## 9. Caching Strategy

- **Server-side:** none. Every request recomputes from KV.
- **Client-side (web):** AI results cached in localStorage with 7-day TTL, scoped by `familyGroupId + language`. Lists/items are held in `DataContext` state and refreshed via Supabase Realtime + 120 s fallback poll.
- **Client-side (Flutter):** `FutureProvider.autoDispose` — providers recompute on screen entry. `cached_network_image` caches avatar images. No AI cache yet.

---

## 10. Storage Structure

### 10.1 Avatars
```
make-22eacafe-avatars/
└── {userId}/
    ├── avatar_{ts1}.jpg   (deleted on next upload)
    └── avatar_{ts2}.jpg   (current)
```

Access: via 1-year signed URLs stored on `user.avatar`.

### 10.2 No other binary storage
Receipts are *not* stored as files; only their parsed structured data.

---

## 11. Middleware

| Middleware | Setting |
|---|---|
| `logger(console.log)` | Hono logger; all requests + responses logged. |
| `cors` | `origin: "*", allowHeaders: ["Content-Type","Authorization"], allowMethods: ["GET","POST","PUT","DELETE","OPTIONS"], exposeHeaders: ["Content-Length"], maxAge: 600` |
| Rate limiting | **None** |
| Auth verification | **None** (see §7) |
| Validation | **None** (per-handler) |

---

## 12. Known Gaps & Inconsistencies

1. **JWT verification** is absent. All endpoints trust client-supplied IDs.
2. `getByPrefix` causes `LIKE 'prefix%'` scans. Performance degrades with size.
3. Cascading list delete misses `list_order:{listId}` cleanup.
4. `list.item_count` / `purchased_count` written on every list mutation become stale — clients should trust the GET-time recomputed value.
5. `PUT /lists/:listId/budget` has no admin check (other budget endpoints do).
6. Receipt history and AI endpoints do not verify the caller belongs to `familyGroupId`.
7. AI endpoints can throw on `JSON.parse` of the model output (caught by outer try/catch → 500 with cryptic error).
8. No structured error codes — all errors are free-form strings (hard to localize / branch on).
9. Currency is hardcoded to INR (`₹`) inside the receipt-scan prompt.

---

## 13. Sample SQL Setup (one-time)

```sql
-- The single KV table
CREATE TABLE IF NOT EXISTS kv_store_22eacafe (
  key   TEXT PRIMARY KEY,
  value JSONB NOT NULL
);

-- Optional helpful indexes (not currently created)
CREATE INDEX IF NOT EXISTS idx_kv_prefix
  ON kv_store_22eacafe (key text_pattern_ops);

-- Storage bucket (run via Supabase dashboard or supabase-js):
-- create bucket "make-22eacafe-avatars" with visibility = private.
```

---

## 14. Environment Variables (server)

| Var | Required | Purpose |
|---|---|---|
| `SUPABASE_URL` | yes | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | For `auth.admin.createUser` + storage + KV writes |
| `OPENAI_API_KEY` | yes (for receipts + AI) | OpenAI API key |
