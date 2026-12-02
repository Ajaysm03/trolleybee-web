# TrolleyBee — Implementation Plan

**Document version:** 1.0
**Last updated:** May 2026
**Audience:** Engineering leads, contributors, technical product managers.

---

## 1. Current Implementation Status

Legend: ✅ Production-ready · ⚠️ Partial · 🚧 Stubbed · ❌ Not started

| Module | Backend | Web | Flutter |
|---|---|---|---|
| Auth: email/password | ✅ | ✅ | ✅ |
| Auth: Google OAuth | ✅ | ✅ | ✅ |
| Auth: password reset | ✅ | ✅ | ✅ |
| Onboarding tutorial | n/a | ✅ | ❌ |
| Family create/join (invite code) | ✅ | ✅ | ✅ |
| Family QR (generate) | n/a | ✅ | ✅ |
| Family QR (scan) | n/a | ✅ | ❌ |
| Family member list + admin badge | ✅ | ✅ | ✅ |
| Remove member | ✅ | ✅ | ✅ |
| Transfer admin | ✅ | ✅ | ✅ |
| Family monthly budget | ✅ | ✅ | ⚠️ (read-only UI; no admin form) |
| Lists CRUD | ✅ | ✅ | ✅ |
| List icon picker | n/a | ✅ | ✅ |
| List member-visibility | ✅ | ✅ | ❌ |
| List budget | ✅ | ✅ | ❌ |
| Archive / unarchive / delete | ✅ | ✅ | ✅ |
| Items CRUD (add/edit/delete/toggle) | ✅ | ✅ | ✅ |
| Smart Quick Add (NL parsing) | n/a | ✅ | ❌ |
| Smart Suggestions (autocomplete) | n/a | ✅ | ❌ |
| Recurring Suggestions | ✅ | ✅ | ❌ |
| Custom drag-to-reorder | ✅ | ✅ | ❌ |
| Voice input (Web Speech API) | n/a | ✅ | ❌ |
| Receipt scan (OpenAI vision) | ✅ | ✅ | ✅ |
| Receipt history list | ✅ | ✅ | ⚠️ (data wired, UI minimal) |
| Receipt stats / price comparison | ✅ | ✅ | ❌ |
| Analytics dashboard | ✅ | ✅ | ✅ |
| Price-trends chart | ✅ | ✅ | ❌ |
| Budget report export (PNG) | n/a | ✅ | ❌ |
| AI Budget Advisor | ✅ | ✅ | ⚠️ (call works; minimal UI) |
| AI Nutrition Insights | ✅ | ✅ | ⚠️ |
| AI Expiry Tracker | ✅ | ✅ | ⚠️ |
| AI client cache (7-day TTL) | n/a | ✅ | ❌ |
| Theme toggle (light/dark/system) | n/a | ✅ | ✅ |
| 6-language i18n | n/a | ✅ | ✅ |
| Real-time sync | n/a | ✅ | ❌ |
| Optimistic UI on item toggle | n/a | ✅ | ❌ |
| Pull-to-refresh | n/a | ✅ (mouse / event-driven) | ✅ |
| Avatar upload | ✅ | ✅ | ❌ (planned) |
| iOS build | n/a | n/a | ❌ |
| CI/CD | ❌ | ❌ | ❌ |
| Tests (unit / e2e) | ❌ | ❌ | ❌ |
| JWT verification middleware | ❌ | n/a | n/a |
| Rate limiting | ❌ | n/a | n/a |
| Error tracking (Sentry/Logflare) | ❌ | ❌ | ❌ |

---

## 2. Completed Modules (snapshot)

### 2.1 Backend (`make-server-22eacafe`)
- 1,716-line Hono app exposing 30+ endpoints across 9 domains.
- Idempotent OAuth-friendly `/user/ensure`.
- OpenAI proxy with three differentiated AI prompts (budget / nutrition / expiry).
- Receipt OCR with `not_a_receipt` graceful fallback.
- KV store helper.

### 2.2 Web client
- React 18 + Vite 6 with Tailwind v4 and shadcn/ui (44 primitives).
- 5-tab main shell + protected/auth/family-setup route guards.
- All feature flows complete: lists/items/receipts/analytics/AI/settings/voice/onboarding.
- 6-language i18n with ~270 keys.
- Realtime sync, optimistic updates, 7-day AI cache.

### 2.3 Flutter Android client
- Material 3 + Riverpod + GoRouter.
- Feature parity for the **basics**: auth (incl. Google OAuth), family, lists, items, receipt, analytics, settings.
- 6-language i18n hand-ported from web.
- App icon, splash, deep-link intent filter, release APK pipeline.
- Same backend wire contract as web (anon key bearer).

### 2.4 Recent stabilization (last sprint)
- Fixed ES256 JWT rejection: Flutter now always uses anon key.
- Fixed field-name mismatches across `lists`, `items`, `archive/unarchive`, `delete`, and `receipt/scan` payloads.
- Fixed analytics translation key typo.
- Added GoRouter `refreshListenable` + splash screen for clean session restoration.
- Replaced incorrect yellow theme with the web's sage-green palette.

---

## 3. Pending Modules

### 3.1 Flutter feature gaps (parity with web)
1. **Voice input** — integrate `speech_to_text` package; mirror the web sheet preview + parser.
2. **Smart Quick Add** — port `unitDetection.parseGroceryInput()` to Dart; reuse the same Hindi/Tamil/Malayalam/Telugu/Kannada unit aliases.
3. **Smart Suggestions** — autocomplete dropdown using item history.
4. **Recurring Suggestions** — call `/recurring/:familyId` and render a horizontal strip.
5. **List members manager** — UI for selecting which family members can see a list.
6. **List-level budget** — input + indicator on list cards.
7. **Family monthly budget edit form** — admin-only inline edit.
8. **Onboarding tutorial** — 5-step swipe carousel (motion-equivalent in Flutter).
9. **Real-time sync** — Supabase Realtime channels with debounced refetch.
10. **Optimistic updates** — at least for item toggle and delete.
11. **AI client cache** — `SharedPreferences`-backed JSON cache with 7-day TTL.
12. **Drag-to-reorder items** — `ReorderableListView`.
13. **Avatar upload** — `image_picker` → base64 → `/user/:id/avatar`.
14. **Receipt history & stats screens** — wire data already fetched.
15. **Budget alerts** — surface via toast or settings.
16. **Price comparison & price trends charts** — port from `recharts` to `fl_chart`.
17. **Budget report PNG export** — Flutter equivalent via `screenshot` package.

### 3.2 Backend hardening
1. **JWT verification middleware** (P0): verify bearer JWT, derive `userId` from claims, reject mismatch.
2. **Schema validation**: introduce Zod / Valibot per route.
3. **Authorization checks** on list budget, receipt history, AI endpoints (verify family membership).
4. **Rate limiting**: per-IP and per-user, especially on `/receipt/scan` and `/ai/*`.
5. **Structured error codes**: `{ code: "FAMILY_NOT_FOUND", message: "...", details: ... }`.
6. **Cleanup `list_order:{listId}`** on list delete.
7. **User deletion endpoint** (DPDP / GDPR readiness).
8. **Better logging**: structured JSON to a sink (Logflare/Datadog).

### 3.3 Cross-cutting
1. **iOS build** — configure `Flutter/ios/`, sign with Apple Developer account, prepare TestFlight.
2. **CI/CD** — GitHub Actions for: lint (web + Flutter), unit tests (once added), build APK + web bundle, deploy Edge Function on merge to `main`.
3. **Test scaffolding** — Vitest for web, `flutter_test` for Flutter widget tests, Deno test for backend handlers.
4. **Sentry integration** — web + Flutter for crash & error reporting.
5. **Push notifications** — for budget alerts and family activity (FCM on Android, APNs on iOS).
6. **Analytics SDK** — PostHog/Mixpanel for product analytics.

---

## 4. Suggested Development Phases

### Phase 1 — Security & stability (2 weeks)
**Goal:** make production-deployable.
- P0: JWT verification middleware + structured error codes.
- P0: Authorization checks on all mutating endpoints.
- P1: Sentry on web + Flutter; structured backend logs.
- P1: CI/CD basics (lint + build on PR).
- P1: Backups for `kv_store_22eacafe` (Supabase scheduled backup).

**Exit criteria:** A malicious client with only the anon key cannot read or modify another family's data.

### Phase 2 — Flutter parity sprint (3 weeks)
**Goal:** Flutter usable as the daily-driver app, not just a feature subset.
- Real-time sync (Supabase channels).
- Optimistic UI on item toggle & delete.
- AI client cache.
- Receipt history + stats screens.
- List member manager + list/family budget editors.
- Avatar upload.
- Onboarding tutorial.

**Exit criteria:** Daily-active user can do everything the web user can do, on Android.

### Phase 3 — Voice & smart input on Flutter (2 weeks)
**Goal:** Close the input-friction gap.
- `speech_to_text` integration in 6 locales.
- NL parser port to Dart.
- Smart Suggestions autocomplete.
- Recurring suggestions strip.

**Exit criteria:** A Malayalam-speaking user can voice-add 5 items in under 30 seconds.

### Phase 4 — iOS launch (3 weeks, can run parallel to Phase 3)
**Goal:** App Store submission.
- Configure `Flutter/ios/` (Xcode project, signing, capabilities, Info.plist deep links).
- Apple Developer account + provisioning.
- App Store assets (icons, screenshots in 6 languages, description).
- TestFlight beta with internal users.

**Exit criteria:** App approved & live on App Store.

### Phase 5 — Schema migration (4 weeks)
**Goal:** Move off the single KV table.
- Design typed Postgres schema (users, families, lists, items, receipts, ...).
- Add RLS (Row Level Security) policies — replaces our app-layer authz.
- Migration script: read existing KV rows, write to new tables.
- Update Edge Function (or replace with PostgREST + a thin auth layer).

**Exit criteria:** All reads/writes go through typed tables with RLS; KV table retained only for ephemeral data.

### Phase 6 — Growth features (ongoing)
- Push notifications.
- Product analytics (event tracking).
- A/B framework.
- Multi-currency (₹/$/€/...).
- Tablet & web-large layouts.
- Subscription tier (e.g. unlimited AI insights).

---

## 5. Priority Matrix

```
                      Impact
              Low     Medium    High
   ┌──────────┬──────────┬──────────┐
H  │          │   iOS    │  JWT     │
i  │          │  build   │  verify  │  ← do these first
g  │          │          │  Optim.  │
h  ├──────────┼──────────┼──────────┤
E  │  Tests   │ Voice on │  Real-   │
f  │          │  Flutter │  time on │
f  │          │          │  Flutter │
o  ├──────────┼──────────┼──────────┤
r  │ Cleanup  │   PNG    │ Sentry / │
t  │ list_order│ export  │ logging  │
   └──────────┴──────────┴──────────┘
                      ↑
                  Low Effort wins
```

| Rank | Item | Impact | Effort |
|---|---|---|---|
| 1 | JWT verification middleware | Critical | Low |
| 2 | Sentry integration (web + Flutter) | High | Low |
| 3 | CI/CD (lint + build) | High | Low |
| 4 | Authorization checks on remaining endpoints | Critical | Low |
| 5 | Flutter real-time sync | High | Medium |
| 6 | Flutter optimistic updates | High | Low |
| 7 | Flutter voice input | High | Medium |
| 8 | iOS build | High | Medium |
| 9 | AI cache on Flutter | Medium | Low |
| 10 | Schema migration to typed Postgres | High | High |

---

## 6. Technical Dependencies

```mermaid
graph TD
    A[JWT verification] --> B[Authorization checks]
    B --> C[Tighten CORS to known origins]
    D[CI/CD] --> E[Auto-deploy Edge Function]
    F[Real-time sync Flutter] --> G[Optimistic updates Flutter]
    H[iOS build] --> I[App Store launch]
    J[Schema migration] --> K[Drop KV scans]
    K --> L[Performance at scale]
    M[Sentry] --> N[Better incident response]
```

External dependencies:
- **Supabase** project + service-role key.
- **OpenAI** API quota (per-environment keys for prod vs dev recommended).
- **Apple Developer** account ($99/yr) for iOS.
- **Google Play Console** ($25 one-time) for Android.
- **Sentry** account.

---

## 7. Risks and Blockers

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Anon-key data exfiltration before JWT fix ships | Medium | Critical | Prioritize Phase 1 immediately; consider rotating the anon key and short-lived deploys |
| OpenAI cost runaway (no rate limiting) | Medium | High | Add per-user quotas; cache aggressively; consider cheaper local OCR for receipts |
| Single KV table scan latency | Low (today) → High (at scale) | Medium | Phase 5 migration; in the meantime add `text_pattern_ops` indexes |
| Supabase Realtime sockets dropping silently | Medium | Medium | Keep 120 s fallback poll; instrument socket lifecycle events |
| Apple App Store rejection (privacy strings, deep links) | Medium | Medium | Pre-flight checks in Phase 4; thorough Info.plist + privacy manifest |
| Voice recognition accuracy in Indic languages | Medium | Medium | Test with native speakers; allow inline edit before save |
| Receipt OCR errors lead to wrong prices/items | Medium | Medium | Always show editable preview before save (already the case) |
| Schema migration data loss | Low | Critical | Dual-write window + backups + rehearsed rollback |
| Maintainer key person risk | Medium | Medium | Document everything in this `docs/` folder; add a `CONTRIBUTING.md` |

---

## 8. Estimated Implementation Sequence

```
Week 1–2   Phase 1 (Security & stability)
Week 3–5   Phase 2 (Flutter parity) — in parallel: Phase 4 iOS setup
Week 6–7   Phase 3 (Voice & smart input)
Week 8–10  Phase 4 (iOS launch)
Week 11–14 Phase 5 (Schema migration)
Week 15+   Phase 6 (Growth) — ongoing
```

Cumulative team-weeks (1 backend, 1 web/Flutter shared, 1 designer/QA part-time):
- Phase 1: 4
- Phase 2: 6
- Phase 3: 4
- Phase 4: 6
- Phase 5: 8
- **Total to Phase 5 complete: ~28 team-weeks** ≈ 7 calendar weeks with a team of 4.

---

## 9. Suggested Team Responsibilities

### Backend engineer
- Edge Function: auth middleware, authorization, validation, structured errors.
- Schema migration to typed tables with RLS.
- Logging + observability pipeline.
- OpenAI cost / rate-limit guardrails.

### Mobile/Flutter engineer
- Flutter feature parity (voice, NL parse, smart suggestions, recurring, real-time, optimistic updates, list/family budget editors, onboarding).
- iOS build & App Store submission.
- Push notifications (FCM + APNs).
- Avatar upload + image cache.

### Web engineer
- Component-library consolidation (drop MUI in favor of shadcn).
- Icon-library consolidation (drop MUI icons in favor of lucide).
- Bundle splitting (code-split per route).
- Sentry + product analytics integration.

### Designer / QA
- 6-language string review (especially AI prompt outputs).
- Accessibility audit (contrast, screen reader, keyboard).
- App Store / Play Store assets.
- Manual regression test plan; help bootstrap automated tests.

### DevOps / Platform (can be the backend engineer)
- GitHub Actions CI for web + Flutter + Edge Function.
- Supabase project hardening (RLS, backups, alerts).
- Cost monitoring dashboards.

---

## 10. Reusable Systems Worth Highlighting

These are well-isolated and should be the foundation for future features:

| System | Files | Why it's reusable |
|---|---|---|
| `apiFetch` (web) / `ApiService` (Flutter) | `src/app/lib/supabase.ts`, `Flutter/lib/services/api_service.dart` | Single chokepoint for backend calls; any auth/logging cross-cutting concerns plug in once. |
| AppLocalizations (Flutter) + i18n.ts (web) | `Flutter/lib/core/l10n/app_localizations.dart`, `src/app/lib/i18n.ts` | Single source of truth for translations; key-based lookup with fallback to English. |
| AppTheme (Flutter) + theme.css (web) | `Flutter/lib/core/theme/app_theme.dart`, `src/styles/theme.css` | Token-based colors; light/dark switch is a single class flip / `ThemeMode` setting. |
| KV helper (`kv_store.tsx`) | `supabase/functions/server/kv_store.tsx` | Clean abstraction; ready to be swapped for typed Postgres calls in Phase 5. |
| Riverpod auth state | `Flutter/lib/providers/auth_provider.dart` | Properly handles `INITIAL_SESSION` + `signedIn` + `signedOut` + `tokenRefreshed`. |
| Web `useRealtimeKvSync` hook | `src/app/lib/useRealtimeSync.ts` | Generic family-channel sync with debounce + fallback poll. Port pattern to Flutter. |
| Web `AiCacheContext` | `src/app/components/ai/AiCacheContext.tsx` | 7-day localStorage cache pattern; reuse for any other expensive-to-fetch resource. |
| `_RouterRefreshNotifier` (Flutter) | `Flutter/lib/app.dart` | Bridges Riverpod state changes into GoRouter `refreshListenable`. |

---

## 11. Definition of Done (per feature)

A feature is "done" when:
1. Backend endpoints have request validation + auth checks + structured error responses.
2. Web implementation is shipped behind the right route, follows the design system, and uses theme tokens.
3. Flutter implementation matches web behavior on Android.
4. Strings are localized in all 6 languages.
5. The feature has a manual test plan (and at least one widget/component test if practical).
6. The feature shows up in this `docs/` folder (PRD updated; flow doc updated; design doc updated if new pattern; backend doc updated if new endpoint).
