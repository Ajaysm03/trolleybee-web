# TrolleyBee — Product Requirements Document (PRD)

**Document version:** 1.0
**Last updated:** May 2026
**Status:** Reflects the current implemented state of the React/Vite web app, the Supabase Edge Function backend, and the Flutter Android app in the `Flutter/` subfolder.

---

## 1. Product Overview

**TrolleyBee** is a multilingual, family-oriented grocery management application. It lets a household plan grocery shopping together, capture purchase data via receipt scanning, monitor spending against budgets, and surface AI-assisted recommendations for nutrition, expiry tracking, and budget hygiene.

The product currently exists in two parallel surfaces sharing the same backend:

| Surface | Tech | Status |
|---|---|---|
| Web app | React 18 + Vite 6 + Tailwind v4 | Production-ready, all features implemented |
| Android app | Flutter 3.29 + Riverpod | Feature-equivalent skeleton with the same backend; some advanced features (voice, recurring suggestions, AI sub-features, family member management) are partially or not implemented in Flutter |
| iOS app | — | **Not implemented** (planned) |
| Backend | Supabase Edge Function (Deno + Hono) + Postgres KV store + Supabase Storage | Production-ready, all routes implemented |

---

## 2. Problem Statement

Households currently coordinate grocery lists across messaging apps, paper notes, or single-user note apps. The result is:

1. **Duplicate purchases** — multiple family members buy the same items because there's no shared, real-time list.
2. **No spending visibility** — receipts pile up unanalyzed; the household has no monthly view of grocery spend, top items, or store comparisons.
3. **Manual entry is friction** — typing each item kills adoption; voice and receipt-scan inputs are missing in commodity note apps.
4. **No nutrition or freshness oversight** — leftover produce expires without notice; nutritional balance is invisible.
5. **Language barrier** — Indian households frequently mix English with Malayalam, Hindi, Tamil, Telugu, or Kannada; commodity apps are English-only.

TrolleyBee addresses all five with one shared household workspace, automated input pathways, and culturally-localized UI.

---

## 3. Goals and Objectives

### Business goals
| # | Goal | Measure |
|---|---|---|
| G1 | Become the default grocery management tool for multi-member Indian households | Active families per month |
| G2 | Reduce per-household food waste | Items flagged as "near expiry" actually consumed |
| G3 | Drive consistent return engagement | DAU/MAU ≥ 0.4 |

### Product objectives
- O1. Real-time shared lists with sub-second propagation across family devices.
- O2. Zero-keyboard item entry pathway available on every screen (voice + receipt scan).
- O3. Per-list and per-family budget caps with proactive alerts.
- O4. AI insights that explain spend, recommend nutrition swaps, and predict expiry — refreshable on demand.
- O5. First-class support for 6 languages including 5 Indic scripts.

---

## 4. Target Audience / Users

### Primary personas
| Persona | Description |
|---|---|
| **The Family Admin** | Typically the household member who initiates and "owns" the system. Creates the family group, invites others, sets the monthly budget. Often the primary grocery shopper. |
| **The Family Member** | Spouse, parent, sibling, or child (teen+) who adds items to shared lists, marks items off when bought, scans receipts, sees household analytics. |
| **The Multilingual User** | Speaks a regional Indian language at home but is comfortable mixing English. Uses voice input in their native tongue. |

### Secondary personas
- **The Budget-Conscious Shopper** — opens analytics weekly to track spending vs. budget.
- **The Health-Conscious Shopper** — uses the AI Nutrition Insights and Expiry Tracker to plan healthier purchases.

### Out of scope (current release)
- Single-user-only households (still works, but no family features will be used).
- Businesses / restaurants (no inventory or COGS tooling).
- Non-Indian currencies (UI displays ₹ INR only).

---

## 5. User Roles and Permissions

Two roles, both family-scoped:

| Role | Granted by | Capabilities |
|---|---|---|
| **Admin** | Becomes admin automatically when (a) signing up as a new user, or (b) creating a family group. Can also be transferred. | All Member capabilities, plus: remove members, transfer admin role, set/update family monthly budget, manage list members for *any* list in the family. |
| **Member** | Joins via invite code. | Create lists, edit own & shared lists, mark items purchased, scan receipts, view family-level analytics, view & request AI insights. Cannot remove other members or change family-wide budget. |

> **Edge case currently in the data model:** a user who is removed from a family is reset to `admin` role with `family_group_id = null` so they can start their own family. Their historical attribution on past purchases remains in `former_members:{familyId}`.

**Security note (current state):** Role checks are enforced application-side in the Edge Function for admin-only operations, but the function does **not** verify caller JWTs — it trusts client-supplied `userId` / `requesterId`. This is documented in the TRD as a known security gap to remediate.

---

## 6. Core Features / Modules

### 6.1 Authentication & Onboarding ✅ Implemented
- Email/password sign-up (auto-confirmed at the Supabase level).
- Email/password log-in.
- Google OAuth sign-in (PKCE flow).
- Forgot-password / reset-link.
- 5-step swipe carousel onboarding (web only; not yet in Flutter).
- Family setup wizard (create or join with invite code).

### 6.2 Family Management ✅ Implemented
- Create a named family group with a 6-character invite code (excludes I, O, 0, 1 for clarity).
- Join via invite code or QR code (web has a built-in QR generator/scanner; Flutter generates QR for sharing only).
- Member list with admin badges and avatars.
- Admin can remove a member or transfer admin role to any current member.
- Monthly family budget (admin-only) with alerts at 80% and 100% of cap.
- Historical roster of former members preserved for purchase attribution.

### 6.3 Grocery Lists ✅ Implemented
- Multiple named lists per family (e.g. "Weekly Groceries", "Pharmacy", "Birthday Party").
- Icon picker (🛒 🥗 🍕 🏠 💊 🎁 🐾 🌿).
- Per-list member-visibility selector (admin or list creator can pick which family members see the list).
- Per-list budget cap with progress indicator.
- Archive / unarchive / delete.
- Live `item_count` and `purchased_count` computed by the backend.

### 6.4 Grocery Items ✅ Implemented (Flutter partially)
- Add, edit, delete, mark purchased / unpurchased.
- Quantity + unit + category + brand + price + notes.
- Per-item attribution: `created_by`, `purchased_by` (preserved even if the user later leaves).
- Custom drag-and-drop ordering (web ✅, Flutter ❌).
- **Smart Quick Add (web only):** natural-language parser converts "2kg rice and 1L milk" into structured items.
- **Smart Suggestions (web only):** autocomplete from past purchases + canonical-name dictionary.
- **Recurring Suggestions (web only):** items purchased ≥2 times with an average interval between 1–90 days are auto-suggested when overdue.

### 6.5 Voice Input ⚠️ Partial
- **Web ✅:** Web Speech API in 6 locales (en-US, ml-IN, hi-IN, ta-IN, te-IN, kn-IN). Live interim transcript, parsed-item preview sheet with per-item undo.
- **Flutter ❌:** Not implemented.

### 6.6 Receipt Scanning ✅ Implemented (both)
- Camera capture or image upload.
- Client-side resize (max 1600×2400, JPEG 0.85, slight contrast boost) before upload.
- Backend OCR via OpenAI GPT-4o-mini vision → returns `{ store_name, date, items[], total }`.
- Editable scanned-items preview with per-item select.
- Duplicate detection against existing list items (web only).
- Confirmation pushes items to a chosen list as already-purchased, and records the receipt in history.

### 6.7 Analytics ✅ Implemented
- Total spent (month-to-date and lifetime).
- Items bought count.
- Monthly spending chart (last N months).
- Top 10 items (by total spend or count).
- Category breakdown.
- Price trends per canonical item (web only).
- Budget Report export to PNG (web only, via html2canvas-pro).

### 6.8 AI Hub ⚠️ Partial
| Feature | Web | Flutter |
|---|---|---|
| Budget Advisor (4–6 spend-management tips) | ✅ | ✅ |
| Nutrition Insights (score, healthier swaps) | ✅ | ⚠️ Backend call wired up; UI minimal |
| Expiry Tracker (per-item expiry estimate, urgency, recipe suggestion) | ✅ | ⚠️ Backend call wired up; UI minimal |
| 7-day localStorage cache | ✅ | ❌ |

Implementation note: All AI requests are server-proxied to OpenAI `gpt-4o-mini`. The client never holds the OpenAI key.

### 6.9 Settings ✅ Implemented (both)
- Edit profile name + avatar (custom avatar disables OAuth-avatar overwrite).
- Language selector (6 languages).
- Theme: Light / Dark / System (web defaults to System; Flutter respects same setting).
- Sign out.
- Family management UI: members list, remove, transfer admin, monthly budget goal (admin).
- Invite QR code (web has both generator + button; Flutter has generator).

### 6.10 Localization ✅ Implemented
- 6 languages: English (en), Malayalam (ml), Hindi (hi), Tamil (ta), Telugu (te), Kannada (kn).
- ~270 translation keys per language across all namespaces.
- Item-name dictionary localized for common groceries (milk, rice, eggs, onion, tomato…).
- Unit names localized (ml, kg, liter…).
- RTL: **Not required** (all six languages are LTR).
- Fonts: Inter (Latin) + Noto Sans variants (Malayalam, Devanagari, Tamil, Telugu, Kannada).

### 6.11 Real-time Sync ✅ Web / ❌ Flutter
- Web uses Supabase Realtime channels keyed by family group with a 500 ms debounced refetch and a 120 s fallback poll.
- Flutter has no realtime sync — uses pull-to-refresh + manual `ref.invalidate()`.

### 6.12 Theme Toggle ✅ Implemented (both)
- 300 ms cross-property transition on `<html>` during theme switch (web).
- Flutter uses Material 3 `ThemeMode` switching.

---

## 7. Functional Requirements

### FR-AUTH (Authentication)
- FR-AUTH-1: User shall be able to sign up with email + password and a chosen display name.
- FR-AUTH-2: User shall be able to sign in via Google OAuth (PKCE redirect).
- FR-AUTH-3: User shall remain signed in across app restarts; the session shall auto-refresh.
- FR-AUTH-4: User shall be able to request a password-reset email.
- FR-AUTH-5: After sign-in, a user without a family group shall be routed to the family-setup screen.

### FR-FAMILY (Family Management)
- FR-FAMILY-1: A new account shall start with `role='admin'` and no family group.
- FR-FAMILY-2: Creating a family group shall generate a 6-character invite code from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`.
- FR-FAMILY-3: Joining a family via invite code shall set `role='member'`.
- FR-FAMILY-4: Only an admin shall be able to remove members, transfer admin role, or change the family-monthly-budget.
- FR-FAMILY-5: Removing a member shall preserve their historical attribution under `former_members:{familyId}` and shall transfer ownership of any lists they created to the requesting admin.

### FR-LIST (Lists)
- FR-LIST-1: A family member shall be able to create a list with a name and emoji icon.
- FR-LIST-2: The list creator or family admin shall be able to manage which family members see the list.
- FR-LIST-3: The list creator shall always be implicitly included in `member_ids` (cannot be removed from own list).
- FR-LIST-4: Any list member shall be able to archive, unarchive, or delete the list. (Deletion cascades all items.)
- FR-LIST-5: A list shall optionally carry a numeric budget; values ≤ 0 shall be stored as `null` ("no budget").

### FR-ITEM (Items)
- FR-ITEM-1: A user shall be able to add an item with at minimum a display name.
- FR-ITEM-2: An item shall carry quantity (default 1), unit (default "pcs"), and category (default "other").
- FR-ITEM-3: Toggling purchased shall stamp `purchased_by`, `purchased_by_name`, and `purchased_at`. Toggling back shall clear them.
- FR-ITEM-4: Items shall be sorted by creation time ascending; if a `list_order:{listId}` exists, that custom order shall be applied.
- FR-ITEM-5: Bulk-add (used by receipt import) shall accept caller-supplied `is_purchased / purchased_at` so receipt scans can record retrospective purchases.

### FR-RECEIPT (Receipt scanning)
- FR-RECEIPT-1: The client shall resize uploaded images to at most 1600×2400 JPEG @ 0.85 before transmission.
- FR-RECEIPT-2: Image size > 20 MB shall be rejected client-side.
- FR-RECEIPT-3: A non-receipt image shall return HTTP 200 with `error: 'not_a_receipt'`, not a server error.
- FR-RECEIPT-4: On confirm-and-save, all selected items shall be appended to a target list as `is_purchased = true` with `purchased_at = receipt_date`.
- FR-RECEIPT-5: The receipt itself shall be recorded under `receipt:{familyGroupId}:{receiptId}` for analytics.

### FR-AI
- FR-AI-1: AI endpoints shall return HTTP 503 if `OPENAI_API_KEY` is not configured.
- FR-AI-2: AI responses shall be cached client-side for 7 days, scoped by `familyGroupId + language` (web only).
- FR-AI-3: The user shall be able to force-refresh AI insights bypassing the cache.

### FR-ANALYTICS
- FR-ANALYTICS-1: The analytics endpoint shall compute totalSpent, totalItemsBought, monthly trend, top items, and price history from purchased items in non-archived lists.
- FR-ANALYTICS-2: Budget alerts shall be issued at ≥80% (warning) and ≥100% (critical) of any list-level or family-monthly budget.

### FR-LOCALE
- FR-LOCALE-1: The user-selected language shall persist on the user profile (`user.language`).
- FR-LOCALE-2: All UI strings, voice locales, and AI prompts shall switch with the active language.

### FR-OFFLINE (status: ❌ not implemented)
- Currently both clients require network connectivity for all data operations.

---

## 8. Non-Functional Requirements

| # | Category | Requirement |
|---|---|---|
| NFR-1 | Performance | Initial paint < 2 s on a mid-tier Android device on 4G. List-detail open < 500 ms once data is cached. |
| NFR-2 | Performance | Receipt scan end-to-end (resize + upload + OCR) ≤ 10 s on typical conditions. |
| NFR-3 | Realtime | Cross-device list updates propagate ≤ 2 s on web (currently). |
| NFR-4 | Reliability | Edge function failures shall return structured errors; the client shall surface a readable message and a retry affordance. |
| NFR-5 | Security | Sensitive credentials (Supabase service-role key, OpenAI key) shall live only on the server. |
| NFR-6 | Security | **Gap** (planned): All mutating endpoints shall verify caller identity from a Supabase JWT, not from request-body `userId`. |
| NFR-7 | Accessibility | All interactive elements shall have a minimum 44×44 px touch target on mobile. Colour contrast shall meet WCAG AA in both themes. |
| NFR-8 | Internationalization | All user-facing strings shall be sourced from the localization layer; no hardcoded English in feature code. (Currently mostly satisfied; some Flutter dialogs still hardcode English fallback.) |
| NFR-9 | Compatibility | Android: minSdk 21 (Android 5.0). Web: latest 2 versions of Chrome, Safari, Firefox, Edge. |
| NFR-10 | Data freshness | Backend computes `item_count`, `purchased_count`, analytics, and budget alerts on read — no stale-cache UX. |

---

## 9. User Stories (selected)

### Authentication
- US-1. *As a new user*, I want to create an account with my email so I can use the app immediately without waiting for confirmation.
- US-2. *As a returning user*, I want to sign in with Google so I don't have to remember another password.

### Family
- US-3. *As the family admin*, I want to generate an invite code so my spouse can join the same household.
- US-4. *As a family member*, I want to join by scanning a QR code from my partner's phone.
- US-5. *As the admin*, I want to set a monthly budget so the household has a shared spend target.
- US-6. *As the admin*, I want to remove an inactive member but still see their purchase history.

### Lists & items
- US-7. *As a shopper*, I want to add items quickly by typing "2 kg basmati rice, 1 L milk" so I don't have to fill a form per item.
- US-8. *As a shopper at the store*, I want to tap a checkbox to mark an item bought so my family sees it immediately.
- US-9. *As a list creator*, I want to control who in my family sees a list (e.g. a surprise birthday list).
- US-10. *As a list creator*, I want to set a budget for this trip so I know if I'm overspending.

### Voice & receipts
- US-11. *As a Malayalam-speaking user*, I want to dictate "രണ്ട് കിലോ ഉള്ളി" (two kilos onion) and have it added correctly.
- US-12. *As a shopper at home unpacking groceries*, I want to snap the receipt and have it auto-checkmark items I bought.

### Analytics & AI
- US-13. *As the budget-conscious member*, I want a monthly trend chart so I know if spending is climbing.
- US-14. *As a health-conscious member*, I want AI suggestions for healthier substitutes for what we usually buy.
- US-15. *As an admin*, I want a warning when we hit 80% of our monthly budget.

---

## 10. Acceptance Criteria (per feature, examples)

### Add item
- [x] Typing a name + tapping the add button creates the item and clears the input.
- [x] An empty name is rejected (no API call made).
- [x] The list's `item_count` increments and the new item appears at the top of the "Pending" section.
- [x] Failure shows a toast/snackbar with the underlying error.

### Toggle purchased
- [x] Tap the checkbox → row crossed out + moved to "Purchased" section.
- [x] `purchased_by_name` (current user) appears under the item.
- [x] Tap again → item un-purchased; attribution cleared.
- [x] Network failure → optimistic update reverts (web only).

### Receipt scan
- [x] Photo from camera or gallery enters the scanner.
- [x] Phase indicator shows resizing → uploading → processing.
- [x] OCR result lists items with quantity, unit, price (editable).
- [x] User picks a target list; "Add to list" appends as already purchased.
- [x] A non-receipt image shows a friendly "not a receipt" message with a retake button.

### Family invite
- [x] Admin sees a 6-char invite code in Settings and on a QR code.
- [x] A new user enters the code → joins the family with `role='member'`.
- [x] Invalid code shows a clear error.

### Budget alert
- [x] When list spend crosses 80% of budget → warning indicator on the list card.
- [x] When list spend crosses 100% → critical indicator.
- [x] When family month-to-date spend crosses 80% / 100% of family monthly budget → warning / critical toast (web only, via `BudgetAlertProvider`).

---

## 11. Business Rules

| Rule | Statement |
|---|---|
| BR-1 | A user belongs to at most one family group at a time. |
| BR-2 | A removed user's `role` resets to `admin` so they can create a new family. |
| BR-3 | A list creator is always in `member_ids` (cannot be removed from own list). |
| BR-4 | When admin removes a member who owned lists, ownership transfers to the requesting admin. |
| BR-5 | Family monthly budget and list-level budget values ≤ 0 are stored as `null` ("no budget"). |
| BR-6 | Budget alerts fire at exactly 80% (warning) and 100% (critical) of cap. |
| BR-7 | Item canonical name = `display_name.toLowerCase()` unless explicitly set; used for recurring detection and analytics grouping. |
| BR-8 | Receipt OCR currency is forced to INR (₹). |
| BR-9 | A user's custom avatar upload sets `avatar_custom=true`, suppressing future OAuth avatar overwrites. |
| BR-10 | Avatar signed URLs are valid for 1 year (365 days). |
| BR-11 | OAuth and signup flows share a single idempotent `/user/ensure` endpoint that creates-or-syncs the profile. |
| BR-12 | Recurring detection: ≥ 2 purchases, average interval 1–90 days, surface when `daysSinceLast ≥ 0.8 × avgInterval`. Top 15 returned, sorted by overdue days. |

---

## 12. Constraints and Assumptions

### Constraints
- **Single currency (₹ INR)** is hardcoded; multi-currency requires data-model and UI changes.
- **Voice input on web** depends on the browser's `SpeechRecognition` API — currently Chrome/Edge/Safari only; Firefox lacks support.
- **Receipt OCR** depends on OpenAI availability and per-request cost; the function returns 503 if the key is unset.
- **Backend storage** uses a single Postgres KV table `kv_store_22eacafe` — there's no relational schema or query optimizer support.
- **No JWT verification middleware** on the backend means all data operations currently trust client-supplied IDs.

### Assumptions
- The user is online for all data operations; no offline-first storage is implemented.
- Push notifications are not yet integrated; budget alerts are surfaced only inside the app.
- Family sizes are typically 2–6 members; no large-group (>20) load testing has been performed.
- Receipts are printed in Latin or Indic scripts that GPT-4o-mini handles natively.

---

## 13. Success Metrics

| Metric | Target (12-month) |
|---|---|
| Active families per month | 5,000 |
| Avg list items per household per week | ≥ 20 |
| Receipt scans per active family per month | ≥ 4 |
| Voice-input adoption (% of items added via voice) | ≥ 15% |
| AI insight refresh rate per family per month | ≥ 2 |
| 7-day retention of new users | ≥ 35% |
| 30-day retention of new users | ≥ 20% |
| Budget feature adoption (families with ≥1 budget set) | ≥ 30% |
| Crash-free sessions (Android) | ≥ 99.5% |
| Mean receipt-scan accuracy (items detected / items present) | ≥ 90% |
