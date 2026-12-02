# TrolleyBee — Implementation Plan

**Document version:** 2.1
**Last updated:** December 2026
**Audience:** Engineering leads, contributors, technical product managers.

---

## What changed in v2.0

The v1.0 plan (May 2026) put **security hardening** first and a **move off the single key/value
table** fifth. Both are now done, in a different way than v1.0 proposed:

- **v2.0 moved the app from Supabase to Vercel + Neon (2 Dec 2026).** It now runs on **Vercel** (static site +
  one Hono API function at `/api`, Singapore region `sin1`), **Neon Postgres** (typed relational
  schema, Singapore) and **Better Auth** (email/password, Google, password reset). Production:
  <https://trolleybee-web.vercel.app>. Code: private GitHub repo `Ajaysm03/trolleybee-web`.
- **Security model replaced.** The server takes the user from the session cookie and checks
  family/list membership on every route. Roles are stored per family. This closes the v1.0 P0
  risks (anon-key access, client-supplied user ids, missing membership checks).
- **Full web audit (~60 issues) fixed**, including crashes, wrong totals, broken Leave family /
  password reset / Shopping Coach, and a mobile-first responsive pass (320–1280 px).
- **Realtime replaced by smart polling** (5 s open list, 15 s lists, 60 s family; only while the tab
  is visible).
- **CI added** (type-check, unit tests, build) and **push-to-deploy** via Vercel.
- **v2.1 (2 Dec 2026): web/PWA only.** The separate Flutter app was dropped. Phones and tablets use
  the installable web app ("Add to Home Screen"). Page zoom is now locked on phones and tablets, with a
  zoomable full-screen receipt photo viewer (§2.2).

---

## 1. Current Implementation Status

Legend: ✅ Done · ⚠️ Partial / caveat · 🚧 Stubbed · ❌ Not started

**Backend** = the Vercel API (`server/`). **Web** = the React app, which is also the mobile app on
phones and tablets (installed as a PWA).

| Module | Backend (Vercel API) | Web / PWA |
|---|---|---|
| Auth: email/password (min 8 chars) | ✅ | ✅ |
| Auth: Google OAuth | ✅ (configured Dec 2026) | ✅ |
| Auth: password reset (email → new password page) | ✅ | ✅ |
| Password-reset emails delivered | ⚠️ needs Resend key (link logged until then) | ✅ |
| Session expiry → back to login | ✅ | ✅ |
| Onboarding tutorial | n/a | ✅ |
| Family create / join by code | ✅ | ✅ |
| Invite links & QR (`/join?code=`) | ✅ | ✅ |
| Multi-family + switch active family | ✅ | ✅ |
| Per-family roles (admin/member) | ✅ | ✅ |
| Remove member / transfer admin | ✅ (admin-only, server-enforced) | ✅ |
| Leave family (+ admin succession) | ✅ | ✅ |
| Family monthly budget | ✅ | ✅ |
| Currency setting (applied app-wide) | ✅ | ✅ |
| Lists CRUD, icons, archive | ✅ | ✅ |
| List privacy (members) | ✅ | ✅ |
| List budget | ✅ | ✅ |
| Items CRUD + toggle (idempotent) | ✅ | ✅ |
| Clear fields (null) on edit | ✅ | ✅ |
| Smart Quick Add (NL parsing, unit conversion) | n/a | ✅ |
| Smart / recurring suggestions | ✅ | ✅ |
| Custom drag-to-reorder | ✅ (merged order) | ✅ |
| Voice input (6 languages) | n/a | ✅ |
| Live updates | ✅ polling | ✅ |
| Optimistic UI (item toggle) | n/a | ✅ (edits/deletes wait for the server) |
| Receipt scan (≤8 pages, ≤4 MB) | ✅ | ✅ |
| Receipt history, stats, CSV export | ✅ | ✅ |
| Price comparison (unit-aware) | n/a | ✅ |
| Analytics dashboard | ✅ (SQL, all lists incl. archived) | ✅ |
| Budget report export (PNG / share) | n/a | ✅ |
| Budget alerts | ✅ | ✅ (in-app) |
| Activity feed | ✅ | ✅ |
| AI: budget advisor / nutrition / expiry / coach / predicted list | ✅ (quota 50/family/day, cached, validated) | ✅ |
| AI available in production | ⚠️ OpenAI account needs credit | — |
| Nutrition badge (OpenFoodFacts) | ❌ needs server proxy | ⚠️ blocked by CORS |
| Avatar upload | ✅ (stored in DB) | ✅ |
| Theme (light/dark/system) & 6-language i18n | n/a | ✅ (some receipt/AI strings English-only) |
| Responsive / mobile-first layout (320–1280 px) | n/a | ✅ |
| Page zoom locked on phones/tablets; zoomable receipt photo viewer | n/a | ✅ |
| Accessibility basics (labels, 44 px targets) | n/a | ✅ |
| PWA install + auto-update | n/a | ✅ |
| Push notifications | ❌ (FCM removed in migration) | ❌ |
| Rate limiting | ⚠️ in-memory, per instance | n/a |
| Daily maintenance job (admin succession after 240 days inactive, former-member anonymisation) | ✅ Vercel Cron `/api/cron/daily` | n/a |
| CI (type-check, tests, build) | ✅ | ✅ |
| Automated tests | ⚠️ API smoke script (manual run) | ⚠️ 38 unit tests |
| E2E browser tests | ❌ | ❌ |
| Error monitoring (Sentry etc.) | ❌ | ❌ |

---

## 2. Completed Work

### 2.1 Backend — Vercel API (`server/`, December 2026)
- Hono app served by one Vercel Function (`api/index.ts`, Node 22, region `sin1`, 60 s max).
- ~45 routes across me, family, lists, items, insights, receipts and AI (see
  [05-Backend-Schema.md](05-Backend-Schema.md)).
- Neon Postgres with a typed schema (`server/schema.sql`) and an idempotent migration command
  (`npm run db:migrate`).
- Better Auth: cookie sessions, Google OAuth, password reset with session revocation.
- Authorization helpers (`server/lib/access.ts`) used by every family/list/item route.
- OpenAI helper with timeouts and friendly errors; per-family daily quota; cache checked before quota.
- Receipt scanning with size/page limits, rate limiting and list matching.

### 2.2 Web client
- React 18 + Vite 6 + Tailwind v4; cookie-based `apiFetch` + `authClient` (`src/app/lib/api.ts`).
- New flows: reset password, invite links (`/join`), leave family, family switching.
- `DataContext` rewritten: family-switch race protection, idempotent toggles, failed saves never
  report success, polling sync.
- Audit fixes across lists, voice, receipts, AI, analytics and settings.
- Mobile-first responsive pass: no overflow at 320 px, 44 px tap targets, safe areas, `dvh`, layered
  dialogs, centred list view on large screens; 5-tab bottom bar with Settings behind the header
  avatar (gear badge); brand header inside the login card.
- PWA: single manifest, real icons, service worker that activates new versions immediately.
- ✅ **Zoom lock on phones and tablets (2 Dec 2026):** pinch-zoom and double-tap zoom of the page are
  disabled (viewport `maximum-scale=1, user-scalable=no`, iOS gesture blocking in
  `src/app/lib/preventPageZoom.ts`, CSS `touch-action: pan-x pan-y`), and focusing a text field no
  longer zooms the page. The layout still follows the device width. Exception: receipt photos in the
  Receipt Scanner open in a full-screen viewer with pinch-to-zoom, double-tap zoom and drag-to-pan
  (marked `data-allow-zoom`). Users can still enlarge text via the phone's system font size.

### 2.3 Platform
- GitHub repo `trolleybee-web`; GitHub Actions CI; Vercel Git integration
  (push to `main` → production, other branches → preview).
- Deployment guide: [`DEPLOYMENT.md`](../DEPLOYMENT.md).

---

## 3. Pending Work

### 3.1 Launch readiness (owner actions, no code)
1. **Add OpenAI billing credit** — every AI feature is unavailable until then.
2. **Configure Resend** (`RESEND_API_KEY`, verified sending domain, `EMAIL_FROM`) so reset emails are delivered.
3. **Publish the Google OAuth consent screen** (or add testers) so all users can use Google sign-in.
4. **Create a Neon development branch** and point local `.env.local` at it (today local dev uses the production DB).
5. **Add `OPENAI_API_KEY` (and Google keys if wanted) to the Preview environment** for preview deploys.
6. **Custom domain** (optional): add in Vercel, set `APP_DOMAIN` and `BETTER_AUTH_URL`, update Google redirect URIs.

### 3.2 Web & backend quality
1. **Nutrition lookup proxy** — `GET /api/nutrition?q=` that calls OpenFoodFacts server-side with caching (fixes the CORS block).
2. **Error monitoring** — Sentry (web + API) with release tags from Vercel.
3. **E2E tests** — Playwright smoke suite (sign-up, family, list, item toggle, receipt history) in CI against a Neon branch; turn the API smoke script into a CI job.
4. **Durable rate limiting** — move from in-memory to Postgres or Upstash Redis.
5. **Notifications** — web push and/or email digests for budget alerts and expiry (replaces removed FCM), delivered to the installed PWA.
6. **i18n gaps** — add the English-only receipt/AI strings to all six languages; locale-aware number formatting per currency.
7. **Cleanup** — remove unused components (`PriceTrendSection`, `PriceComparisonCard`, `ImageWithFallback`, `ItemEditDialog`) and the unused `@mui/*` dependencies, remove the unused centre-button code in `TabLayout`, review bundle size.
8. **Account deletion & data export** (DPDP/GDPR readiness). ~~Budget Advisor private lists~~ — ✅ done (Dec 2026).
9. **Structured logging** and a simple status/uptime check on `/api/health`.
10. ✅ **Hide actions people can't use** — done (Dec 2026): Archive/Delete/Manage members and budget editing only for the list creator or a family admin; other members get a read-only "View Members" entry.
11. ✅ **Remaining accessibility gaps** — done (Dec 2026): no text below 10 px, `<html lang>` follows the app language, list-loading status announced, `dvh` on auth pages. Still open: translating the few English-only aria-labels and the 15 category names.

---

## 4. Suggested Development Phases

### Phase 0 — Launch readiness (this week)
- Owner actions in §3.1 (OpenAI credit, Resend, Google consent screen, Neon dev branch).
- Sentry on web + API.

**Exit criteria:** every web feature works in production for any user; errors are reported.

### Phase 1 — Quality & safety net (2 weeks)
- E2E tests in CI, API smoke tests in CI, Neon branch per preview deploy.
- Nutrition proxy, durable rate limiting, i18n gaps, unused-code cleanup.

**Exit criteria:** every pull request runs unit + API + E2E checks; no known broken features.

### Phase 2 — Mobile PWA polish (2 weeks)
- Real-device QA on iPhone Safari, iPad and Android Chrome, installed via "Add to Home Screen".
- Web push for budget alerts and expiry reminders to the installed PWA.
- Voice input checks in all 6 locales on phones.

**Exit criteria:** a Malayalam-speaking user can voice-add 5 items in under 30 seconds on a phone,
and installed-PWA users receive budget alerts.

### Phase 3 — Growth (ongoing)
- Notifications (email digests), product analytics events, subscription tier for AI,
  household sharing improvements, custom domain and SEO for the landing page.

---

## 5. Priority Matrix

```
                      Impact
              Low       Medium      High
   ┌──────────┬───────────┬───────────┐
L  │ Unused   │ i18n gaps │ OpenAI    │
o  │ code     │ Nutrition │ credit,   │  ← do these first
w  │ cleanup  │ proxy     │ Resend,   │
   │          │           │ Sentry    │
E  ├──────────┼───────────┼───────────┤
f  │          │ Durable   │ E2E tests │
f  │          │ rate limit│ in CI     │
o  ├──────────┼───────────┼───────────┤
r  │          │ Web push  │           │
t  │          │           │           │
   └──────────┴───────────┴───────────┘
High effort ↓
```

| Rank | Item | Impact | Effort |
|---|---|---|---|
| 1 | OpenAI credit, Resend, Google consent screen (owner actions) | Critical | Very low |
| 2 | Sentry (web + API) | High | Low |
| 3 | E2E + API smoke tests in CI | High | Medium |
| 4 | Neon dev/preview branches | High | Low |
| 5 | Nutrition lookup proxy | Medium | Low |
| 6 | Durable rate limiting | Medium | Low–Medium |
| 7 | Real-device PWA QA (iPhone, iPad, Android) | High | Low |
| 8 | Notifications (web push to the installed PWA / email) | Medium | Medium |

---

## 6. Technical Dependencies

```mermaid
graph TD
    A[OpenAI credit] --> B[AI features live]
    C[Resend + domain] --> D[Password reset emails]
    E[Google consent published] --> F[Google sign-in for all users]
    G[Web push setup] --> H[Budget & expiry alerts on installed PWA]
    L[Neon branches] --> M[E2E tests in CI]
    M --> N[Safe refactors & cleanup]
    O[Nutrition proxy] --> P[Nutrition badge works]
    Q[Sentry] --> R[Faster incident response]
```

External dependencies:
- **Vercel** (Hobby to start; Pro when traffic/limits require) — hosting, functions, env vars.
- **Neon** via Vercel Marketplace — Postgres, branches, point-in-time restore.
- **OpenAI** API key **with billing credit**.
- **Google Cloud** OAuth client (consent screen published).
- **Resend** account + verified domain for emails.
- **Sentry** (or similar) account.

---

## 7. Risks and Blockers

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| OpenAI credit runs out again | Medium | High | Billing alerts on OpenAI; per-family quota already in place; friendly "unavailable" message |
| Reset emails not delivered | High until Resend set up | Medium | Configure Resend in Phase 0; monitor bounces |
| Local development writes to production data | Medium | High | Neon dev branch in Phase 0 |
| Function region drifts from database region | Low | High (3 s requests) | `regions: ["sin1"]` in `vercel.json`; documented in DEPLOYMENT.md |
| Stale app versions after deploys | Low (fixed) | Medium | Service worker activates new versions immediately |
| In-memory rate limits bypassed across instances | Medium | Medium | Durable rate limiting in Phase 1 |
| No error monitoring → silent failures | Medium | Medium | Sentry in Phase 0 |
| Vendor limits (Vercel Hobby, Neon free tier) | Low → Medium | Medium | Watch usage dashboards; upgrade plans as usage grows |
| Voice recognition accuracy in Indic languages | Medium | Medium | Native-speaker testing; editable preview before saving |
| Receipt OCR errors | Medium | Medium | Editable preview before saving (already in place) |
| Key-person risk | Medium | Medium | Keep `docs/` and `DEPLOYMENT.md` current; add CONTRIBUTING.md |

---

## 8. Estimated Implementation Sequence

```
Week 1        Phase 0 (launch readiness, Sentry)
Week 2–3      Phase 1 (quality & safety net)
Week 4–5      Phase 2 (mobile PWA polish)
Week 6+       Phase 3 (growth) — ongoing
```

Rough effort (1 full-stack/web engineer, part-time design/QA):
- Phase 0: 0.5 team-weeks (+ owner actions)
- Phase 1: 3
- Phase 2: 2.5
- **Total to a polished launch: ~6 team-weeks** ≈ 5 calendar weeks with this team.

---

## 9. Suggested Team Responsibilities

### Full-stack / web engineer
- Vercel API: new routes, validation, authorization, rate limiting, nutrition proxy.
- Neon schema changes (`server/schema.sql` + `npm run db:migrate`), branches for dev/preview.
- Web features (including the mobile PWA experience), i18n gaps, cleanup; Sentry and logging.
- Web push notifications for the installed PWA.

### Designer / QA
- 6-language string review (including AI outputs).
- Accessibility checks (contrast, screen reader, keyboard, large system font size).
- Real-device checks (iPhone, iPad, Android phone; installed PWA) for every release.
- Maintain the manual regression checklist until E2E coverage exists.

### Owner / Platform
- Vercel, Neon, OpenAI, Google Cloud, Resend accounts and billing.
- Environment variables (Production + Preview) and custom domain.
- Usage and cost dashboards.

---

## 10. Reusable Systems Worth Highlighting

| System | Files | Why it's reusable |
|---|---|---|
| Authorization helpers | `server/lib/access.ts` | One place for "is this user allowed?" — every new route should call these. |
| API conventions | `server/lib/http.ts`, `server/app.ts` | `HttpError` → `{error}` JSON, `readJson`, `rateLimit`, session middleware. |
| User payload builder | `server/lib/users.ts` | Single definition of the `User` object the client consumes. |
| OpenAI helper | `server/lib/openai.ts` | Timeouts, JSON mode, friendly errors, configurable model. |
| `apiFetch` + `authClient` (web) | `src/app/lib/api.ts` | Cookie sessions, readable errors, global 401 handling. |
| `usePolling` | `src/app/lib/useRealtimeSync.ts` | Visibility-aware sync (5 s / 15 s / 60 s). |
| `DataContext` patterns | `src/app/lib/DataContext.tsx` | Family-scoped state, stale-response guards, optimistic updates with precise rollback. |
| i18n | `src/app/lib/i18n.ts` | Key-based translations in 6 languages. |
| Theme tokens | `src/styles/theme.css` | Sage-green palette; light/dark from tokens. |
| Unit parser | `src/app/lib/unitDetection.ts` (+ tests) | Natural-language item parsing with unit conversion. |
| Zoom blocker | `src/app/lib/preventPageZoom.ts` | Locks page zoom on phones/tablets; any element marked `data-allow-zoom` can still zoom. |

---

## 11. Definition of Done (per feature)

A feature is "done" when:
1. API routes validate input, use the session user, call the `access.ts` checks, and return `{error}` messages on failure.
2. Schema changes are in `server/schema.sql` and applied with `npm run db:migrate` (safe to re-run).
3. Web UI follows the design system: works from 320 px up, 44 px tap targets, labels for controls, light/dark tokens.
4. Strings exist in all 6 languages.
5. `npm run typecheck`, `npm test` and `npm run build` pass in CI; new logic has unit tests where practical.
6. Checked on a real phone after the Vercel deploy (ideally as an installed PWA).
7. Docs updated: PRD, flow, design system, backend reference and this plan as relevant.
