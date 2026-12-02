# TrolleyBee — Technical Requirements Document (TRD)

**Document version:** 2.0
**Last updated:** December 2026
**Companion to:** `01-PRD.md`, `05-Backend-Schema.md` (database + full API reference), `DEPLOYMENT.md` (repo root, step-by-step setup)

---

## What changed in v2.0

Version 1.0 (May 2026) described a web + Flutter app sharing one Supabase project (Deno Edge Function, single JSONB key/value table, Supabase Auth, Storage and Realtime). In December 2026 the **web app moved off Supabase completely**:

| Area | v1.0 (Supabase) | v2.0 (now, web app) |
|---|---|---|
| Hosting | none committed | Vercel project `trolleybee-web` — static Vite build + one Vercel Function |
| API | Deno Edge Function `make-server-22eacafe` | Hono app in `server/`, served at `/api/*` by `api/index.ts` (Node 22, region `sin1`) |
| Database | one KV table `kv_store_22eacafe` | Neon Postgres (Singapore), relational schema in `server/schema.sql` |
| Auth | Supabase Auth, anon-key bearer, **client-supplied user ids trusted** | Better Auth 1.7, http-only session cookie, identity always taken from the session |
| Authorization | almost none | membership + per-family role checks on every route (`server/lib/access.ts`) |
| Sync | Supabase Realtime + 120 s poll | "smart polling" (5 s / 15 s / 60 s, only while the tab is visible) |
| Avatars | Supabase Storage bucket | small data URL in `profiles.avatar` |
| AI | OpenAI from the Edge Function, no limits | OpenAI from the server with a per-family daily quota, server cache and rate limits |
| Push | FCM | removed — nothing sends push notifications |
| CI | none | GitHub Actions: type-check, unit tests, build |

Alongside the migration, a full audit fixed ~60 issues, including the critical ones: anyone could edit any user or make themselves admin; routes had no family-membership checks; "Buy again" suggestions crashed the app; the Shopping Coach sent `Bearer true`; Leave family always failed; password reset never asked for a new password; and receipt prices were double-counted.

**The Flutter app was not migrated.** It still talks to the legacy Supabase backend (see §16).

---

## 1. System Architecture

TrolleyBee web is one Vercel project: a static single-page app plus one serverless function that runs the whole API. The browser and the API share the same origin, so there is no CORS and the session cookie is first-party.

```
                    https://trolleybee-web.vercel.app
┌───────────────────────────────────────────────────────────────────┐
│ Vercel (region sin1, Singapore)                                   │
│                                                                   │
│  ┌──────────────────────────┐     ┌────────────────────────────┐  │
│  │ Static files (dist/)     │     │ Vercel Function            │  │
│  │ React SPA + PWA service  │     │ api/index.ts (Node 22)     │  │
│  │ worker, served from CDN  │     │  └─ Hono app server/app.ts │  │
│  └──────────────────────────┘     │     ├─ /api/auth/* → Better│  │
│        ▲                          │     │   Auth               │  │
│        │ vercel.json rewrites:    │     ├─ session middleware  │  │
│        │  /api/(.*) → /api        │     └─ routes/*.ts         │  │
│        │  everything else →       └──────┬──────────┬──────────┘  │
│        │  /index.html (SPA)              │          │             │
└────────┼─────────────────────────────────┼──────────┼─────────────┘
         │                                 │ pg Pool  │ HTTPS
   Browser (same origin,                   ▼          ▼
   http-only session cookie)   ┌──────────────────┐ ┌──────────────────┐
                               │ Neon Postgres     │ │ OpenAI Chat       │
                               │ aws ap-southeast-1│ │ Completions       │
                               │ (Singapore)       │ │ (gpt-4o-mini)     │
                               └──────────────────┘ └──────────────────┘
                               Optional: Resend (password-reset email),
                               Google OAuth, PostHog (browser analytics)
```

### Architectural patterns
- **One API function, many routes.** All business logic is in a single Hono app (`server/app.ts` + `server/routes/*.ts`). Vercel sends every `/api/*` request to `api/index.ts`, which hands it to Hono.
- **Same code locally and in production.** In `npm run dev`, `@hono/vite-dev-server` serves the same Hono app at `/api/*` inside the Vite dev server (`server/dev-entry.ts`).
- **Server decides who you are.** The user is always read from the Better Auth session cookie (`c.get('user')`). User ids sent by the browser are ignored.
- **Relational data with real foreign keys.** Cascades clean up lists, items, receipts etc. when a family is deleted (see `05-Backend-Schema.md`).
- **Polling instead of realtime.** Simple, stateless, works on serverless.

---

## 2. Frontend Stack (web, `src/`)

| Layer | Choice | Version |
|---|---|---|
| Language | TypeScript (TSX) | 5.9.3 |
| Framework | React | 18.3 |
| Build / dev | Vite | 6.3.5 |
| Routing | React Router (data router, lazy-loaded pages) | 7.13.0 |
| Styling | Tailwind CSS v4 + CSS variables | 4.1.12 |
| Component library | shadcn/ui (Radix primitives in `components/ui/`) | various |
| Some screens | Material UI | 7.3.5 |
| Icons | lucide-react (+ a few MUI icons) | 0.487.0 |
| Charts | Recharts | 2.15.2 |
| Animation | `motion` | 12.23.24 |
| Forms | react-hook-form | 7.55.0 |
| Drag-and-drop | react-dnd (HTML5 + touch backends) | 16.0.1 |
| Toasts / sheets | sonner / vaul | 2.0.3 / 1.1.2 |
| Auth client | `better-auth/react` (`authClient` in `src/app/lib/api.ts`) | 1.7.25 |
| PWA | vite-plugin-pwa (Workbox) | ^1.3.0 |
| Analytics | posthog-js (only when `VITE_POSTHOG_KEY` is set) | ^1.244.0 |
| QR codes | qrcode.react | ^4.2.0 |
| Image export | html2canvas-pro | ^2.0.2 |

There is no Supabase SDK in the web app any more.

### Folder layout — web (relevant)

```
api/index.ts                 # Vercel Function entry → Hono app
server/
├── app.ts                   # Hono app: error handler, public routes, auth middleware, route mounting
├── auth.ts                  # Better Auth config (email/password, Google, reset emails)
├── db.ts                    # pg Pool + query / queryOne / transaction helpers
├── schema.sql               # TrolleyBee tables (idempotent)
├── dev-entry.ts             # entry used by the Vite dev server
├── lib/
│   ├── access.ts            # requireFamilyMember / requireFamilyAdmin / requireListAccess / requireItemAccess, activity log
│   ├── http.ts              # HttpError, readJson, in-memory rateLimit
│   ├── openai.ts            # minimal OpenAI Chat Completions client
│   └── users.ts             # builds the User payload returned by /api/me
└── routes/                  # me, family, lists, items, insights, receipts, ai
scripts/migrate.ts           # npm run db:migrate
src/
├── main.tsx                 # registers the service worker, starts analytics, renders <App/>
└── app/
    ├── routes.tsx           # router + guards; pages lazy-loaded
    ├── lib/                 # api.ts, AuthContext, DataContext, ThemeContext, LanguageContext,
    │                        # currencyContext, useRealtimeSync (polling), i18n, types, pendingInvite, ...
    └── components/          # activity, ai, analytics, auth, family, layout, lists, onboarding,
                             # receipt, settings, ui, voice
```

---

## 3. Backend Stack

| Layer | Choice | Notes |
|---|---|---|
| Runtime | Node.js 22 on Vercel Functions | `api/index.ts`, region `sin1`, `maxDuration` 60 s |
| HTTP framework | Hono 4.13 | `basePath('/api')`, adapter `hono/vercel` |
| Auth | Better Auth 1.7.25 | own tables in the same database |
| Database driver | `pg` 8.23 `Pool` | max 5 connections per instance, 10 s idle timeout; NUMERIC → JS number, DATE kept as `YYYY-MM-DD` string |
| Database | Neon Postgres (Vercel Marketplace) | region aws ap-southeast-1 (Singapore) |
| AI | OpenAI Chat Completions via `fetch` | model from `OPENAI_MODEL`, default `gpt-4o-mini` |
| Email | Resend 6.x | only for password-reset emails; optional |

---

## 4. Database

- **Neon Postgres**, one database shared by Better Auth and the app.
- Better Auth owns `user`, `session`, `account`, `verification`.
- TrolleyBee owns `profiles`, `families`, `family_members`, `former_members`, `family_budgets`, `grocery_lists`, `grocery_items`, `receipts`, `activity`, `ai_cache`, `ai_quota`, `aisle_order`.
- All app tables reference Better Auth's `"user"(id)` (TEXT). Family-owned data cascades on family delete.
- Schema, indexes, constraints and the ER diagram are in `05-Backend-Schema.md`.

**Money rule:** `grocery_items.price` is the **line total** for the whole quantity. Spend is always `SUM(price)` and is never multiplied by quantity (this fixed a double-counting bug from receipt imports).

---

## 5. Third-Party Integrations

| Service | Purpose | Where | Required? |
|---|---|---|---|
| **Vercel** | Hosting, serverless function, deploys | — | yes |
| **Neon** | Postgres database | server | yes |
| **OpenAI** | Receipt OCR (vision), AI insights, coach, item-name normalisation and translation | server only | for AI features |
| **Google OAuth** | "Continue with Google" | Better Auth | optional (button hidden when not configured) |
| **Resend** | Password-reset emails | server | optional (without it the link is only logged) |
| **PostHog** | Product analytics | browser | optional |
| **Web Speech API** | Voice input (browser-native) | browser | — |
| **OpenFoodFacts** | Nutrition badge lookup | browser | currently blocked by CORS (see §17) |

No push provider (FCM was removed), no error tracker.

---

## 6. API Conventions

- **Base path:** `/api` on the same origin as the website (e.g. `https://trolleybee-web.vercel.app/api/lists/:familyId`). The web client uses `apiFetch(path)` with `API_BASE = '/api'`.
- **Authentication:** the Better Auth session cookie, sent automatically (`credentials: 'same-origin'`). No `Authorization` header, no tokens in JavaScript.
- **Public routes:** `GET /api/health`, `GET /api/config` (`{ googleEnabled }`), and `/api/auth/*` (Better Auth). Everything else returns `401 { error: "Please sign in again" }` without a valid session.
- **Bodies:** JSON in, JSON out. An empty or invalid JSON body is read as `{}` and then validated.
- **Errors:** always `{ "error": "Readable sentence" }` with an HTTP status. Thrown `HttpError`s keep their status and message; anything unexpected is logged and returns `500 { error: "Something went wrong on our side. Please try again." }`. Unknown routes return `404 { error: "Not found" }`. The client turns these into `ApiError(status, message)` and shows the message; a `401` also fires a `trolleybee:unauthorized` event so the app returns to the login screen.
- **Status codes used:** 200, 400 (invalid input), 401 (not signed in), 403 (not a member / not allowed), 404, 413 (payload too large), 429 (rate limit or AI quota), 500, 502 (AI failed or returned bad data), 503 (AI not configured / out of credit, or could not create family).
- **Time zones:** month-based insights accept `?tz_offset_minutes=N` (local − UTC, e.g. 330 for India); default UTC.

Route groups (full reference in `05-Backend-Schema.md` §5):

| Domain | Endpoints |
|---|---|
| Public | `GET /health`, `GET /config`, `GET`/`POST /auth/*` |
| Me | `GET/PUT /me`, `PUT /me/active-family`, `POST/DELETE /me/avatar` |
| Family | `POST /family`, `POST /family/join`, `GET/PUT /family/:id`, `POST /family/:id/leave`, `DELETE /family/:id/members/:memberId`, `PUT /family/:id/transfer-admin`, `GET/PUT /family/:id/monthly-budget` |
| Lists | `GET /lists/:familyId`, `POST /lists`, `PUT /lists/:id/{members,archive,unarchive,budget}`, `DELETE /lists/:id` |
| Items | `GET /items/:listId`, `POST /items`, `POST /items/bulk`, `PUT /items/reorder`, `PUT /items/:id/toggle`, `PUT /items/:id`, `DELETE /items/:id` |
| Insights | `GET /budget-alerts/:familyId`, `GET /recurring/:familyId`, `GET /analytics/:familyId`, `GET /activity/:familyId` |
| Receipts | `POST /receipt/scan`, `POST /receipt/history`, `GET /receipt/history/:familyId`, `DELETE /receipt/history/:familyId/:receiptId` |
| AI | `POST /ai/{budget-advisor,nutrition-insights,expiry-tracker,coach,translate-item,aisle-order/record}`, `GET /ai/{predict-list,aisle-order}` |

---

## 7. Authentication

Better Auth runs inside the API at `/api/auth/*` (`server/auth.ts`). The browser uses `authClient` from `better-auth/react`.

### 7.1 Email and password
1. Sign-up: `authClient.signUp.email({ email, password, name })`. Minimum password length 8. `autoSignIn` is on, so the user is signed in straight away.
2. A database hook creates the user's `profiles` row (`ensureProfile`, also called defensively by `/api/me`).
3. Sign-in: `authClient.signIn.email(...)`. Email verification is not required.

### 7.2 Google
- Enabled only when `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set; the client asks `GET /api/config` whether to show the button. Currently configured in production.
- `prompt: 'select_account'`. Account linking is on with Google as a trusted provider, so someone who signed up with email can later "Continue with Google" with the same address.

### 7.3 Password reset
1. `/forgot-password` asks Better Auth to send a reset link.
2. With `RESEND_API_KEY` set, the email goes out through Resend (`EMAIL_FROM`, default `TrolleyBee <onboarding@resend.dev>`). Without it, the link is written to the server log only (current production state).
3. The link opens `/reset-password`, where the user chooses a new password. The link expires after 1 hour.
4. On reset, all the user's existing sessions are revoked.

### 7.4 Sessions
- Stored in Better Auth's `session` table; the browser holds only an **http-only cookie** `better-auth.session_token` (`__Secure-` prefix on HTTPS).
- On start-up `AuthContext` calls `GET /api/me`: success → signed in; `401` → signed out; other errors keep the current state and show an error.
- Allowed hosts: `localhost:5173`, `127.0.0.1:5173`, `*.vercel.app` (production and previews) and `APP_DOMAIN` if set. Fallback base URL: `BETTER_AUTH_URL`.

### 7.5 Invites
- `/join?code=XXXXXX` links and QR codes carry the family invite code. If the visitor is not signed in, the code is remembered (`pendingInvite.ts`) through sign-up / login and then applied with `POST /api/family/join`.

---

## 8. Authorization Model

Every non-public route gets the user from the session and checks access with helpers in `server/lib/access.ts`:

| Helper | Rule |
|---|---|
| `requireFamilyMember(user, familyId)` | caller must have a `family_members` row for that family → returns their role; else 403 |
| `requireFamilyAdmin(user, familyId)` | as above and role must be `admin`; else 403 |
| `requireListAccess(user, listId)` | list exists (404), caller is a family member, and can see the list: admin, **or** `member_ids` is empty, **or** caller is in `member_ids`, **or** caller created it; else 403 |
| `requireItemAccess(user, itemId)` | item exists and caller passes `requireListAccess` for its list |

- **Roles are per family** (`family_members.role`), so a user can be admin of one family and member of another. Multi-family is supported; `profiles.active_family_id` picks which one the app shows.
- **List management** (members, budget, archive/unarchive, delete) is limited to the list creator or a family admin.
- **Family admin only:** rename family, remove a member, transfer admin, set the monthly budget. Any member may change the family currency.
- **Private-list privacy** extends to the activity feed, receipt history, receipt matching, predicted list and AI insights: entries tied to a list the caller cannot see are left out.
- Ids are validated as UUIDs before querying; SQL is always parameterised.

The full rule-by-route table is in `05-Backend-Schema.md` §5–6.

---

## 9. Data Flow and State Management

### 9.1 Web — React Context
| Context | Responsibility |
|---|---|
| `AuthContext` | `user`, `loading`, `googleLoading`, `error`; login / signup / Google / logout / updateProfile / refresh via `authClient` and `/api/me`. Listens for `trolleybee:unauthorized`. |
| `DataContext` | `family`, members, former members, `lists`, `items` per list, recurring suggestions. Calls `/api/*` through `apiFetch`; optimistic check/uncheck with rollback on error; polling (below). |
| `ThemeContext` / `LanguageContext` / `currencyContext` | Theme (light/dark/system), active language (6 languages), family currency formatting. |
| `AiCacheContext` (`components/ai/`) | Browser `localStorage` cache of AI card results, 7-day TTL, on top of the server cache. |

### 9.2 Typical request
1. Component calls a `DataContext` method → `apiFetch('/items', { method: 'POST', body })`.
2. Vercel routes `/api/items` to the function → Hono → session middleware sets `c.get('user')`.
3. Route validates input, runs the access check, writes to Postgres, bumps `grocery_lists.updated_at`, and logs to `activity` where relevant.
4. Response JSON updates React state; other family members see it on their next poll.

### 9.3 Sync — "smart polling" (`src/app/lib/useRealtimeSync.ts`)
Supabase Realtime was replaced by `usePolling(enabled, refresh, intervalMs)`:

| Data | Interval | Where |
|---|---|---|
| Items of the open list | 5 s | `ListDetail` (via the `useRealtimeKvSync` compatibility wrapper) |
| Lists of the active family | 15 s | `DataContext` |
| Family + members | 60 s | `DataContext` |

- Polls only while the tab is visible; the timer stops when hidden.
- Refreshes immediately when the tab becomes visible, the window regains focus, or the device comes back online.
- Never runs two refreshes of the same thing at once.

Worst-case staleness is therefore about 5 s on an open list. This is a deliberate trade-off for simplicity on serverless.

---

## 10. File Storage Strategy

- **Avatars:** the client shrinks the photo, then `POST /api/me/avatar` stores it as a data URL (JPEG/PNG/WebP, ≤ 400,000 characters ≈ 300 KB) in `profiles.avatar`. It overrides the Google photo (`user.image`); `DELETE /api/me/avatar` reverts. No file storage service is used.
- **Receipts:** images are sent as data URLs, read by OpenAI, and discarded. Only the structured result is stored (`receipts.items` JSONB).
- **App assets:** bundled in the build (`public/icons/*`, logo, fonts).

---

## 11. Security

| Topic | Current state |
|---|---|
| Identity | From the Better Auth session cookie only. Request-body user ids are ignored. |
| Session cookie | http-only, `Secure` on HTTPS, same-origin; JavaScript never sees a token. |
| Authorization | Membership / role / list-visibility checks on every route (§8). |
| Passwords | Hashed by Better Auth; min 8 chars; sessions revoked on reset. |
| Auth rate limiting | Better Auth's built-in limiter (on in production; strict limits on sign-in / sign-up). |
| App rate limiting | In-memory per function instance (`rateLimit` in `server/lib/http.ts`): join family 10 / 10 min; receipt scan 10 / 10 min; AI insight cards 10 / min; coach 20 / min; predict-list 20 / min; translate 30 / min (per user). Soft: Vercel may run several instances. |
| AI cost control | 50 AI calls per family per UTC day (`ai_quota`), server cache checked first (`ai_cache`), unit refunded if the call fails. |
| Input validation | Hand-written validators per route: lengths, enums (categories, languages, currencies, themes), number ranges matching column sizes, UUID format, image data-URL format and size, bulk limits (200 items, 300 receipt lines). |
| SQL injection | Parameterised queries only; dynamic column names in `PUT /items/:id` come from a fixed list. |
| Secrets | Server-side env vars in Vercel. Only `VITE_POSTHOG_KEY` reaches the browser. `OPENAI_API_KEY` never leaves the server. |
| Transport | HTTPS (Vercel), TLS to Neon (`sslmode=require`) and OpenAI. |
| CORS | Not needed (same origin); no CORS middleware. |
| Privacy | Former members are anonymised 180 days after leaving. Receipts filed under private lists are hidden from people who cannot see the list. |

---

## 12. Performance

### Region co-location
The Vercel Function runs in **`sin1` (Singapore)** and Neon runs in **aws ap-southeast-1 (Singapore)**, so database round-trips stay inside one region. This matters because most routes make several small queries. Users are mainly in India, about 30–60 ms from Singapore.

### Backend
- `pg` Pool with at most 5 connections per instance, Neon's pooled connection string.
- Counts (`item_count`, `purchased_count`) are computed in SQL with a lateral join; analytics, budget alerts and recurring suggestions are single aggregate queries.
- Indexes on every family/list foreign key and on `(list_id, is_purchased, purchased_at)` for spend queries.
- AI results cached in Postgres (3 h–30 days depending on feature, see `05-Backend-Schema.md`). AI calls time out after 45 s by default (receipt scan 55 s); function limit is 60 s.
- Adding an item runs AI normalisation/translation with an 8 s timeout and never fails the request.
- The activity feed keeps only the newest 200 entries per family.

### Frontend
- Pages are lazy-loaded per route; vendor code is split into `vendor-react`, `vendor-recharts`, `vendor-motion` and `vendor-radix` chunks.
- Receipt photos are re-encoded in the browser to stay under the ~4 MB request limit (Vercel rejects bodies over 4.5 MB).
- Optimistic update for check/uncheck (the most frequent action while shopping).

### PWA caching and updates
- One manifest generated by vite-plugin-pwa (name, theme colour `#327F39`, icons in `public/icons`, shortcuts to Lists and Scan Receipt).
- Workbox pre-caches built JS/CSS/HTML/fonts/images; Google Fonts are cached CacheFirst. `/api/*` is **never** cached (`navigateFallbackDenylist`).
- `skipWaiting` + `clientsClaim` + `cleanupOutdatedCaches`, and `registerSW({ immediate: true })` in `src/main.tsx` (production only). A new deploy activates on the next load and the page reloads once onto it, so nobody stays on an old version.

---

## 13. Scalability and Non-Functional Requirements

### 13.1 Non-functional requirements

| ID | Requirement | Target / rule | Status (Dec 2026) |
|---|---|---|---|
| NFR-1 | Responsiveness | Normal API calls answer in < 500 ms from India; list check/uncheck feels instant (optimistic) | Met (Singapore co-location) |
| NFR-2 | Freshness of shared data | Changes by other members visible within ~5 s on an open list, ≤ 15 s on the lists screen | Met (polling) |
| NFR-3 | Identity and access | Server derives the user from the session; every family/list/item route checks membership and role | Met |
| NFR-4 | AI cost control | ≤ 50 AI calls per family per day; repeated requests served from cache | Met |
| NFR-5 | AI graceful failure | AI outages never break core lists; item add works without AI; AI cards show a friendly message | Met |
| NFR-6 | Mobile-first UI | Usable from 320 px; tap targets ≥ 40–44 px; text ≥ 10–11 px; iPhone safe areas respected | Met (manual checks) |
| NFR-7 | Installable PWA, always current | Installable; new deploys apply on the next load | Met |
| NFR-8 | Accessibility | Labelled form inputs, `aria-label` on icon buttons, switch roles | Partly met (no formal audit) |
| NFR-9 | Localisation | 6 languages (en, ml, ta, te, kn, hi) | Partly met (some receipt/AI strings English-only) |
| NFR-10 | Privacy | Private lists hidden everywhere (feed, receipts, AI); former members anonymised after 180 days | Met |
| NFR-11 | Quality gates | Type-check, unit tests and build pass before deploy | Met in CI; no E2E |
| NFR-12 | Recoverability | Point-in-time restore of the database | Neon PITR only |

### 13.2 Scalability

| Dimension | Today | Next bottleneck |
|---|---|---|
| Families / users | small (tested with a handful) | none expected for thousands; indexed relational queries |
| API instances | Vercel scales the function automatically | in-memory rate limits are per instance (soft) |
| DB connections | ≤ 5 per instance via Neon pooler | very high concurrency → rely on Neon pooled endpoint |
| Sync load | each open client polls every 5–60 s while visible | many simultaneous open lists → consider ETag/`updated_at` checks or push-based sync |
| AI cost | 50 calls / family / day + cache | OpenAI account credit (currently none) |
| Receipt scans | 10 / user / 10 min, ≤ 8 images | function timeout 60 s |

---

## 14. Environment Setup

### Prerequisites
- Node.js 22.x + npm.
- A Neon database (or a Neon branch for development — recommended, see §17).
- Optional: OpenAI key, Google OAuth client, Resend key.

### Local development
```bash
npm install
cp .env.example .env.local      # fill in DATABASE_URL, BETTER_AUTH_SECRET, BETTER_AUTH_URL=http://localhost:5173, ...
npm run db:migrate              # creates / updates all tables (safe to re-run)
npm run dev                     # Vite on http://localhost:5173, API at /api via @hono/vite-dev-server
```
`vite.config.ts` copies non-`VITE_` variables from `.env.local` into `process.env` for the API (shell variables win).

### Environment variables

| Name | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | Neon connection string (added automatically by the Vercel–Neon integration) |
| `BETTER_AUTH_SECRET` | yes | Signs sessions (`openssl rand -base64 32`) |
| `BETTER_AUTH_URL` | yes | Site address; fallback base URL for Better Auth |
| `OPENAI_API_KEY` | for AI | Receipt scan, insights, coach, translation |
| `OPENAI_MODEL` | no | Default `gpt-4o-mini` |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | no | Enables Google sign-in |
| `RESEND_API_KEY` | no | Sends password-reset emails |
| `EMAIL_FROM` | no | Sender address for emails |
| `APP_DOMAIN` | no | Custom domain allowed by Better Auth |
| `VITE_POSTHOG_KEY` | no | Browser analytics |

See `.env.example` and `DEPLOYMENT.md`.

---

## 15. Build, Deployment and CI

### Source control
- Private GitHub repo `Ajaysm03/trolleybee-web` — **web app only** (`Flutter/`, `Documents/` and Android screenshots are excluded by `.gitignore`).

### CI (`.github/workflows/ci.yml`)
On every push and PR to `main`: `npm ci` → `npm run typecheck` → `npm test` (vitest) → `npm run build`, on Node 22.

### Deployment (Vercel)
- Push to `main` → production deploy to https://trolleybee-web.vercel.app. Other branches / PRs → preview deploys (`*.vercel.app`, allowed by Better Auth).
- `vercel.json`: framework `vite`, build `npm run build`, output `dist`, region `sin1`, `api/index.ts` `maxDuration` 60 s, rewrites `/api/(.*)` → `/api` and an SPA fallback to `/index.html` for paths that are not `api/`, `assets/` or files.
- Database changes: run `npm run db:migrate` against the target database **before** deploying code that needs them (it is idempotent). It is not run automatically by the build.

### Testing
- **Unit tests:** 38 vitest tests (`src/__tests__/`: auth forms, currency formatting, unit detection/parsing), run in CI.
- **API smoke test:** a 42-check script was run manually against production on 2 Dec 2026 (auth, families, lists, items, budgets, analytics, activity, invites, and security checks such as cross-family access being refused). It is not part of CI.
- **Manual:** responsive checks from 320 px to 1280 px.
- **Not yet:** automated end-to-end/browser tests, API tests in CI.

---

## 16. Flutter Client (legacy — needs migration)

The Android app in `Flutter/` was **not** part of the December 2026 migration.

- It still uses `supabase_flutter` 2.8.4 for auth and calls the **legacy Supabase Edge Function** `…supabase.co/functions/v1/make-server-22eacafe` (`Flutter/lib/core/constants/api_constants.dart`), which stores data in the old KV table.
- The web app's data now lives in Neon, so the Flutter app **does not see the same data** and should be treated as broken until migrated. The legacy backend is no longer maintained (and lacks the security fixes in §11).

### Stack (unchanged)
| Layer | Choice | Version |
|---|---|---|
| Language / framework | Dart ≥ 3.0 / Flutter | 3.29.3 |
| State | Riverpod | 2.6.1 |
| Routing | go_router | 14.8.1 |
| Auth | supabase_flutter | 2.8.4 |
| Charts | fl_chart | 0.70.2 |
| HTTP | http | 1.2.2 |
| Other | image_picker, qr_flutter, cached_network_image, shared_preferences, shimmer, url_launcher | — |

Build: `cd Flutter && flutter build apk --release` (debug keystore; not Play-Store ready). App id `com.trolleybee.trolleybee`. iOS not configured.

### Migration requirements
1. Replace Supabase Auth with Better Auth: call `/api/auth/*` (email/password sign-in/sign-up, Google) and keep the session cookie (e.g. a persistent cookie jar), or add Better Auth's bearer/mobile support on the server.
2. Point `ApiService` at `https://trolleybee-web.vercel.app/api` and switch to the new routes: `/me` instead of `/user/:id` and `/user/ensure`; stop sending `userId` / `requesterId` / `createdBy` in bodies; use `POST /family/:id/leave`; send `familyGroupId` where the new routes expect it.
3. Treat `price` as the line total.
4. Handle `{ error }` responses with 401/403/429 statuses.
5. Replace realtime with the same polling intervals as the web.
6. Once Flutter is migrated, delete the old Supabase project.

---

## 17. Observability and Known Gaps

### Observability
- **Logs:** `console.error` / `console.warn` in the function → Vercel → Project → Logs. AI failures log the OpenAI status and the reason (e.g. out of credit, key rejected).
- **Analytics:** PostHog (browser), optional.
- **Error tracking / metrics / tracing:** none yet (no Sentry).
- **Backups:** Neon's built-in point-in-time restore only.

### Known gaps and technical debt

| Item | Impact | Priority |
|---|---|---|
| Flutter app still on legacy Supabase backend | Android app out of sync / broken | **P0** |
| OpenAI account has no credit (`insufficient_quota`) | All AI features show "temporarily unavailable" until billing is added | **P0 (ops)** |
| Resend not configured | Password-reset links only appear in Vercel logs | **P1 (ops)** |
| No E2E tests; smoke test not in CI | Regression risk in flows | P1 |
| No error monitoring (Sentry etc.) | Failures only visible in logs | P1 |
| Local `.env.local` points at the production database | Development can change real data — use a Neon branch | P1 |
| Rate limiting is in-memory per instance | Soft limit only | P2 |
| No push notifications (FCM removed) | Budget/expiry reminders are in-app only | P2 |
| Nutrition badge calls OpenFoodFacts from the browser (blocked by CORS) | Badge never loads — needs a server proxy | P2 |
| Some receipt/AI strings are English-only; `formatCurrency` uses en-IN grouping | Partial localisation | P3 |
| Unused components (`PriceTrendSection`, `PriceComparisonCard`, `figma/ImageWithFallback`, `ItemEditDialog`) | Dead code | P3 |
| No automated DB backups beyond Neon PITR | Recovery depends on Neon retention | P3 |
