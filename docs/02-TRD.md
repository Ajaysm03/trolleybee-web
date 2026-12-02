# TrolleyBee — Technical Requirements Document (TRD)

**Document version:** 1.0
**Last updated:** May 2026
**Companion to:** `01-PRD.md`

---

## 1. System Architecture

TrolleyBee follows a thin-client / fat-edge-function pattern. Two independent client codebases (web and Android) talk to a single Supabase project that hosts both Postgres-backed key-value storage and a Deno Edge Function exposing the application API.

```
┌──────────────────────┐        ┌──────────────────────┐
│  React/Vite Web App  │        │   Flutter Android    │
│   (Chrome/Safari)    │        │       App (APK)      │
└──────────┬───────────┘        └──────────┬───────────┘
           │  HTTPS (anon-key bearer)      │
           ▼                               ▼
┌────────────────────────────────────────────────────┐
│  Supabase Edge Function (Deno + Hono)              │
│  Path: /functions/v1/make-server-22eacafe          │
│  - Auth helpers (signup, /user/ensure)             │
│  - CRUD for families, lists, items, receipts       │
│  - AI proxy (OpenAI GPT-4o-mini)                   │
│  - Analytics aggregator                            │
└──────┬───────────────────────┬────────────────────┘
       │ service-role key      │
       ▼                       ▼
┌─────────────────┐    ┌─────────────────────────┐
│ Supabase Auth   │    │ Postgres KV table        │
│ (PKCE, OAuth,   │    │ kv_store_22eacafe        │
│  email/pw)      │    │ (single key/value table) │
└─────────────────┘    └─────────────────────────┘
                       ┌─────────────────────────┐
                       │ Supabase Storage         │
                       │ bucket: avatars (private)│
                       └─────────────────────────┘
                       ┌─────────────────────────┐
                       │ OpenAI API               │
                       │ (gpt-4o-mini, vision)    │
                       └─────────────────────────┘
```

### Architectural patterns
- **Edge-function-as-monolith:** all business logic lives in one Hono app (`supabase/functions/server/index.tsx`). The clients are intentionally dumb.
- **Single Postgres KV table:** no relational schema; logical "tables" are prefixed key namespaces.
- **Shared backend across clients:** identical wire contracts for web and Android. There is *no* mobile-specific endpoint.
- **PKCE for OAuth:** required because mobile and web both use a redirect-based flow.

---

## 2. Frontend Stack

### 2.1 Web app (`src/`)

| Layer | Choice | Version |
|---|---|---|
| Language | TypeScript (TSX) | implicit via Vite |
| Framework | React | 18.3.1 |
| Build / dev | Vite | 6.3.5 |
| Routing | React Router (data router) | 7.13.0 |
| Styling | Tailwind CSS v4 + custom CSS variables | 4.1.12 |
| Component library | shadcn/ui (44 Radix-based primitives in `components/ui/`) | various 1.x/2.x |
| Some screens | Material UI | 7.3.5 |
| Icons | lucide-react + a handful of MUI icons | 0.487.0 |
| Charts | Recharts | 2.15.2 |
| Animation | `motion` (framer-motion successor) | 12.23.24 |
| Forms | react-hook-form | 7.55.0 |
| Drag-and-drop | react-dnd (html5 + touch backends) | 16.0.1 |
| Toasts | sonner | 2.0.3 |
| Drawers / sheets | vaul | 1.1.2 |
| Auth client | @supabase/supabase-js | ^2.96.0 |
| Image export | html2canvas-pro | ^2.0.2 |
| QR | qrcode.react | ^4.2.0 |
| Carousel | embla-carousel-react, react-slick | 8.6.0 / 0.31.0 |

### 2.2 Flutter app (`Flutter/`)

| Layer | Choice | Version |
|---|---|---|
| Language | Dart | ≥3.0.0 < 4.0.0 |
| Framework | Flutter | 3.29.3 (verified working) |
| State management | Riverpod (`flutter_riverpod`, `riverpod_annotation`) | 2.6.1 / 2.6.1 |
| Routing | go_router | 14.8.1 |
| Auth client | supabase_flutter | 2.8.4 |
| Charts | fl_chart | 0.70.2 |
| Image picking | image_picker | 1.1.2 |
| QR | qr_flutter | 4.1.0 |
| Cached images | cached_network_image | 3.4.1 |
| HTTP | http | 1.2.2 |
| Local prefs | shared_preferences | 2.3.3 |
| Skeleton loaders | shimmer | 3.0.0 |
| URL launcher | url_launcher | 6.3.1 |
| Icons | flutter_launcher_icons (dev) | 0.14.3 |
| Codegen | build_runner + riverpod_generator | 2.4.15 / 2.6.5 |

### Folder layout — Flutter (relevant)

```
Flutter/lib/
├── app.dart                 # MaterialApp.router + GoRouter config
├── main.dart                # Supabase init + ProviderScope
├── core/
│   ├── constants/api_constants.dart
│   ├── l10n/app_localizations.dart      # 6-language i18n
│   └── theme/app_theme.dart
├── features/
│   ├── auth/                # login, signup, forgot-pw, splash
│   ├── family/              # family-setup wizard
│   ├── lists/               # list home + list detail
│   ├── receipt/             # receipt scanner
│   ├── analytics/
│   ├── ai/
│   ├── settings/
│   └── shell/main_shell.dart  # bottom-tab shell
├── models/                  # AppUser, FamilyGroup, GroceryList, GroceryItem, ReceiptHistory
├── providers/
│   ├── auth_provider.dart   # StateNotifier<AuthState>
│   ├── data_provider.dart   # FutureProvider.autoDispose family of queries
│   ├── theme_provider.dart
│   └── language_provider.dart
└── services/
    └── api_service.dart     # Centralized HTTP client (mirrors web apiFetch)
```

### Folder layout — Web (relevant)

```
src/
├── main.tsx
├── app/
│   ├── routes.tsx           # createBrowserRouter w/ guards
│   ├── lib/                 # contexts + helpers (Auth, Data, Theme, Language, AiCache, supabase, i18n, types)
│   ├── pages/               # ListDetailPage (only file here)
│   └── components/
│       ├── ai/              # AiHubPage + 3 cards + AiCacheContext
│       ├── analytics/       # AnalyticsPage + BudgetAlertProvider + price/budget exports
│       ├── auth/            # Login/Signup/ForgotPw + RouteGuards
│       ├── family/          # FamilySetup wizard
│       ├── layout/          # AppLayout + TabLayout
│       ├── lists/           # ListsHome, ListDetail, item rows, sheets, suggestions
│       ├── onboarding/      # OnboardingTutorial + useOnboarding hook
│       ├── receipt/         # ReceiptScanner + history + stats + comparison
│       ├── settings/        # SettingsPage + ProfileEditSheet + FamilyBudgetGoal + InviteQRCode
│       ├── ui/              # 44 shadcn primitives
│       └── voice/           # VoiceButton (Web Speech API)
├── assets/                  # TrolleyBee logo PNG
└── styles/
    ├── theme.css            # CSS variables (light + dark) + Tailwind @theme
    └── fonts.css            # Inter + Noto Sans (Latin + 4 Indic scripts)
```

---

## 3. Backend Stack

| Layer | Choice | Notes |
|---|---|---|
| Runtime | Deno (Supabase Edge Functions) | `Deno.serve(app.fetch)` |
| HTTP framework | Hono | with `logger`, `cors` middleware |
| Auth | Supabase Auth (email/pw + Google OAuth + PKCE) | service-role key used inside the function for `auth.admin.createUser` and avatar storage |
| Storage | Supabase Storage | private bucket `make-22eacafe-avatars` |
| Database | Postgres (single KV table) | `kv_store_22eacafe (key TEXT PK, value JSONB)` |
| AI proxy | OpenAI Chat Completions API | model `gpt-4o-mini` |
| Deployment | Supabase Edge Functions (manual deploy via `supabase functions deploy`) | function name: `make-server-22eacafe` |

### Source files
- `supabase/functions/server/index.tsx` — 1,716-line Hono app implementing every route.
- `supabase/functions/server/kv_store.tsx` — 86-line wrapper exposing `get / set / del / getByPrefix` against the Postgres table.

---

## 4. Database Technologies

- **Primary store:** Postgres (managed by Supabase), single key/value table `kv_store_22eacafe`.
- **Auxiliary:** Supabase Auth's built-in `auth.users` table for credentials.
- **Object storage:** Supabase Storage (S3-compatible) for avatars only.

The full namespace map is documented in `05-Backend-Schema.md`.

> **Technical debt:** A single JSONB KV table means there are no foreign keys, no relational queries, no automatic referential integrity, and most reads are `WHERE key LIKE 'prefix:%'` scans. Acceptable today at small scale; will need migration to typed tables as data grows (see `07-Future-Roadmap.md`).

---

## 5. Third-Party Integrations

| Service | Purpose | Where |
|---|---|---|
| **Supabase** | Auth + DB + Storage + Realtime + Edge Functions | both clients + backend |
| **OpenAI** | Receipt OCR (vision) + AI insights (text) | backend only |
| **Google OAuth** | Sign-in | configured in Supabase Auth, surfaces in both clients |
| **Web Speech API** | Voice input (browser-native, not a vendor) | web only |

No analytics SDK, no crash reporter, no push provider integrated as of this writing.

---

## 6. APIs / Services Used

All endpoints are documented in detail in `05-Backend-Schema.md`. High-level grouping:

| Domain | Endpoints |
|---|---|
| Auth | `POST /auth/signup`, `POST /user/ensure` |
| User | `GET/PUT /user/:userId`, `POST /user/:userId/avatar` |
| Family | `POST /family`, `POST /family/join`, `GET /family/:id`, `DELETE /family/:id/members/:memberId`, `PUT /family/:id/transfer-admin`, `GET/PUT /family/:id/monthly-budget` |
| Lists | `GET /lists/:familyId`, `POST /lists`, `PUT /lists/:id/members`, `PUT /lists/:id/archive`, `PUT /lists/:id/unarchive`, `DELETE /lists/:id`, `PUT /lists/:id/budget` |
| Items | `GET /items/:listId`, `POST /items`, `POST /items/bulk`, `PUT /items/:id/toggle`, `PUT /items/:id`, `DELETE /items/:id`, `PUT /items/reorder` |
| Receipts | `POST /receipt/scan`, `POST /receipt/history`, `GET /receipt/history/:familyId`, `DELETE /receipt/history/:familyId/:receiptId` |
| AI | `POST /ai/budget-advisor`, `POST /ai/nutrition-insights`, `POST /ai/expiry-tracker` |
| Analytics | `GET /analytics/:familyId`, `GET /budget-alerts/:familyId`, `GET /recurring/:familyId` |
| Health | `GET /health` |

All endpoints share base URL `https://vficvkicmazigttbwjir.supabase.co/functions/v1/make-server-22eacafe`.

---

## 7. Authentication Flow

### 7.1 Email / password
1. Client → `POST /auth/signup { email, password, name }`.
2. Server `supabase.auth.admin.createUser` with `email_confirm: true` (auto-confirmed).
3. Server writes initial profile under `user:{id}` (role=admin, no family).
4. Client immediately calls `supabase.auth.signInWithPassword` to get a session.
5. `onAuthStateChange` fires `SIGNED_IN` → client calls `POST /user/ensure` to fetch profile.

### 7.2 Google OAuth (PKCE)
1. Client → `supabase.auth.signInWithOAuth({ provider: 'google', redirectTo, flowType: 'pkce' })`.
2. Browser/Custom-Tab opens Google OAuth → user authenticates.
3. Google redirects to `redirectTo`:
   - Web: site origin with `?code=…`.
   - Flutter (Android): `com.trolleybee.trolleybee://login-callback/` — handled by intent filter; Supabase SDK exchanges the code internally.
4. `supabase.auth.exchangeCodeForSession` runs.
5. `onAuthStateChange` fires `SIGNED_IN` → client calls `POST /user/ensure` which idempotently creates or syncs the profile.

### 7.3 Session restoration on startup
- Web: `supabase.auth.getSession()` at boot returns the persisted session (localStorage). `INITIAL_SESSION` event handled by `AuthContext`.
- Flutter: same mechanism via `supabase_flutter`'s built-in persistence. `AuthChangeEvent.initialSession` is the trigger.

### 7.4 Authorization (current implementation)
- All Edge Function calls send `Authorization: Bearer <anon-key>` (HS256 JWT).
- The function does **not** verify the user's identity from a JWT; it trusts `userId` / `requesterId` passed in the URL or body.
- Admin-only endpoints (`remove member`, `transfer admin`, `set family budget`) check `requesterId`'s role in the KV store.
- This is documented as a known gap (NFR-6) and will be remediated by introducing JWT verification middleware.

### 7.5 Why the anon key, not the user JWT?
- Supabase recently rolled out **ES256** user JWTs for new projects.
- The Edge Function was originally configured to validate **HS256** tokens.
- An ES256 user JWT triggers `UNAUTHORIZED_UNSUPPORTED_TOKEN_ALGORITHM` from the function.
- Both clients now exclusively bear the anon key. (See incident notes in `06-Implementation-Plan.md`.)

---

## 8. State Management

### Web — React Context-based
| Context | Responsibility |
|---|---|
| `AuthContext` | `user`, `session`, `loading`, `googleLoading`, `error`; methods: login/signup/logout/loginWithGoogle/updateProfile/refreshUser. Subscribes to `onAuthStateChange`. |
| `DataContext` | `family`, `familyMembers`, `formerMembers`, `lists`, `items` keyed by listId, `recurringSuggestions`. Optimistic mutations + Supabase Realtime sync. |
| `ThemeContext` | `themePreference`, `resolvedTheme` (with `system` resolution). Persists to localStorage. |
| `LanguageContext` | Active language; provided down from user profile. |
| `AiCacheContext` | localStorage cache of AI results (7-day TTL, scoped by family + language). |

All contexts use the **`globalThis` pattern** for HMR survival (the React context object itself is cached on `globalThis` to survive Vite hot reloads).

### Flutter — Riverpod
| Provider | Type | Responsibility |
|---|---|---|
| `authProvider` | `StateNotifierProvider<AuthNotifier, AuthState>` | Mirrors web AuthContext. |
| `familyProvider` | `FutureProvider.autoDispose<FamilyGroup?>` | Fetches `/family/:id`. |
| `listsProvider` | `FutureProvider.autoDispose<List<GroceryList>>` | Fetches `/lists/:familyId`. |
| `itemsProvider` | `FutureProvider.autoDispose.family<List<GroceryItem>, String>` | Per-list items. |
| `receiptHistoryProvider` | `FutureProvider.autoDispose<List<ReceiptHistory>>` | Receipt history. |
| `analyticsProvider` | `FutureProvider.autoDispose<AnalyticsData>` | Aggregated analytics. |
| `themeProvider` | `StateNotifierProvider<ThemeNotifier, ThemeMode>` | Theme mode. |
| `languageProvider` | `StateNotifierProvider<LanguageNotifier, AppLanguage>` | Active language. |

Mutations call `apiService` directly and then invalidate the relevant provider with `ref.invalidate(...)`. **No optimistic updates** in Flutter today.

---

## 9. File Storage Strategy

- **Avatars** — Supabase Storage bucket `make-22eacafe-avatars`, *private*.
  - Path scheme: `{userId}/avatar_{timestamp}.{jpg|png}`.
  - Old files for the same user are deleted on each new upload.
  - Access via 1-year signed URLs returned to the client.
  - Custom upload toggles `user.avatar_custom = true`, preventing OAuth profile-image overwrites on subsequent logins.
- **Receipts** — *Not stored as files.* Receipt images are base64-encoded in-flight, OCR'd, and discarded; only the extracted structured data lives in the KV store.
- **Application assets** — bundled with the client builds (logo PNG, app icon, fonts).

---

## 10. Deployment Architecture

### Web (planned / current)
- Build: `npm run build` → static assets in `dist/`.
- Hosting: any static host (Vercel, Netlify, Cloudflare Pages, Supabase Hosting, S3+CDN). Currently no deployment pipeline is committed.

### Android
- Build: `flutter build apk --release` with `JAVA_HOME` pointing at Android Studio's bundled JDK.
- Output: `Flutter/build/app/outputs/flutter-apk/app-release.apk`, copied to `TrolleyBee-1.0.0.apk` at project root for sideloading.
- Signing: currently uses Android debug keystore (release builds are **not** play-store-ready until a real keystore is configured).
- App ID: `com.trolleybee.trolleybee`.

### Backend
- Edge Function name: `make-server-22eacafe` under project `vficvkicmazigttbwjir`.
- Deploy: `supabase functions deploy make-server-22eacafe` (manual).
- Env vars (set in Supabase dashboard or `.env`):
  - `SUPABASE_URL`
  - `SUPABASE_SERVICE_ROLE_KEY`
  - `OPENAI_API_KEY`

### iOS
- **Not configured.** The Flutter project's iOS folder isn't currently set up; planned for future release.

---

## 11. Security Considerations

| Topic | Current state | Recommendation |
|---|---|---|
| Secrets management | Server-only env vars (service-role key, OpenAI key) | OK |
| Transport | HTTPS to Supabase, HTTPS to OpenAI | OK |
| Auth | Anon-key bearer for all API calls; client-supplied `userId` trusted | ⚠️ Add JWT-verification middleware in the Edge Function; derive user identity from the verified JWT instead of the request body |
| Storage access | Avatars in a *private* bucket exposed via 1-year signed URLs | Acceptable; consider shortening to 7 days + on-demand re-signing |
| Input validation | Per-handler manual checks | Replace with Zod/Valibot schemas |
| Rate limiting | None | Add per-IP + per-user rate limits, especially on `/receipt/scan` and AI endpoints (OpenAI cost protection) |
| CORS | `origin: *` | Tighten to known origins once web is deployed to a fixed domain |
| Logging | `console.log` everywhere | Pipe to structured logging service |
| PII | User email, name, avatar in KV store; receipt items + prices | Add a deletion endpoint that purges `user:{id}` and orphans any references (GDPR/DPDP-ready) |

---

## 12. Performance Considerations

### Frontend
- **Web** uses Vite for dev (HMR <100 ms) and produces ESM-only production bundles. The shadcn/ui primitives are tree-shakeable. `motion` and `recharts` are large; consider route-level code splitting (currently the app is one big chunk).
- **Flutter** uses release-mode AOT compilation; tree-shaken icon fonts (Cupertino 99.7% reduction; Material 99.5%) — APK size ~24.6 MB.
- Image resizing client-side keeps `/receipt/scan` payloads modest (typically <500 KB).
- Cached network images (`cached_network_image`) avoid repeated avatar fetches in Flutter.

### Backend
- Most reads use `getByPrefix(...)` which translates to `WHERE key LIKE 'prefix:%'`. At family-scale this is fine. Beyond ~10⁴ items per family it will need indexes or schema migration.
- AI endpoints are the slow path (network + LLM latency). The web client caches results client-side for 7 days; the Flutter client currently does not.
- The Edge Function has no per-instance state — Supabase scales it horizontally.
- Cold starts on Deno Edge are ~100 ms; warm requests are negligible.

---

## 13. Scalability Considerations

| Dimension | Today | Bottleneck |
|---|---|---|
| Concurrent families | tested for tens | KV scan on `getByPrefix` will dominate beyond ~10K families |
| Items per family | tested for hundreds | same as above |
| Receipt scans/day | OpenAI rate-limited | move to per-customer key + queue |
| Real-time sync | family-channel realtime + 120 s poll fallback | works to small family sizes; add presence-aware backoff |
| Concurrent OCR | unbounded | add a queue + per-family quota |

Migration path: introduce typed Postgres tables (users, families, lists, items, receipts) with indexes on `family_group_id` and `list_id`, keep the KV table for ephemeral / sparse fields.

---

## 14. Environment Setup

### Prerequisites
- macOS / Linux / Windows (WSL2 OK).
- **Node.js ≥ 20** + npm.
- **Flutter ≥ 3.29** + Android SDK + Android Studio (for icon generation + bundled JDK).
- **Deno ≥ 1.40** (for local Edge Function dev) or Supabase CLI.
- A Supabase project with the Edge Function deployed and a Postgres `kv_store_22eacafe` table created.
- `OPENAI_API_KEY` set in the Supabase Edge Function's environment.

### One-time configuration
1. Clone the repo.
2. **Web:** `npm install` → `npm run dev`. Vite serves on `http://localhost:5173`.
3. **Flutter:** `cd Flutter && flutter pub get`. Run with `flutter run` for debug or `flutter build apk --release` for APK.
4. **Backend:** `supabase functions serve make-server-22eacafe` for local dev (requires env vars).
5. **Database (one-time):**
   ```sql
   CREATE TABLE IF NOT EXISTS kv_store_22eacafe (
     key TEXT PRIMARY KEY,
     value JSONB NOT NULL
   );
   ```
6. **Storage (one-time):** create bucket `make-22eacafe-avatars` as private in the Supabase dashboard.

### Secrets / config files
- `Flutter/lib/core/constants/api_constants.dart` contains the **anon key** (public) and project URL.
- `src/utils/supabase/info.tsx` (web) contains the same.
- No `.env` files are committed; the service-role and OpenAI keys live only in the Supabase Function environment.

---

## 15. Build / Deployment Process

### Web
```bash
npm install
npm run build         # outputs dist/
# deploy dist/ to any static host
```

### Flutter (Android)
```bash
cd Flutter
flutter pub get
# Refresh icons after a logo change:
dart run flutter_launcher_icons
# Release APK:
JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home" \
  flutter build apk --release
# Output: build/app/outputs/flutter-apk/app-release.apk
```

### Backend
```bash
cd supabase
supabase functions deploy make-server-22eacafe
```

### CI/CD
- **Not configured.** All builds are currently manual on the developer's machine.
- Recommended future state:
  - GitHub Actions: lint + typecheck + build on PR.
  - Auto-deploy Edge Function on merge to `main`.
  - Fastlane / Codemagic for Flutter Play Store delivery.

---

## 16. Observability

- **Logging:** `console.log` only, in the Edge Function. Surfaces in Supabase Dashboard → Functions → Logs.
- **Error tracking:** none. Recommend Sentry (web + Flutter) and Logflare/Datadog for backend.
- **Metrics:** none today.
- **Tracing:** none today.

---

## 17. Known Technical Debt

| Item | Impact | Priority |
|---|---|---|
| No JWT verification on the Edge Function | Any holder of the anon key can read/write any family's data given IDs | **P0 — Critical** |
| Single KV table (no typed schema, no FKs) | Hard to query, no integrity guarantees | P1 |
| No tests anywhere (web, Flutter, backend) | Regression risk on every change | P1 |
| No CI/CD | Manual builds; release toil | P1 |
| No structured error responses (only string `error`) | Hard to localize / branch on errors in clients | P2 |
| Web bundle is one chunk | Slow initial paint on slow networks | P2 |
| Flutter has no real-time sync | Data lag vs web client | P2 |
| Flutter has no optimistic updates | UI feels sluggish on slow networks | P2 |
| `list_order:{listId}` is not cleaned up on list delete | Orphan rows; benign but accumulates | P3 |
| `list.item_count` / `purchased_count` are written stale on mutations (recomputed on GET) | Trust GET-time only | P3 |
| Currency hardcoded to ₹ | Future internationalization blocked | P3 |
| Voice input missing on Flutter | Feature parity gap | P2 |
| AI cache missing on Flutter | Cost + UX gap | P2 |
| Receipt OCR not validating caller belongs to `familyGroupId` | Cross-family leak risk | P0 (covered by JWT fix above) |
