# TrolleyBee — Product Requirements Document (PRD)

**Document version:** 2.1
**Last updated:** December 2026
**Status:** Reflects the implemented state of the React/Vite web app (hosted on Vercel, with its own API, a Neon Postgres database and Better Auth sign-in). The web app is the only client: on phones and tablets it is used as an installable PWA ("Add to Home Screen").

---

## What changed in v2.0

- **New backend.** The app moved from Supabase to Vercel (static site plus one API function at `/api/*`), with a Neon Postgres database and Better Auth for sign-in. See `DEPLOYMENT.md` at the repo root.
- **Security fixed.** The server now identifies the caller from their session cookie and checks that they belong to the family (and, where needed, are an admin) on every request. It no longer trusts user ids sent by the browser.
- **Sign-in.** Email/password (minimum 8 characters) and Google. Password reset now really works: the email link opens a "Choose a new password" page.
- **Families.** Invite links and QR codes (`/join?code=…`), a working "Leave family", membership in several families with a switcher, and roles held separately for each family.
- **Lists.** A new list is private to its creator unless members are chosen. Only the list creator or a family admin can change list members, budget, archive state or delete the list.
- **Money.** An item's `price` is the **line total** for the whole quantity, everywhere. Receipt prices are no longer counted twice. Currency (INR, USD, EUR, AED, SGD) is a family setting used across the app.
- **Live updates.** Realtime sockets were replaced by polling: about every 5 s on an open list, 15 s for the lists overview and 60 s for family data, only while the tab is visible.
- **AI.** All AI runs on the server, with a daily limit of 50 AI calls per family and a server-side cache.
- **Receipts.** A receipt can have up to 8 pages (photos). Re-adding items from receipt history creates a shopping reminder and is **not** counted as spend.
- **Mobile-first layout and accessibility** (tested from 320 to 1280 px wide), and a PWA that updates itself.
- **Web/PWA only (v2.1, 2 Dec 2026).** The separate Flutter app was dropped; phones and tablets use the installable web app. Page zoom is locked on phones and tablets (no pinch or double-tap zoom, no zoom when a text field is focused), and receipt photos open in a full-screen viewer that supports pinch-to-zoom, double-tap zoom and drag-to-pan (§6.6, §6.13).
- **Known gaps** are listed in §12.3.

---

## 1. Product Overview

**TrolleyBee** is a multilingual, family-oriented grocery management app. A household plans its shopping together on shared lists, records purchases by scanning receipts, tracks spending against budgets, and gets AI help with budgeting, nutrition and food expiry.

| Surface | Tech | Status |
|---|---|---|
| Web app (installable PWA) | React 18 + Vite 6 + Tailwind v4 | ✅ Live at https://trolleybee-web.vercel.app |
| Web backend | Hono API in one Vercel Function (`/api/*`), Neon Postgres, Better Auth | ✅ Live |
| Phones and tablets | The same web app, installed as a PWA ("Add to Home Screen") | ✅ Live. Responsive layout: phones first, then tablets and desktop. |

---

## 2. Problem Statement

Households coordinate grocery lists across messaging apps, paper notes, or single-user note apps. The result is:

1. **Duplicate purchases** — several family members buy the same thing because there is no shared, up-to-date list.
2. **No spending visibility** — receipts pile up unanalysed; there is no monthly view of grocery spend, top items, or stores.
3. **Manual entry is friction** — typing each item kills adoption; voice and receipt-scan input are missing in ordinary note apps.
4. **No nutrition or freshness oversight** — produce expires unnoticed; nutritional balance is invisible.
5. **Language barrier** — Indian households often mix English with Malayalam, Hindi, Tamil, Telugu or Kannada; ordinary apps are English-only.

TrolleyBee addresses all five with one shared household workspace, faster ways to enter items, and a localised UI.

---

## 3. Goals and Objectives

### Business goals
| # | Goal | Measure |
|---|---|---|
| G1 | Become the default grocery management tool for multi-member Indian households | Active families per month |
| G2 | Reduce per-household food waste | Items flagged as "near expiry" actually consumed |
| G3 | Drive consistent return engagement | DAU/MAU ≥ 0.4 |

### Product objectives
- O1. Shared lists that stay in step across family devices (changes visible within ~5 s on an open list).
- O2. A no-typing way to add items on every list (voice + receipt scan).
- O3. Per-list and per-family budget caps with proactive alerts.
- O4. AI insights that explain spend, suggest nutrition swaps, and estimate expiry — refreshable on demand, within a fair daily limit.
- O5. Support for 6 languages, including 5 Indic scripts.
- O6. A mobile-first experience that works well on small phones (from 320 px wide) and scales up to desktop.

---

## 4. Target Audience / Users

### Primary personas
| Persona | Description |
|---|---|
| **The Family Admin** | The household member who sets things up. Creates the family, invites others, sets the monthly budget. Often the main shopper. |
| **The Family Member** | Spouse, parent, sibling or teen who adds items, ticks them off, scans receipts and views household analytics. |
| **The Multilingual User** | Speaks a regional Indian language at home but is comfortable mixing in English. Uses voice input in their own language. |

### Secondary personas
- **The Budget-Conscious Shopper** — checks analytics weekly against the budget.
- **The Health-Conscious Shopper** — uses AI Nutrition Insights and the Expiry Tracker.
- **The Multi-Household User** — belongs to more than one family (for example their own home and their parents') and switches between them.

### Out of scope (current release)
- Businesses / restaurants (no inventory or cost-of-goods tooling).
- Offline use (the app needs a network connection for data).

---

## 5. User Roles and Permissions

Roles are held **per family**. A user can be an admin in one family and a member in another. The server checks the role from the signed-in session on every request.

| Role | How you get it | Capabilities |
|---|---|---|
| **Admin** | Creating a family; having admin transferred to you; or being the longest-standing member when the last admin leaves. | Everything a Member can do, plus: see every list in the family, remove members, transfer the admin role, rename the family, set the family monthly budget, and manage members/budget/archive/delete on **any** list. |
| **Member** | Joining with an invite code, link or QR code. | Create lists; see lists shared with them; add, edit, tick and delete items on those lists; manage lists they created; scan receipts; change the family currency; view analytics, activity and AI insights; leave the family. |

Rules that apply to everyone:
- A user with no family is sent to family setup before they can use the main app.
- Leaving or being removed keeps the person's name on past purchases (as a "former member").
- When a member leaves or is removed, lists they created pass to an admin.

---

## 6. Core Features / Modules

Status legend: ✅ implemented, ⚠️ partial, ❌ not implemented. TrolleyBee has one client, the web app, used in the browser or installed as a PWA.

### 6.1 Authentication & Onboarding ✅
- Email/password sign-up and log-in; passwords must be at least 8 characters.
- Google sign-in, shown only when the server reports it is configured (it is configured in production). A Google account with the same email is linked to the existing account.
- Clear error messages: wrong password, account already exists, too many attempts, Google sign-in cancelled, "email already registered — log in with your password first".
- Forgot password → reset email → **Choose a new password** page (`/reset-password`). Links expire after 1 hour and work once. A successful reset signs the user out on other devices.
- Sessions are stored in a secure, http-only cookie. If a session expires, the user is returned to the login page.
- 5-step onboarding carousel on first visit.
- Family setup: create a family or join with an invite code (pre-filled when the user arrived from an invite link).

### 6.2 Family Management ✅
- Create a named family with a 6-character invite code (letters and digits, excluding I, O, 0 and 1).
- Invite by code, **link** (`/join?code=XXXXXX`) or **QR code** of that link. The link can be copied or shared from Settings.
- The invite code from a link is remembered while the person signs up or logs in, so they don't have to type it.
- An existing user who opens an invite link is asked "Join another family?" and keeps their current family.
- **Multiple families**: a user can belong to several families and switch the active one in Settings. Lists, analytics, budget and currency follow the active family.
- Member list with admin badges and avatars. Admins can remove a member or transfer the admin role.
- **Leave family** (with confirmation). If the last admin leaves, the longest-standing member becomes admin. If the last member leaves, the family and its data are deleted. The user then moves to another family they belong to, or to family setup.
- Monthly family budget (admin only) with alerts at 80% and 100%.
- Former members are kept for purchase attribution.

### 6.3 Grocery Lists ✅
- Multiple named lists per family, each with an emoji icon.
- **Privacy:** a new list is private to its creator unless the creator picks family members to share it with. Family admins can see all lists. (Older lists with no member list are shared with the whole family.)
- Only the list creator or a family admin can manage list members, set the list budget, archive/unarchive or delete the list. The creator always stays on their own list.
- Per-list budget with a progress indicator.
- Sort (recent, A–Z, purchased last), share as text, copy, and print.
- Item and purchased counts computed by the server.
- "Predicted list" card on the lists page (AI) and a celebration when every item on a list is ticked.

### 6.4 Grocery Items ✅
- Add, edit, delete, mark purchased / not purchased.
- Quantity, unit, category, brand, notes and **price**.
- **Price is the line total** for the whole quantity (2 kg rice at ₹120 total → price 120, not 240). Spend everywhere is the sum of these prices.
- Attribution: who added the item and who bought it (kept even if they later leave).
- Drag-and-drop ordering (touch and mouse).
- Swipe right to edit, swipe left to delete; a quick edit sheet and a full edit sheet.
- **Smart Quick Add:** "2kg rice and 1L milk" becomes two structured items.
- **Smart Suggestions:** autocomplete from past purchases and a built-in grocery dictionary.
- **Recurring Suggestions ("Buy again"):** items bought at least twice at a regular interval are suggested when due.
- ⚠️ **Nutrition badge:** designed to show a score from OpenFoodFacts, but the browser request is blocked by CORS, so no badge appears. Needs a server proxy.

### 6.5 Voice Input ✅
- Web Speech API in 6 locales (en-US, ml-IN, hi-IN, ta-IN, te-IN, kn-IN), live transcript, and a preview of parsed items before adding.
- Works in Chrome, Edge and Safari; Firefox has no speech recognition.

### 6.6 Receipt Scanning ✅
- Take photos or upload images. A receipt can have **up to 8 pages**; photos over 20 MB are rejected and pages are shrunk so the whole request stays under about 4 MB.
- The server reads the receipt with OpenAI vision and returns store, date, items, subtotal/tax and total.
- The user reviews and edits items, sees which ones are already on the chosen list, then adds them to a list **as purchased** on the receipt date. The receipt is saved to history.
- Receipt history: view past receipts, delete them, or **re-add** their items to a list. Re-added items are added as **not purchased** (a shopping reminder) and do **not** count as spend.
- Receipt stats and store price comparison.
- Scanning is limited to 10 scans per user per 10 minutes. A photo that isn't a receipt shows a friendly "not a receipt" message.
- **Zoomable receipt viewer:** tapping a receipt photo opens it full screen, where it can be pinch-zoomed, double-tap zoomed and dragged to pan. This is the only place in the app where zooming is allowed (see §6.13).

### 6.7 Analytics ✅
- Total spent (month to date and overall), items bought, monthly spending chart, top items, category breakdown, price history.
- Budget report export to PNG.
- All amounts use the family's currency.

### 6.8 Activity Feed ✅
- A family timeline of items added, bought and deleted and lists created (newest 200 kept).

### 6.9 AI Assistant ⚠️ (built, currently unavailable)
| Feature | Status |
|---|---|
| Budget Advisor (spend-management tips) | ✅ |
| Nutrition Insights (score, healthier swaps) | ✅ |
| Expiry Tracker (expiry estimates, urgency, recipe ideas) | ✅ |
| Shopping Coach (floating chat assistant) | ✅ |
| Predicted shopping list | ✅ |
| Item translation, learned aisle order | ✅ |

- All AI calls go through the server; the browser never holds the OpenAI key.
- **Daily limit:** 50 AI calls per family per day (UTC). Cached answers do not use up the limit, and a failed call is given back. When the limit is reached, the user is told to try again tomorrow.
- Results are cached on the server and in the browser for 7 days per family and language; the user can refresh.
- **Availability:** the OpenAI account currently has no credit, so AI features (including receipt reading) show "temporarily unavailable" until billing is added.

### 6.10 Settings ✅
- Opened from the avatar button (with a gear badge) in the top-right of the header; on wide screens also from the sidebar.
- Edit profile name and avatar (avatars are stored as small images on the profile).
- Language (6), theme (Light / Dark / System), **currency** (INR, USD, EUR, AED, SGD — saved on the family and used on every screen), celebration sound on/off.
- Family: switch family, create or join another family, members list, remove member / transfer admin (admin), invite code with copy, link and QR code, monthly budget goal (admin), **Leave family**.
- Sign out.

### 6.11 Localization ✅
- 6 languages: English, Malayalam, Hindi, Tamil, Telugu, Kannada (all left-to-right).
- Localised grocery item names and units.
- Fonts: Inter (Latin) + Noto Sans variants for the five Indic scripts.
- ⚠️ Some newer receipt and AI messages are English-only. Number grouping uses the Indian style (1,00,000) for every currency.

### 6.12 Live Updates ✅
- The web app polls for changes while the tab is visible: about every **5 s** on an open list, **15 s** for the lists overview, **60 s** for family data. It refreshes immediately when the tab becomes visible again, the window regains focus or the device comes back online.

### 6.13 Responsive Layout & PWA ✅
- Mobile-first. Phones get a floating bottom bar with 5 tabs (My Lists, Analytics, Scan Receipt, AI Assistant, Activity); desktops (≥ 1280 px) get a left sidebar that also includes Settings.
- Handles iPhone notches/home indicator and the moving mobile address bar.
- Installable PWA ("Add to Home Screen"); this is the mobile app on phones and tablets. New versions are applied automatically on the next load.
- **Zoom lock on phones and tablets:** pinch-zoom and double-tap zoom of the page are disabled, and focusing a text field no longer zooms the page. The layout still adapts to the device width. Users who need larger text can raise the phone's system font size. The receipt photo viewer is the one exception (§6.6).

### 6.14 Notifications ❌
- No push notifications. Budget alerts and expiry reminders appear only inside the app / browser.

---

## 7. Functional Requirements

### FR-AUTH (Authentication)
- FR-AUTH-1: A user shall be able to sign up with name, email and a password of at least 8 characters.
- FR-AUTH-2: A user shall be able to sign in with Google when the server has Google configured; the Google button shall be hidden otherwise.
- FR-AUTH-3: The session shall persist across restarts in a secure http-only cookie. When any request returns 401, the app shall return the user to the login page.
- FR-AUTH-4: A user shall be able to request a password-reset email, open the link, and set a new password (min 8 characters, entered twice). Expired or used links shall show a clear message with a way to request a new one.
- FR-AUTH-5: After a password reset, the user's other sessions shall be signed out.
- FR-AUTH-6: After sign-in, a user with no family shall be sent to family setup.

### FR-FAMILY (Family Management)
- FR-FAMILY-1: Creating a family shall generate a 6-character invite code from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, make the creator its admin and make it their active family.
- FR-FAMILY-2: Joining by code, link or QR shall make the user a member of that family and make it their active family. Codes are case-insensitive.
- FR-FAMILY-3: An invite code arriving via `/join?code=` shall be remembered through sign-up or log-in and pre-filled in family setup. A user already in a family shall be asked to confirm joining another one.
- FR-FAMILY-4: A user may belong to several families and shall be able to switch the active family.
- FR-FAMILY-5: Only an admin of that family shall be able to remove members, transfer admin, rename the family or set the monthly budget.
- FR-FAMILY-6: Any member shall be able to leave a family. If the last admin leaves, the longest-standing remaining member shall become admin. If the last member leaves, the family shall be deleted.
- FR-FAMILY-7: A member who leaves or is removed shall be kept as a former member for attribution, and lists they created shall pass to an admin.
- FR-FAMILY-8: Every family request shall be checked against the signed-in user's membership; non-members get 403.

### FR-LIST (Lists)
- FR-LIST-1: A family member shall be able to create a list with a name (1–80 characters) and emoji icon, optionally choosing family members to share it with.
- FR-LIST-2: A list with no chosen members shall be visible only to its creator (and family admins).
- FR-LIST-3: Only the list creator or a family admin shall be able to change list members, budget or archive state, or delete the list. The creator cannot be removed from their own list.
- FR-LIST-4: Deleting a list shall delete its items.
- FR-LIST-5: A list budget ≤ 0 shall be stored as "no budget".

### FR-ITEM (Items)
- FR-ITEM-1: A user with access to a list shall be able to add an item with at least a name.
- FR-ITEM-2: An item shall have quantity (default 1), unit (default "pcs") and category (default "other").
- FR-ITEM-3: An item's price shall be the line total for its whole quantity and shall never be multiplied by quantity.
- FR-ITEM-4: Ticking an item shall record who bought it and when; unticking shall clear this.
- FR-ITEM-5: The user's custom order shall be kept per list.
- FR-ITEM-6: Bulk add (used by receipts) shall accept already-purchased items with a purchase date.

### FR-RECEIPT (Receipt scanning)
- FR-RECEIPT-1: A receipt scan shall accept 1–8 pages; the client shall resize them so the request is under ~4 MB, and reject single files over 20 MB.
- FR-RECEIPT-2: An image that isn't a receipt shall return `error: 'not_a_receipt'` (not a server error).
- FR-RECEIPT-3: Confirming a scan shall add the selected items to the chosen list as purchased on the receipt date and save the receipt to history.
- FR-RECEIPT-4: Re-adding items from receipt history shall add them as not purchased and shall not create spend or a new history entry.
- FR-RECEIPT-5: Scans shall be rate-limited per user.

### FR-AI
- FR-AI-1: AI endpoints shall return 503 with a "temporarily unavailable" message when AI is not configured or the provider account has no credit.
- FR-AI-2: Each family shall have a daily limit of 50 AI calls; cached answers shall not count, and failed calls shall be refunded. Over the limit, the server returns 429 with a "try again tomorrow" message.
- FR-AI-3: AI answers shall be cached (server and browser, 7 days, per family and language) and the user shall be able to refresh.
- FR-AI-4: AI output shall be validated on the server before it is returned.

### FR-ANALYTICS
- FR-ANALYTICS-1: Analytics shall compute total spent (sum of purchased item prices), items bought, monthly trend, top items and price history for the active family.
- FR-ANALYTICS-2: Budget alerts shall fire at ≥ 80% (warning) and ≥ 100% (critical) of a list budget or the family monthly budget.

### FR-SETTINGS / FR-LOCALE
- FR-LOCALE-1: Language and theme shall be saved on the user's profile.
- FR-LOCALE-2: All UI strings and voice locales shall follow the selected language.
- FR-CURRENCY-1: Currency shall be saved on the family and used for every amount shown in the app.

### FR-SYNC
- FR-SYNC-1: An open list shall refresh about every 5 s while visible; lists every 15 s; family data every 60 s. No polling while the tab is hidden.

### FR-OFFLINE (status: ❌ not implemented)
- The app needs a network connection for all data operations.

---

## 8. Non-Functional Requirements

| # | Category | Requirement |
|---|---|---|
| NFR-1 | Performance | First paint < 2 s on a mid-range Android phone on 4G. Opening a list < 500 ms once data is loaded. |
| NFR-2 | Performance | Receipt scan end to end ≤ 10 s in typical conditions (server time limit 60 s). |
| NFR-3 | Sync | Changes on an open list appear on other devices within ~5 s. |
| NFR-4 | Reliability | API errors return a clear message; the app shows it as a toast with a retry where it makes sense. |
| NFR-5 | Security | Secrets (database URL, auth secret, OpenAI/Google/Resend keys) live only on the server. |
| NFR-6 | Security | Every non-public endpoint identifies the caller from the session and checks family membership / admin role / list access. ✅ Done in v2.0. |
| NFR-7 | Accessibility | Tap targets of at least 40–44 px; text no smaller than 10–11 px; form labels linked to inputs; icon buttons have labels; toggles use switch roles; WCAG AA contrast in both themes. |
| NFR-8 | Responsive | Usable from 320 px to 1280 px+ wide, phones first. Respect iPhone safe areas; dialogs and sheets always sit above the navigation bar. On phones and tablets the page does not zoom (pinch, double-tap or input focus); only the receipt photo viewer zooms. |
| NFR-9 | Internationalization | User-facing strings come from the localisation layer. (Gap: some receipt/AI strings are English-only.) |
| NFR-10 | Compatibility | Latest 2 versions of Chrome, Safari, Firefox, Edge, including iPhone/iPad Safari and Android Chrome (installed PWA). |
| NFR-11 | PWA | Installable; a new version takes effect on the next load without manual cache clearing. |
| NFR-12 | Data freshness | Counts, analytics and budget alerts are computed by the server on each read. |

---

## 9. User Stories (selected)

### Authentication
- US-1. *As a new user*, I want to create an account with my email and start immediately.
- US-2. *As a returning user*, I want to sign in with Google so I don't need another password.
- US-3. *As a user who forgot my password*, I want an email link that lets me choose a new password.

### Family
- US-4. *As the family admin*, I want to send my spouse an invite link so they can join with one tap.
- US-5. *As a family member*, I want to join by scanning a QR code from my partner's phone.
- US-6. *As someone who helps my parents*, I want to belong to both families and switch between them.
- US-7. *As the admin*, I want to set a monthly budget so the household has a shared target.
- US-8. *As a member*, I want to leave a family I no longer shop for.

### Lists & items
- US-9. *As a shopper*, I want to type "2 kg basmati rice, 1 L milk" and get two items.
- US-10. *As a shopper in the store*, I want to tick an item and have my family see it within seconds.
- US-11. *As a list creator*, I want a list to stay private unless I share it (e.g. a surprise birthday list).
- US-12. *As a list creator*, I want a budget for this trip so I know if I'm overspending.

### Voice & receipts
- US-13. *As a Malayalam speaker*, I want to dictate "രണ്ട് കിലോ ഉള്ളി" (two kilos onion) and have it added correctly.
- US-14. *As a shopper unpacking groceries*, I want to photograph a long receipt in several pages and record what I bought.
- US-15. *As a shopper*, I want to re-add last week's receipt as this week's list without it counting as spending.

### Analytics & AI
- US-16. *As a budget-conscious member*, I want a monthly trend chart in my own currency.
- US-17. *As a health-conscious member*, I want AI suggestions for healthier substitutes.
- US-18. *As an admin*, I want a warning when we reach 80% of our monthly budget.

---

## 10. Acceptance Criteria (examples)

### Sign-up / password reset
- [x] A password shorter than 8 characters is rejected with a clear message.
- [x] The Google button appears only when Google sign-in is configured.
- [x] The reset email link opens `/reset-password`; entering the same new password twice saves it and shows "Password changed".
- [x] An expired or used link shows "This link doesn't work" with "Request a new link".

### Add item
- [x] Typing a name and tapping add creates the item and clears the input.
- [x] An empty name is ignored (no request sent).
- [x] Failure shows a toast with the server's message.

### Toggle purchased
- [x] Tapping the checkbox moves the item to "Purchased" and shows who bought it.
- [x] Tapping again un-ticks it and clears the attribution.
- [x] If the request fails, the change is undone.
- [x] Another family member sees the change within ~5 s.

### Receipt scan
- [x] Up to 8 photos can be added for one receipt; more are refused with a message.
- [x] Items are editable; items already on the chosen list are flagged.
- [x] "Add to list" adds them as purchased and saves the receipt to history.
- [x] Re-adding from history adds the items as not purchased and does not change spend.
- [x] A non-receipt image shows "not a receipt" with a retake option.

### Family invite
- [x] Settings shows the invite code, a copyable/shareable link and a QR code.
- [x] Opening the link while signed out leads to sign-up; after sign-up the code is pre-filled in family setup.
- [x] Opening the link while already in a family asks "Join another family?".
- [x] An invalid code shows a clear error.

### Leave family
- [x] Leave asks for confirmation.
- [x] After leaving, the user lands in another family they belong to, or in family setup.

### Budget alert
- [x] List spend ≥ 80% of its budget shows a warning; ≥ 100% shows critical.
- [x] Family month-to-date spend crossing 80% / 100% of the monthly budget shows a warning / critical toast.

---

## 11. Business Rules

| Rule | Statement |
|---|---|
| BR-1 | A user can belong to several families; exactly one is active at a time. |
| BR-2 | Roles (admin / member) are per family. |
| BR-3 | When the last admin leaves, the longest-standing remaining member becomes admin. When the last member leaves, the family is deleted. |
| BR-4 | A list creator is always a member of their own list. |
| BR-5 | A list with chosen members is visible only to them, its creator and family admins. New lists without chosen members are private to the creator. |
| BR-6 | When a member leaves or is removed, lists they created pass to an admin. |
| BR-7 | Family monthly budget and list budget values ≤ 0 mean "no budget". |
| BR-8 | Budget alerts fire at 80% (warning) and 100% (critical). |
| BR-9 | An item's price is the line total; spend = sum of prices of purchased items. |
| BR-10 | Re-added receipt items are not purchased and are not spend. |
| BR-11 | Currency is a family setting (INR, USD, EUR, AED, SGD); any member may change it. |
| BR-12 | AI: 50 calls per family per UTC day; cached answers are free; failed calls are refunded. |
| BR-13 | Receipt scans: 1–8 pages, ≤ ~4 MB per request, 10 scans per user per 10 minutes. |
| BR-14 | Password reset links expire after 1 hour and can be used once; a reset signs out other sessions. |
| BR-15 | Recurring detection: ≥ 2 purchases at a regular interval; suggested when the item is due. |
| BR-16 | Item canonical name = lower-case display name unless set; used for suggestions and analytics grouping. |

---

## 12. Constraints and Assumptions

### 12.1 Constraints
- **Voice input** depends on the browser's speech recognition (Chrome/Edge/Safari; not Firefox).
- **Receipt reading and AI** depend on OpenAI availability, cost and account credit.
- **Hosting:** one Vercel Function (Singapore region, 60 s limit) serves the whole API; rate limits are kept in memory per function instance, so they are approximate.

### 12.2 Assumptions
- The user is online for all data operations.
- Families are typically 2–6 members; no load testing beyond that.
- Receipts are printed in Latin or Indic scripts the AI model can read.

### 12.3 Known gaps (December 2026)
| Gap | Impact |
|---|---|
| OpenAI account has no credit | All AI features and receipt reading show "temporarily unavailable" until billing is added. |
| Password-reset email service (Resend) not configured | Reset links are written to the server logs instead of being emailed. |
| Nutrition badge blocked by CORS | OpenFoodFacts lookups fail in the browser; needs a server proxy. |
| No push notifications | Budget and expiry reminders are in-app only. |
| Some receipt/AI strings are English-only | Partial localisation in those areas. |
| No end-to-end browser tests or error monitoring | Regressions are found by unit tests, an API smoke test and manual checks. |

---

## 13. Success Metrics

| Metric | Target (12-month) |
|---|---|
| Active families per month | 5,000 |
| Avg list items per household per week | ≥ 20 |
| Receipt scans per active family per month | ≥ 4 |
| Voice-input adoption (% of items added via voice) | ≥ 15% |
| AI insight refresh rate per family per month | ≥ 2 |
| Invite-link joins as % of all joins | ≥ 50% |
| 7-day retention of new users | ≥ 35% |
| 30-day retention of new users | ≥ 20% |
| Budget feature adoption (families with ≥ 1 budget set) | ≥ 30% |
| Crash-free sessions | ≥ 99.5% |
| Mean receipt-scan accuracy (items detected / items present) | ≥ 90% |
