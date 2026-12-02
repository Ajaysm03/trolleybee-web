# TrolleyBee — Application Flow Documentation

**Document version:** 1.0
**Last updated:** May 2026
**Scope:** Every user-facing flow currently implemented, plus error paths and empty states. Diagrams are rendered in Mermaid; if your viewer doesn't support Mermaid, the prose description preceding each diagram is authoritative.

---

## 1. Top-Level User Journey

```mermaid
flowchart LR
    A[App Launch] --> B{Session?}
    B -- no --> C[Login / Signup]
    B -- yes --> D{Has family?}
    C --> D
    D -- no --> E[Family Setup]
    D -- yes --> F[Main Shell: 5 Tabs]
    E --> F
    F --> G[Lists]
    F --> H[Analytics]
    F --> I[Receipt Scanner]
    F --> J[AI Hub]
    F --> K[Settings]
    G --> L[List Detail]
```

The five bottom-tab destinations (Lists, Analytics, Receipt, AI, Settings) are the steady-state of the app. Every other screen is either an entry funnel (auth, family setup) or a child screen (list detail, modals).

---

## 2. Authentication Flow

### 2.1 First-time sign-up (email)
1. User opens app → splash → no session → routed to `/login`.
2. User taps "Sign Up" → `/signup` form.
3. User enters name + email + password → submit.
4. Client → `POST /auth/signup` → backend creates `auth.users` row + KV profile (role=admin, no family).
5. Client immediately calls `signInWithPassword` → session established.
6. `SIGNED_IN` event → client calls `POST /user/ensure` → profile returned.
7. Router redirects to `/family-setup` (because `family_group_id` is null).

### 2.2 Email log-in (returning user)
1. `/login` form → submit credentials.
2. `signInWithPassword` → session.
3. `SIGNED_IN` → `POST /user/ensure` → profile.
4. Has family? → redirect to `/lists`. Otherwise → `/family-setup`.

### 2.3 Google OAuth
```mermaid
sequenceDiagram
    participant U as User
    participant App as Client
    participant SA as Supabase Auth
    participant G as Google
    participant EF as Edge Function

    U->>App: Tap "Continue with Google"
    App->>SA: signInWithOAuth(google, PKCE)
    SA->>G: redirect for consent
    G-->>U: consent screen
    U->>G: approve
    G->>App: redirect (code=…)
    App->>SA: exchangeCodeForSession(code)
    SA-->>App: session
    App->>EF: POST /user/ensure {id, email, name, avatar_url}
    EF-->>App: profile (idempotent)
```

- **Web** redirect target: site origin.
- **Flutter (Android)** redirect target: `com.trolleybee.trolleybee://login-callback/`, captured by the intent filter in `AndroidManifest.xml`. The `supabase_flutter` SDK handles the code exchange internally.

### 2.4 Forgot password
1. `/forgot-password` form → enter email.
2. `supabase.auth.resetPasswordForEmail` → email with reset link sent.
3. User clicks link → Supabase-hosted reset page (out of app).
4. After reset, user returns to app and signs in normally.

### 2.5 Sign out
1. Settings → Sign Out.
2. `supabase.auth.signOut` → `SIGNED_OUT` event → `AuthState(user=null)`.
3. GoRouter/React Router redirect to `/login`.

### 2.6 Splash / initial session restore (Flutter)
- On app start, `SplashScreen` is shown.
- `Supabase.initialize` triggers `INITIAL_SESSION` via `onAuthStateChange`.
- If a saved session exists, `_loadUserProfile` runs and state transitions to `isLoading: false, user: …`.
- If no session, state transitions to `isLoading: false, user: null` → router redirects to `/login`.
- A custom `_RouterRefreshNotifier` bridges Riverpod auth state changes into GoRouter's `refreshListenable` so redirects always re-evaluate.

---

## 3. Navigation Flow

### 3.1 Route map

```
/splash             (Flutter only; transient, shown while auth is initializing)
/login
/signup
/forgot-password
/family-setup
/
├── /lists                  ──┐
├── /analytics                │  inside main shell
├── /receipt                  │  (bottom tab bar)
├── /ai                       │
├── /settings                ──┘
└── /lists/:listId           (full-screen, no tab bar)
```

### 3.2 Guards

| Guard | Trigger | Action |
|---|---|---|
| `AuthGuard` (web) / inline check (Flutter) | unauthenticated user hits a protected page | redirect to `/login` |
| Auth → No-family | authenticated user without a family_group_id | redirect to `/family-setup` |
| Reverse guard | authenticated + has family hits `/login`, `/signup`, `/forgot-password`, `/family-setup` | redirect to `/lists` |
| Loading guard (Flutter only) | `auth.isLoading == true` | redirect to `/splash` |

### 3.3 Deep linking
- **Web:** standard URL deep linking is preserved across routes (React Router data router).
- **Flutter:** the deep-link intent filter on `com.trolleybee.trolleybee://login-callback` is reserved for OAuth callback only. There are no other deep link routes today.

---

## 4. Module-Wise Flows

### 4.1 Family setup

```mermaid
flowchart TD
    A[/family-setup/] --> B{Choice}
    B -- Create --> C[Enter family name]
    C --> D[POST /family]
    D --> E[setFamilyGroup id]
    B -- Join --> F[Enter 6-char invite code]
    F --> G[POST /family/join]
    G --> E
    E --> H[/lists/]
```

- Web shows a tabbed wizard (Create / Join) with a polished hero animation.
- Flutter shows a single page with two buttons that open separate input dialogs.

### 4.2 Lists home → list detail

```mermaid
flowchart LR
    A[/lists/] --> B[Tap card]
    B --> C[/lists/:id/]
    A --> D[FAB / + Create]
    D --> E[Icon + name dialog]
    E --> F[POST /lists]
    F --> A
    A --> G[Long-press / popup menu]
    G --> H[Archive / Unarchive / Delete]
    H --> A
```

### 4.3 Add item (within list detail)

```mermaid
sequenceDiagram
    participant U as User
    participant LD as ListDetailPage
    participant API as Edge Function
    U->>LD: types "milk"
    U->>LD: taps "+"
    LD->>API: POST /items {list_id, display_name, canonical_name, created_by, created_by_name, quantity, unit, category}
    API-->>LD: 200 {item}
    LD->>LD: invalidate itemsProvider + listsProvider
    Note over LD: New item appears at top of Pending section
```

**Smart Quick Add (web only):** the same input parses "2kg basmati rice and 1L milk" into two items via `unitDetection.parseGroceryInput()`. The parsed preview is shown for confirmation before bulk-adding.

### 4.4 Toggle purchased

```mermaid
sequenceDiagram
    U->>Row: tap checkbox
    Row->>State: optimistic update (web only)
    Row->>API: PUT /items/:id/toggle {is_purchased, purchased_by, purchased_by_name, list_id}
    alt success
        API-->>Row: 200
        Row->>State: invalidate provider/context
    else failure
        API-->>Row: error
        Row->>State: revert + toast
    end
```

### 4.5 Receipt scan

```mermaid
flowchart TD
    A[Receipt tab] --> B[Take photo / Pick image]
    B --> C[Client resize ≤1600×2400 JPEG]
    C --> D[POST /receipt/scan {image, language}]
    D --> E{Result}
    E -- items[] --> F[Editable preview]
    E -- error: not_a_receipt --> G[Retake screen]
    E -- error other --> H[Error banner]
    F --> I[Select target list]
    I --> J[POST /items/bulk + POST /receipt/history]
    J --> K[Snackbar: items added]
```

Phases shown to the user: `resizing → uploading → processing → done`. A 1.5 s grace timer switches the indicator to "processing" if the request is still pending.

### 4.6 Voice input (web only)

```mermaid
sequenceDiagram
    U->>Mic: tap mic FAB
    Mic->>SpeechAPI: start(lang=ml-IN)
    SpeechAPI-->>Mic: interim transcripts
    Mic->>Sheet: live preview pill
    SpeechAPI-->>Mic: final transcript
    Mic->>Parser: parseGroceryInput(text, lang)
    Parser-->>Sheet: ParsedItem[] preview
    U->>Sheet: edit / remove items
    U->>Sheet: confirm
    Sheet->>API: POST /items/bulk
```

### 4.7 AI Hub

```mermaid
flowchart LR
    A[AI tab] --> B{Sub-tab}
    B -- Budget --> C[useAiCache.budget]
    B -- Nutrition --> D[useAiCache.nutrition]
    B -- Expiry --> E[useAiCache.expiry]
    C --> F{Cache hit?}
    F -- yes (≤7 days) --> G[Show cached result]
    F -- no --> H[POST /ai/budget-advisor]
    H --> I[Cache + render]
    G --> J[Refresh button]
    J --> H
```

Each card shows a "data is X hours old" label (web only) and a Refresh button that bypasses the cache.

### 4.8 Analytics

```mermaid
flowchart LR
    A[Analytics tab] --> B[GET /analytics/:familyId]
    B --> C[Summary cards]
    B --> D[Monthly spend chart]
    B --> E[Top items]
    B --> F[Category breakdown]
    B --> G[Price trends (web)]
```

### 4.9 Family management (Settings)

```mermaid
flowchart TD
    S[Settings / Family] --> M[Member list]
    M --> A1[Show admin badge]
    M --> A2{Current user = admin?}
    A2 -- yes --> R[Remove member action]
    A2 -- yes --> T[Transfer admin action]
    R --> R1[DELETE /family/:id/members/:memberId]
    T --> T1[PUT /family/:id/transfer-admin]
    A2 -- no --> X[Read-only]
    S --> B[Monthly budget goal]
    B --> B1{Admin?}
    B1 -- yes --> B2[PUT /family/:id/monthly-budget]
    B1 -- no --> X
```

### 4.10 Settings profile edit
1. Open Settings → Profile.
2. Edit name → `PUT /user/:id { name }` → state updated.
3. Pick avatar → encode to base64 → `POST /user/:id/avatar { imageBase64 }` → backend stores in private bucket, returns 1-year signed URL, sets `avatar_custom=true`.

---

## 5. CRUD Flows by Entity

| Entity | Create | Read | Update | Delete |
|---|---|---|---|---|
| User | `POST /auth/signup` or OAuth → `POST /user/ensure` | `GET /user/:id` | `PUT /user/:id`, `POST /user/:id/avatar` | (not implemented; planned for GDPR/DPDP) |
| Family | `POST /family` | `GET /family/:id` | `PUT /family/:id/transfer-admin`, member ops | (not implemented; no "dissolve family") |
| Family member | `POST /family/join` | (returned with `GET /family/:id`) | role transfer | `DELETE /family/:id/members/:memberId` |
| Family budget | (none — implicit) | `GET /family/:id/monthly-budget` | `PUT /family/:id/monthly-budget` | implicit (amount ≤ 0 stores null) |
| List | `POST /lists` | `GET /lists/:familyId` | `PUT /lists/:id/members`, `/archive`, `/unarchive`, `/budget` | `DELETE /lists/:id` |
| Item | `POST /items`, `POST /items/bulk` | `GET /items/:listId` | `PUT /items/:id`, `/toggle`, `/reorder` | `DELETE /items/:id` |
| Receipt | `POST /receipt/scan` then `POST /receipt/history` | `GET /receipt/history/:familyId` | (not editable post-save) | `DELETE /receipt/history/:familyId/:receiptId` |
| AI insight | `POST /ai/budget-advisor` etc. (on demand) | client cache (7 days) | refresh = re-POST | implicit (cache TTL) |

---

## 6. Admin / Member Interactions

### Decision matrix (UI affordances)

| Action | Member | Admin |
|---|---|---|
| Create / edit / archive / delete *own* list | ✅ | ✅ |
| Edit / archive / delete *other member's* list (same family) | ✅ (per current backend; no ownership enforcement on archive/delete) | ✅ |
| Toggle item purchased on any visible list | ✅ | ✅ |
| Set/clear *list-level* budget | ✅ (currently no admin check on this endpoint — known gap) | ✅ |
| Manage list members (which family members see the list) | ✅ if list creator | ✅ for any list |
| Remove family member | ❌ | ✅ |
| Transfer admin role | ❌ | ✅ |
| Set family monthly budget | ❌ | ✅ |
| Run AI insights / analytics | ✅ | ✅ |
| Scan receipts | ✅ | ✅ |

---

## 7. Error Handling Flows

### 7.1 Network failure

```mermaid
flowchart LR
    A[API call] --> B{Response}
    B -- 2xx --> C[State updated]
    B -- 4xx --> D[Show error banner / toast with message]
    B -- 5xx --> E[Show generic error + Retry button]
    B -- timeout / offline --> F[Show "Check your connection" toast]
```

### 7.2 Auth failures
| Failure | Surface |
|---|---|
| `signInWithPassword` returns AuthException | Login form shows the message inside the error banner (web + Flutter). |
| `/user/ensure` returns non-2xx after auth | Flutter signs out from Supabase (clean state) and shows `Server error (<status>): <body>` on the login page. Web logs the error and keeps the user signed-in-but-profileless (then routes to `/login` again). |
| Google OAuth redirect fails | Error banner with the raw message. |
| ES256 JWT rejected by Edge Function | Was happening on Flutter when `useAuth=true`; fixed by always sending the anon key. |

### 7.3 Receipt OCR failures
| Outcome | UI |
|---|---|
| Image isn't a receipt | "We couldn't read a receipt from this image" with a Retake button. |
| OpenAI key missing (503) | "AI service is not configured" with a Retry-later message. |
| OpenAI returns unparseable JSON (502) | Generic "Could not process receipt" toast. |
| File >20 MB | Client-side reject before upload. |

### 7.4 AI endpoint failures
| Outcome | UI |
|---|---|
| 503 (no API key) | Card shows "AI not configured". |
| 502 (parse failure) | "Could not generate insights — try again." |
| Network error | Retry button. |

### 7.5 Form validation
- Login / Signup: empty email / password show inline validators ("Please enter your email").
- Family create: empty name disables Submit.
- List create: empty name disables Submit.
- Item add: empty name silently no-ops.
- Avatar upload: client-side max-size check (planned; not in code yet).

---

## 8. Empty States

| Screen | Empty trigger | UI |
|---|---|---|
| Lists home | `lists.length === 0` | "No lists yet. Create one to get started!" with a Create-List CTA + 🛒 emoji. |
| List detail | `items.length === 0` | "No items in this list. Add some!" message. |
| Analytics | `totalSpent === 0 && monthlySpend.length === 0` | 📊 emoji + "No spending data yet". |
| Receipt history | no past receipts | "No receipts yet" + scan-now CTA (web). |
| Family members | family has only the current user | shows just the user + invite code prominently. |
| AI Hub before first run | `loading=false, data=null` | "Tap Generate to get insights." (web) / pending placeholder (Flutter). |
| Recurring suggestions | no items pass the heuristic | hidden (no UI). |

---

## 9. Edge Cases

| Case | Handling |
|---|---|
| User belongs to family X, signs out, signs in on another device | Session resumes; family data fetched fresh from KV. |
| Two members add items concurrently | Backend appends both (independent KV rows). On next GET each client sees both. Real-time sync surfaces in <500 ms (web). |
| Member toggles purchased while another deletes the same item | Last write wins on the KV row that still exists; the deleted row's toggle returns 404 (caught silently in Flutter). |
| Family admin removes themselves | Blocked by backend (admin cannot self-remove). UI hides the action. |
| Admin removes a member who created lists | Server transfers ownership of those lists to the requesting admin. |
| User uploads a custom avatar, then re-OAuths | Server respects `avatar_custom=true` and *does not* overwrite. |
| OAuth user signs in with email/password later | `/user/ensure` is idempotent; profile is updated in place. |
| User changes language | Persisted via `PUT /user/:id { language }`. App reloads strings on next render. |
| Invite code typed in lowercase | Server upper-cases before lookup. |
| Image too dark / blurred for OCR | Likely returns `not_a_receipt` or partial items — user can edit before saving. |
| `OPENAI_API_KEY` revoked mid-session | All AI endpoints return 503; cached web results remain visible. |
| User's session token expires mid-session | Supabase auto-refreshes; if refresh fails, `SIGNED_OUT` fires → redirect to `/login`. |
| Backend down | API calls fail with 502/503/timeout → toasts. No offline cache. |
| User deletes a list with custom item ordering | Items are cascaded; `list_order:{listId}` is *not* cleaned up (orphan row, benign). |

---

## 10. Real-Time Synchronization (web only)

```mermaid
sequenceDiagram
    Browser A->>Supabase Realtime: subscribe(family_group_id)
    Browser B->>Supabase Realtime: subscribe(family_group_id)
    Browser A->>Edge Function: POST /items
    Edge Function->>KV: insert
    KV-->>Supabase Realtime: replication
    Supabase Realtime-->>Browser B: change event
    Browser B->>Browser B: debounced refetch (500ms)
    Browser B->>Edge Function: GET /items/:listId
    Edge Function-->>Browser B: full list
```

- Implemented in `src/app/lib/useRealtimeSync.ts`.
- Subscribes to family-keyed channels, debounces refetches at 500 ms, and falls back to a 120 s poll if no events arrive (safety net for dropped sockets).
- **Flutter does not have this loop**; the user pulls to refresh or returns to the screen to invalidate the provider.

---

## 11. Theming Flow

1. App boots → `ThemeProvider` reads localStorage `trolleybee-theme` (web) or `SharedPreferences` (Flutter).
2. Resolved theme = `'light' | 'dark'`, computed from preference + `prefers-color-scheme`.
3. `<html>` gets `.dark` class (web) or `MaterialApp.themeMode` switches (Flutter).
4. 300 ms `theme-transition` class applied during toggle (web).

---

## 12. Onboarding Tutorial (web only)

```mermaid
flowchart LR
    A[First /lists visit] --> B{localStorage trolleybee-onboarding-complete?}
    B -- no --> C[Show 5-step carousel]
    C --> D[Welcome]
    D --> E[Smart Quick Add]
    E --> F[Voice]
    F --> G[Drag/Drop or gestures]
    G --> H[Family sharing]
    H --> I[Budget]
    I --> J[Mark complete]
    B -- yes --> K[Skip]
```

`useOnboarding()` exposes `{ showOnboarding, completeOnboarding }`.

---

## 13. Diagram Index

- §1 — Top-level user journey (flowchart).
- §2.3 — Google OAuth sequence.
- §3.1 — Route map (textual tree).
- §4.1 — Family setup flow.
- §4.2 — Lists home/detail flow.
- §4.3 — Add item sequence.
- §4.4 — Toggle purchased sequence (with revert).
- §4.5 — Receipt scan flow.
- §4.6 — Voice input sequence.
- §4.7 — AI Hub cache flow.
- §4.8 — Analytics dataflow.
- §4.9 — Family management decisions.
- §7.1 — Network failure handler.
- §10 — Real-time sync sequence.
- §12 — Onboarding flow.
