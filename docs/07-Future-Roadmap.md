# TrolleyBee — Future Roadmap

**Document version:** 2.0
**Last updated:** December 2026
**Time horizons:**
- **Short-term** = 0–3 months (next 1–2 release cycles)
- **Mid-term** = 3–9 months
- **Long-term** = 9–24 months

This document is intentionally aspirational. Items here are *opportunities*, not commitments. They build on the implementation documented in `01-PRD.md` through `06-Implementation-Plan.md`. The committed order of work is in [06-Implementation-Plan.md](06-Implementation-Plan.md).

---

## What changed in v2.0

Several v1.0 roadmap items were delivered in December 2026 as part of moving the web app to
Vercel + Neon Postgres + Better Auth:

| v1.0 item | Status |
|---|---|
| JWT verification / identity from token | ✅ Replaced by Better Auth cookie sessions; server never trusts client-sent ids |
| Authorization audits on every endpoint | ✅ `server/lib/access.ts` checks family/list membership on every route |
| Schema validation | ⚠️ Manual validation on every route; no shared Zod schemas yet |
| Rate limiting on scan/AI | ⚠️ Per-family AI quota + in-memory rate limits (durable limits pending) |
| GitHub Actions CI | ✅ Type-check, unit tests, build (web); Flutter CI removed from the web repo |
| Schema migration off the KV table | ✅ Typed Postgres schema on Neon (app-layer authorization instead of RLS) |
| Server-side AI cache, per-family OpenAI quota | ✅ |
| Currency selection per family | ✅ Applied across the web app |
| Tablet / large layouts, keyboard shortcuts | ✅ Basic (centred list view, 2-column lists at xl, shortcuts); split view still open |
| Service worker / offline shell, OG metadata, route code-splitting | ✅ |
| Accessibility pass (web) | ✅ Labels, 44 px targets, roles; full screen-reader audit still open |
| Multiple families per user | ✅ |

New since v1.0: the **Flutter app must be migrated** to the new backend (it still uses Supabase),
and push notifications were removed with the old server (FCM sending is gone).

---

## 1. Short-Term Improvements (0–3 months)

### 1.1 Launch readiness & reliability
- Add OpenAI billing credit (AI features are unavailable until then) and billing alerts.
- Resend with a verified domain for password-reset emails.
- Publish the Google OAuth consent screen.
- **Sentry** on web + API; uptime check on `/api/health`.
- Neon development/preview branches so local and preview deploys never touch production data.
- E2E browser tests (Playwright) and the API smoke test in CI.
- Durable rate limiting (Postgres or Upstash) instead of per-instance memory.

### 1.2 Flutter migration and parity
- **Migrate Flutter to the Vercel API + Better Auth** (blocking: the Android app doesn't work against production until this ships).
- Live updates via polling (same timings as web), optimistic toggle/delete.
- Voice input via `speech_to_text` in 6 locales; Dart port of the NL parser.
- Invite links (`/join?code=`), leave family, list privacy and budgets, family budget editor, currency setting.
- Receipt history & stats UI, avatar upload (`POST /api/me/avatar`), onboarding, drag-to-reorder.
- iOS build prep: `Flutter/ios/`, signing, TestFlight.

### 1.3 UX polish (web + Flutter)
- Nutrition badge: server-side OpenFoodFacts proxy (browser calls are blocked by CORS).
- Translate the remaining English-only receipt/AI strings; locale-aware number formatting per currency.
- Drop `@mui/material` / `@mui/icons-material` in favour of shadcn + lucide; remove unused components.
- Screen-reader walkthrough and contrast audit (web done for basics; Flutter not yet).
- Real-device QA checklist (iPhone Safari, Android Chrome, installed PWA).

---

## 2. Mid-Term Improvements (3–9 months)

### 2.1 Notifications
- **Web push** (service worker already in place) and/or email digests: budget threshold crossed (80% / 100%), item expiring, family activity, weekly AI digest.
- **FCM** (Android) + **APNs** (iOS) for Flutter, sent from the API.
- Opt-in per category in Settings.

### 2.2 iOS launch
- Apple Developer enrollment, provisioning, signing.
- 6-language App Store listing; TestFlight beta; submission.

### 2.3 Product analytics
- PostHog (already initialised on web when `VITE_POSTHOG_KEY` is set) — define core events: signup, family-create/join, list-create, item-add (typed/voice/scan), receipt-scan, AI-refresh, budget-set, language-switch.
- Funnels: signup → first list → first item → first receipt. Cohorts: voice adoption, AI engagement.

### 2.4 Data & schema
- Shared request schemas (Zod) between routes and clients.
- Optional Postgres Row-Level Security as defence in depth behind the app-layer checks.
- Account deletion and data export endpoints (DPDP / GDPR).
- Admin succession after long inactivity (see §10, decision: 240 days) — not implemented in the new backend yet.

### 2.5 Web growth
- Custom domain, landing page and SEO.
- Lighthouse ≥ 90 across PWA / Performance / Accessibility / SEO.
- Offline item adding with a sync queue (see §10: offline matters for ~40% of users).

### 2.6 Tests
- API: route-level tests against a Neon branch (table-driven), run in CI.
- Web: component tests for critical flows (auth, item CRUD, receipt confirm) + Playwright E2E.
- Flutter: widget tests per feature page + integration tests for auth and add item.

---

## 3. Long-Term Improvements (9–24 months)

### 3.1 Multi-region
- Region-specific receipt OCR prompts (GST, VAT, US sales tax line items).
- Localized App Store / Play Store distribution.
- Additional languages beyond the current six.

### 3.2 Large-screen layouts
- Split view on tablets and ≥1280 px web: lists on the left, list detail on the right.

### 3.3 Subscription / monetization (see §9)
- Free tier unchanged; TrolleyBee+ for heavier AI and receipt use.

### 3.4 Smart shopping companion
- In-store mode (geofence surfaces the right list).
- Aisle ordering per store (API routes for recording aisle order exist; no UI uses them yet).
- Barcode scanning for items and prices.
- Brand/price comparison across stores from receipt history (unit-aware comparison exists on web).

### 3.5 Community & social
- "Recipe pack" list templates a family can copy (e.g. "Onam Sadya for 2").
- Creator programme.

### 3.6 Voice-everywhere
- Whole-screen voice mode with an LLM intent parser ("Add 2 kg basmati to weekly groceries and set its budget to 500").
- Voice questions ("How much milk did we buy this month?") that open filtered analytics.

### 3.7 Pantry & expiry
- Model what's in the pantry/fridge from purchases and receipts; smarter expiry reminders (see §10).

---

## 4. AI / Automation Opportunities

| Idea | Status | Description / next step |
|---|---|---|
| Auto-categorize items | ⚠️ Server uses AI on item add when configured | Cheaper embedding classifier to avoid an LLM call per item |
| Spelling normalization | ❌ | "tamato" → "tomato" canonical name (phonetic distance + LLM fallback) |
| Reorder by aisle (per store) | 🚧 API only | Learn order per store; surface in Shop Mode |
| Predictive lists | ✅ Web card (history-based) | Improve with weekly patterns |
| Nutrition per item | ❌ Blocked by CORS | Server-side OpenFoodFacts proxy + per-item score |
| Receipt-line-to-list matching | ✅ "Found on your list" | Optionally tick matched items automatically |
| Multilingual item names | ✅ Translations stored on items | Show each member's preferred language everywhere |
| AI shopping coach | ✅ Web (needs OpenAI credit) | Tool-use into list endpoints ("add these to my list") |
| Image-only quick add | ❌ | Photo of a single item → item with unit and quantity |
| Budget suggestion from receipts | ❌ | Suggest a monthly goal from the last 3 months' spend |

---

## 5. UX Enhancement Opportunities

| Enhancement | Where |
|---|---|
| Swipe to purchase (right) / delete (left) on Flutter rows | Flutter list detail |
| Inline price prompt when ticking an item with no price | Item toggle |
| Group items by category visually | List detail |
| Barcode scanner entry path | Quick add |
| Android home-screen shortcuts / pinned lists | Flutter |
| Better empty-state illustrations | Various |
| Route transitions and haptics | Flutter |
| Print / share a list for members without smartphones | List detail (see §10) |
| Family activity highlights on the Lists page ("Spouse bought milk 5 min ago") | Lists home |
| Profile menu options beyond Settings (switch family, log out) if users ask | Header avatar |

---

## 6. Performance Optimization Ideas

### Frontend (web)
- Reduce the main bundle (~460 kB): drop MUI, lazy-load `motion` where possible, audit Radix primitives.
- Conditional polling (skip unchanged lists using `updated_at` / ETags) to cut requests.
- Image lazy-loading and responsive avatar sizes.

### Frontend (Flutter)
- `RepaintBoundary` around expensive rows; lazy chart libraries; cached avatars.

### Backend
- Keep the API in the same region as the database (today `sin1` + Neon Singapore); revisit if users outside Asia grow.
- Fewer round trips in `/api/me` (combine profile and membership queries).
- Connection pooling via Neon's pooled endpoint (in use) and Vercel Fluid compute.
- Stream AI responses where the UI can render incrementally.

### Cost
- Cheaper OCR path for receipts (open-source OCR + small model for structuring).
- Tune AI cache lifetimes and the per-family daily quota from real usage.

---

## 7. Security Improvements

### Authentication & authorization
- MFA (TOTP) option, especially for family admins (Better Auth plugin).
- Re-authentication before destructive actions (delete family, remove member, transfer admin).
- Optional Postgres RLS as a second layer behind `access.ts`.
- Email verification on sign-up (currently not required).

### Data protection
- Right to erasure: delete account endpoint (user, sessions, profile, memberships, attribution anonymised).
- Right to portability: JSON export of everything stored about a user.
- Former-member data TTL (decision §10: yes) — 180-day anonymisation exists in the leave/remove flow; schedule it as a background job.

### Operational
- Secret rotation every 90 days (Better Auth secret, OpenAI, Google, Resend, database password).
- Audit log for admin actions (member removal, admin transfer, budget changes).
- Dependabot / Snyk on every pull request.
- Vercel deployment protection for preview URLs.

### Compliance posture
- Privacy policy aligned with India's DPDP Act and GDPR, explicitly stating that AI prompts and receipt images are sent to OpenAI.
- Cookie notice only if non-essential cookies are added (session cookie is essential).
- Parental-consent flow if marketed to under-13 users.

---

## 8. Infrastructure Upgrades

| Upgrade | Why | When |
|---|---|---|
| Neon branches for development and each preview deploy | Never test against production data | Short-term |
| Sentry + log drain (Vercel → Better Stack / Datadog) | Today only Vercel's log viewer | Short-term |
| Uptime monitoring on `/api/health` | External alerting | Short-term |
| Vercel Pro (when needed) | Higher limits, multiple regions, deployment protection options | When traffic requires |
| Neon point-in-time restore window review | Recovery objectives | Short-term |
| Background jobs (Vercel Cron / Inngest) | Digests, expiry reminders, TTL cleanup, admin succession | Mid-term |
| Feature flags (PostHog flags) | Safer rollouts | Mid-term |
| Object storage (Vercel Blob) for receipts/avatars if sizes grow | Keep the database small | Long-term |
| Retire the Supabase project | After the Flutter migration | Short-term |

---

## 9. Monetization Opportunities

### TrolleyBee+ (Pro tier)
| Free | Pro |
|---|---|
| Multiple families (decided in §10) | Same |
| Up to 6 members per family | Up to 20 members |
| Daily AI allowance (today 50 calls per family per day, shared) | Higher / unlimited allowance |
| 30 receipt scans / month | Unlimited (fair use) |
| Standard analytics | Advanced (cohorts, custom date ranges) |
| Light/Dark theme | Custom theme presets |
| Standard support | Priority email support |

Pricing experiments:
- ₹99 / month or ₹999 / year (India).
- $2.99 / month or $24.99 / year (US/EU equivalent).
- 14-day free trial.

### Other revenue streams
- **Affiliate** links to online grocers (BigBasket, Amazon Fresh, Zepto, etc.).
- **Brand-sponsored recipe packs** (clearly labelled).
- **B2B**: opt-in, privacy-respecting shopping-list data for local stores.
- **API** for household-finance apps.

### Non-revenue considerations
- No ads (especially around AI insights).
- Never sell user data — make it a public commitment.
- Be explicit in the privacy policy that AI prompts and receipt images go to OpenAI.

---

## 10. Open Questions — decisions and status

| # | Question | Decision | Status (Dec 2026) |
|---|---|---|---|
| 1 | One family or many per user? | Allow many | ✅ Built (switch family in Settings; per-family roles) |
| 2 | Geographic focus | India first | ✅ ₹ default, 6 Indian languages, Singapore hosting |
| 3 | Handwritten lists / receipts? | Printed only for now | ✅ Scanner prompt targets printed receipts |
| 4 | Brand names in code-mixed voice input | Treat brand names as English in the parser | ⚠️ Parser keeps English words; no explicit brand dictionary yet |
| 5 | TTL for former members' data | Yes, have a TTL | ⚠️ 180-day anonymisation during leave/remove; needs a scheduled job |
| 6 | Admin succession on disuse | Auto-promote after 240 days of inactivity | ❌ Not in the new backend (succession only when the admin leaves) — add as a scheduled job |
| 7 | Family-of-one flow | Always nudge toward inviting a member | ✅ Invite banner on Lists + invite links/QR |
| 8 | Print / share lists | Worth building (~20% of users) | ⚠️ Share as text exists; printable view not built |
| 9 | Inventory / pantry tracking | Yes — smart expiry | ⚠️ Expiry tracker exists (AI); pantry model not built |
| 10 | Offline mode importance | Important for ~40% of users | ⚠️ App shell works offline (PWA); adding items offline not supported yet |

---

## 11. Vision Statement

In 12 months, TrolleyBee should feel like the family's shared "grocery brain": a single place that knows what they buy, how much they spend, what they're running low on, what's healthy, and what's about to expire — in any of six languages, by typing, scanning, or speaking. The product should be invisible: it should disappear into the rhythm of the household.

In 24 months, TrolleyBee should be the default grocery management app for multilingual Indian households, with a path to bring the same model to other multilingual regions (South-east Asia, Middle East, Latin America).
