# TrolleyBee — Future Roadmap

**Document version:** 1.0
**Last updated:** May 2026
**Time horizons:**
- **Short-term** = 0–3 months (next 1–2 release cycles)
- **Mid-term** = 3–9 months
- **Long-term** = 9–24 months

This document is intentionally aspirational. Items here are *opportunities*, not commitments. They build on the existing implementation documented in `01-PRD.md` through `06-Implementation-Plan.md`.

---

## 1. Short-Term Improvements (0–3 months)

### 1.1 Security & reliability foundation
- **JWT verification middleware** on the Edge Function — derive user identity from the verified token, drop body-supplied `userId`.
- **Authorization audits** on every endpoint (family membership check on receipts, AI, analytics).
- **Schema validation** with Zod / Valibot — clearer client error messages, fewer 500s.
- **Rate limiting** (per-user, per-IP) on receipt scan and AI endpoints to protect against runaway OpenAI cost.
- **Sentry** on web + Flutter for unhandled errors.
- **GitHub Actions CI**: lint web + analyze Flutter + build APK + build Edge Function on every PR.

### 1.2 Flutter parity
- Real-time sync via Supabase Realtime channels.
- Optimistic updates for item toggle + delete.
- AI client cache (7-day TTL, parity with web).
- Voice input via `speech_to_text` in 6 locales.
- Smart Quick Add: port the NL parser to Dart.
- Receipt history & stats UI (data is already fetched).
- Avatar upload via `image_picker` → base64 → `/user/:id/avatar`.
- Onboarding tutorial (5-step swipe).
- List members manager + list-level budget editor + family monthly budget admin form.
- Drag-to-reorder items (`ReorderableListView`).
- 4 iOS build prep: configure `Flutter/ios/`, sign with Apple Developer, TestFlight beta.

### 1.3 UX polish (web + Flutter)
- Consolidate `lucide-react` + drop `@mui/icons-material` and `@mui/material` on web (footprint + consistency).
- Move all currency formatting through a `formatCurrency()` util (replace stray `$` in Flutter).
- Localize remaining hardcoded English in Flutter dialogs.
- Accessibility audit pass: focus visibility, ARIA labels, screen-reader walkthrough.
- Add `loading="lazy"` to all images on web; verify `cached_network_image` headers in Flutter.

---

## 2. Mid-Term Improvements (3–9 months)

### 2.1 Schema migration off the KV table
- Design typed Postgres tables (`users, families, family_members, lists, items, receipts, budgets, invites`) with proper foreign keys.
- **Row-Level Security (RLS)** policies — replaces the current app-layer authorization model.
- Dual-write window: KV + new tables in parallel for safety.
- Migrate Edge Function reads/writes table by table.
- Decommission KV reads; keep KV only for ephemeral data (e.g. `list_order`).

### 2.2 iOS launch
- Apple Developer enrollment, provisioning, signing.
- 6-language App Store listing (screenshots, description, keywords).
- TestFlight beta with internal users.
- App Store submission.

### 2.3 Push notifications
- **FCM** (Android) + **APNs** (iOS) via `firebase_messaging`.
- Use cases:
  - Budget threshold crossed (80% / 100%).
  - Family member added a high-priority list / marked items purchased.
  - Recurring item overdue ("You usually buy milk every 4 days — last bought 6 days ago").
  - AI weekly digest available.
- Opt-in per category in Settings.

### 2.4 Product analytics
- **PostHog or Mixpanel** SDK.
- Core events: signup, family-create, family-join, list-create, item-add (typed/voice/scan), receipt-scan, AI-refresh, budget-set, theme-toggle, language-switch.
- Funnels: signup → first list → first item → first receipt.
- Cohort analyses: voice-input adoption, AI engagement.

### 2.5 Web growth
- Bundle code-splitting per route (currently a single chunk).
- Service Worker for offline shell + cache-first asset strategy.
- Open-Graph & Twitter-Card metadata (currently absent).
- Lighthouse score ≥90 across PWA / Performance / SEO.

### 2.6 Tests
- Backend: Deno tests for every endpoint with table-driven cases.
- Web: Vitest + React Testing Library for critical flows (auth, item CRUD, receipt confirm).
- Flutter: widget tests for shell + each feature page, plus integration tests for happy-path auth + add item.

---

## 3. Long-Term Improvements (9–24 months)

### 3.1 Multi-currency & multi-region
- Currency selection per family group (₹, $, €, £, AED, SGD, …).
- Locale-aware number/date formatting throughout.
- Region-specific receipt OCR prompts (US tax, GST, VAT line items).
- Localized App Store / Play Store distribution.

### 3.2 Tablet & web-large layouts
- Side-by-side list-on-left / detail-on-right on tablets and ≥1280 px web.
- Multi-column lists home on tablets.
- Keyboard shortcuts on web (`/` to focus quick-add, `g+l` jump to lists, …).

### 3.3 Subscription / monetization (see §8)
- Free tier: unchanged.
- TrolleyBee+ (Pro): unlimited AI insights, advanced analytics, custom themes, priority OCR, family size > 6.

### 3.4 Smart shopping companion
- In-store mode: detects you've entered a store (geofence) and surfaces the relevant list automatically.
- Aisle ordering: machine-learned ordering of items by historical purchase order (skip backtracking).
- Barcode scanning: identify items + price from package barcodes.
- Brand/price comparison across stores from receipt history (already a stub on web).

### 3.5 Community & social
- "Recipe pack" sharing: a creator publishes a list template (e.g. "Onam Sadhya 2-person") that any family can fork.
- Influencer / homemaker creator program.

### 3.6 Voice-everywhere
- Whole-screen voice mode: "Add 2kg basmati to weekly groceries, set its budget to 500, archive last week's pharmacy list" — interpreted via an LLM intent parser.
- Voice command shortcuts: "Where's my milk this month?" → opens analytics filtered to milk.

---

## 4. AI / Automation Opportunities

| Idea | Description | Tech sketch |
|---|---|---|
| **Auto-categorize items** | Predict category from name (often wrong today; defaults to `other`). | Small embedding-based classifier; can run server-side on item create. |
| **Spelling normalization** | "tamato", "tomatto", "tom" → "tomato" canonical name. | Phonetic distance + LLM fallback. |
| **Reorder by aisle (per-store)** | Learn order from past purchases at each store. | Per-store sequence model. |
| **Predictive lists** | "You're likely shopping for the week — here's your usual list." | Markov / pattern model over weekly recurring purchases. |
| **Nutritional auto-score** | Augment Nutrition Insights with per-item rather than per-family score. | Open Food Facts API + LLM summarizer. |
| **Receipt-line-to-item matching** | Auto-tick items already in the active list when a receipt scan matches them. | Canonical-name + fuzzy match. |
| **Multilingual auto-translate** | A user types in Hindi → other members see Malayalam if they prefer. | LLM translation on item create; store both `display_name` and `display_name_translations`. |
| **AI shopping coach** | Conversational interface ("Help me plan a ₹2000 weekly grocery for a family of 4 with two kids"). | LLM + tool-use into our existing endpoints. |
| **Image-only quick add** | Snap a photo of a single item (not a receipt) → adds it to the list with auto-detected unit & quantity. | GPT-4o-mini vision in single-item mode. |
| **Receipt-driven budget suggestion** | Suggest a monthly budget based on past 3 months' spend. | Server-side aggregate; show in onboarding. |

---

## 5. UX Enhancement Opportunities

| Enhancement | Where |
|---|---|
| Drag-to-reorder within categories on the list detail | List detail |
| Swipe gestures for *purchase* (right) and *delete* (left) | Item rows (Flutter) |
| Inline price entry on toggle ("How much did this cost?" if no price set) | Item toggle |
| Group items by category visually | List detail (toggle) |
| Add item via barcode scanner | New entry path |
| Stickiness: pin a list to the home screen of Android | Android launcher shortcuts |
| Better empty state imagery | Various |
| Animated transitions between routes | All |
| Haptic feedback on critical actions | Flutter |
| Sound feedback (optional) on item-check | Flutter |
| Dark-mode auto-switch at sunset (location-based) | Theme provider |
| Per-user theme override at family level ("My theme") | Already implemented |
| Family-wide news feed: "Spouse bought milk 5 min ago" | New module |

---

## 6. Performance Optimization Ideas

### Frontend (web)
- Route-level code splitting (currently single chunk).
- Service Worker pre-caching of shell assets.
- Replace large `motion` imports with on-demand imports.
- Tree-shake unused `@radix-ui/*` primitives — audit which are actually used.

### Frontend (Flutter)
- Pre-cache `cached_network_image` for top-N avatars in family.
- Use `RepaintBoundary` around expensive list rows.
- Lazy-instantiate chart libraries (`fl_chart`) only on the analytics tab.

### Backend
- Add `text_pattern_ops` indexes on the KV table (`CREATE INDEX ... USING btree(key text_pattern_ops)`).
- Cache `getByPrefix` results in-memory per warm Edge instance for very-frequent reads (item list).
- Compress `imageBase64` upload (current is straight base64 of resized JPEG — could be Brotli'd).
- Move OpenAI calls to streaming responses where the UI can render incrementally.

### Cost
- Self-host OCR for receipts using a smaller open model (e.g. PaddleOCR or Tesseract for line text + a lightweight LLM for structuring).
- Per-family OpenAI quota.
- Cache AI results server-side as well (currently only client-side).

---

## 7. Security Improvements

### Authentication & authorization
- **JWT verification** middleware (highest priority).
- **Row-Level Security** in Postgres once schema migration happens.
- Multi-factor authentication (TOTP) for admins of large families.
- Re-auth gate for destructive actions (delete family, remove member, transfer admin).

### Data protection
- Encrypt PII at rest (email, name) using Supabase's column encryption when on typed schema.
- Right-to-erasure endpoint: `DELETE /user/:id` purges KV + auth row + storage avatar + reassigns / anonymizes attribution.
- Right-to-portability: `GET /user/:id/export` produces a JSON dump of everything we hold on the user.

### Operational
- Secrets rotation policy (anon key, service role key, OpenAI key) — every 90 days.
- IP allow-list for the Supabase dashboard.
- Audit log for admin actions (member removal, admin transfer, budget changes).
- Vulnerability scanning (Snyk / Dependabot) on every PR.

### Compliance posture
- Privacy policy aligned with India DPDP and EU GDPR (data controller is the family admin? or TrolleyBee? — needs counsel).
- Cookie banner on web (only if we add analytics that use cookies).
- Children's privacy: if marketed to families, ensure parental-consent flow for under-13 users.

---

## 8. Infrastructure Upgrades

| Upgrade | Why | When |
|---|---|---|
| Move from single Edge Function to a few namespaced ones (`auth-fn`, `data-fn`, `ai-fn`) | Easier deploys + per-function rate limits | Mid-term |
| **Production vs staging** Supabase projects | Currently single project; staging would catch issues pre-prod | Short-term |
| Postgres point-in-time recovery (PITR) | Beyond default daily backups | Mid-term |
| CDN in front of avatar bucket (signed URLs already exist, but a CDN edge could cache them) | Faster avatar loads | Mid-term |
| Managed log aggregation (Datadog / Logflare) | Today only Supabase Dashboard log viewer | Short-term |
| Uptime monitoring (Better Stack / Pingdom) | External health checks | Short-term |
| Feature flags service (LaunchDarkly / Unleash / PostHog flags) | Safer rollouts | Mid-term |
| Background job runner (Trigger.dev / Inngest) | For scheduled digests, retries, etc. | Mid-term |
| Image processing pipeline (Cloudinary / imgproxy) for receipts + avatars | Smaller payloads, format normalization | Long-term |

---

## 9. Monetization Opportunities

### TrolleyBee+ (Pro tier)
| Free | Pro |
|---|---|
| 1 family group | Multiple family groups (e.g. own household + parents) |
| Up to 6 members | Up to 20 members |
| 5 AI insight refreshes / month | Unlimited |
| 30 receipt scans / month | Unlimited (subject to fair use) |
| Standard analytics | Advanced (cohort analysis, custom date ranges) |
| Light/Dark theme | Custom theme presets |
| Standard support | Priority email support |

Pricing experiments:
- ₹99 / month or ₹999 / year (India).
- $2.99 / month or $24.99 / year (US/EU equivalent).
- 14-day free trial.

### Other revenue streams
- **Affiliate**: link prices to online grocery stores (Bigbasket, Amazon Fresh, Zepto, etc.) and earn referral commission.
- **Brand-sponsored recipe packs** (clearly labeled).
- **B2B**: small grocery stores subscribe to receive structured shopping-list data for their customers (privacy-respecting opt-in).
- **API**: developers can integrate household data into their own apps (e.g. financial apps showing grocery spend).

### Non-revenue considerations
- Avoid ads (especially around AI insights — destroys trust).
- Avoid selling user data — make it a marketing commitment.
- Be explicit about how AI is used and whether prompts are sent to OpenAI (already implied; should be explicit in privacy policy).

---

## 10. Open Questions (for the product team to answer)

1. **Single family vs multiple families per user** — does a user maintain only one household, or do we eventually allow many (e.g. "Home", "Parents", "Roommates")? - Allow many
2. **Geographic focus** — are we India-first, India-only, or building toward global from day one? - India First
3. **Receipt formats** — do we want to support handwritten lists / handwritten receipts? Currently only printed. - Only Printed for now
4. **Voice in Hindi/Telugu code-mixing** — most users mix English brand names into native-language voice; do we treat the brand names as English in the parser, or fully native-script them? - Treat brand names as English in the parser
5. **Data deletion of former family members** — currently we keep their snapshot forever. Should there be a TTL? - Yes have TTL 
6. **Admin succession on disuse** — what happens if the only admin stops opening the app? Should a member be auto-promoted after N months? - Yes after 240 days of inactivity
7. **Family-of-one** — do we want a polished single-user flow, or always nudge toward inviting another member? - Always nudge toward inviting another member
8. **Print / share lists** — useful for users without smartphones in the household. Worth building? - Yes worth building for 20%
9. **Inventory tracking** — past the shopping list: do we want to model what's in the pantry/fridge? (Related: smart expiry.) - Yes smart expiry
10. **Multi-device offline parity** — how important is offline mode for our target audience (lots of intermittent 4G use)? - Yes important for 40% of users

---

## 11. Vision Statement

In 12 months, TrolleyBee should feel like the family's shared "grocery brain": a single place that knows what they buy, how much they spend, what they're running low on, what's healthy, and what's about to expire — in any of six languages, by typing, scanning, or speaking. The product should be invisible: it should disappear into the rhythm of the household.

In 24 months, TrolleyBee should be the default grocery management app for multilingual Indian households, with a path to bring the same model to other multilingual regions (South-east Asia, Middle East, Latin America).
