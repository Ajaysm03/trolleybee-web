# TrolleyBee — Application Flow Documentation

**Document version:** 2.1
**Last updated:** December 2026
**Scope:** Every user-facing flow in the **web app** (https://trolleybee-web.vercel.app), plus error paths and empty states. All API paths are relative to `/api` on the same site. Diagrams use Mermaid; if your viewer doesn't render Mermaid, the text before each diagram is authoritative.

> **Phones and tablets:** TrolleyBee has a single client, this web app. On phones and tablets it is installed as a PWA ("Add to Home Screen"), so the flows below apply on every device.

---

## What changed in v2.0

- **Sign-in runs on Better Auth.** The session is an http-only cookie; the app asks `GET /me` "who am I?". Sign-up and log-in pages show the brand header inside the card; the Google button appears only when Google is configured; failed Google sign-ins come back to `/login` with a toast.
- **Password reset is a real flow:** forgot password → email → `/reset-password` → choose a new password → done.
- **Invite links:** `/join?code=XXXXXX` (also inside the QR code). The code is remembered through sign-up/log-in. Users already in a family are asked to confirm joining another.
- **Multiple families** with a switcher, per-family roles, and a working **Leave family**.
- **Navigation:** bottom bar now has 5 tabs (My Lists, Analytics, Scan Receipt, AI Assistant, Activity). Settings moved to the avatar button in the header (with a gear badge). The desktop sidebar still lists Settings.
- **Lists** are private to the creator unless members are chosen; only the creator or an admin can manage a list.
- **Live updates use polling** (≈5 s on an open list) instead of realtime sockets.
- **Receipts:** up to 8 pages; re-adding from history does not count as spend.
- **AI** is server-side with a daily family limit; it is currently unavailable (no OpenAI credit).
- **Session expiry:** any 401 sends the user back to the login page.
- **v2.1 (2 Dec 2026):** Flutter app dropped (web/PWA only). Page zoom is locked on phones and tablets; receipt photos open in a zoomable full-screen viewer (§4.7).

---

## 1. Top-Level User Journey

```mermaid
flowchart LR
    A[Open app] --> B{Session cookie valid?<br/>GET /me}
    B -- no --> C[Login / Sign up]
    B -- yes --> D{Has an active family?}
    C --> D
    D -- no --> E[Family setup]
    D -- yes --> F[Main shell]
    E --> F
    J[Invite link /join?code=] --> B
    F --> G[My Lists]
    F --> H[Analytics]
    F --> I[Scan Receipt]
    F --> K[AI Assistant]
    F --> L[Activity]
    F -. header avatar .-> S[Settings]
    G --> M[List detail]
```

The five bottom-bar tabs are the steady state of the app. Settings is reached from the avatar button in the header. Every other screen is an entry funnel (auth, invite, family setup) or a child screen (list detail, sheets, dialogs).

---

## 2. Authentication Flow

All auth pages share one layout: a card that starts with the brand header (logo, "TrolleyBee", tagline), then the form title and fields. Labels are linked to their inputs, and the show/hide password button has an accessible label.

### 2.1 Sign-up (email)
1. Signed-out user lands on `/login` → taps **Sign Up** → `/signup`.
2. Enters name, email and password. Empty fields → toast "Please fill in all fields". Password under 8 characters → toast "Password must be at least 8 characters".
3. App calls Better Auth sign-up; the server creates the account and session cookie.
4. App calls `GET /me` to load the profile → toast "Account created!".
5. Route guard sends the user to `/family-setup` (no family yet), or to `/join?code=…` if they came from an invite link (see §4.2).
6. Errors are shown as readable toasts, e.g. "An account with this email already exists. Try logging in instead."

### 2.2 Log-in (email)
1. `/login` → email + password → **Log in**.
2. Better Auth signs in and sets the cookie → `GET /me`.
3. Has a family → `/lists` (or `/join?code=…` if an invite is pending). No family → `/family-setup`.
4. Wrong details → "Incorrect email or password."; too many attempts → "Too many attempts. Please wait a minute and try again."

### 2.3 Google sign-in
The **Continue with Google** button (and the "or" divider) appears only if `GET /config` returns `googleEnabled: true`.

```mermaid
sequenceDiagram
    participant U as User
    participant App as Web app
    participant API as /api/auth (Better Auth)
    participant G as Google

    U->>App: Tap "Continue with Google"
    App->>API: signIn.social(google, callbackURL=/, errorCallbackURL=/login)
    API-->>App: redirect to Google
    App->>G: consent screen
    U->>G: approve or cancel
    alt success
        G->>API: callback with code
        API-->>App: set session cookie, redirect to /
        App->>API: GET /me
    else failure / cancel
        G->>API: callback with error
        API-->>App: redirect to /login?error=…
        App->>U: toast, then clean the URL
    end
```

Error toasts on `/login`:
| `?error=` | Message |
|---|---|
| `access_denied` | "Google sign-in was cancelled." |
| `account_not_linked` | "This email is already registered. Log in with your password first." |
| anything else | "Google sign-in failed. Please try again." |

### 2.4 Forgot and reset password

```mermaid
flowchart TD
    A[/login/] --> B[Forgot password?]
    B --> C[/forgot-password/: enter email]
    C --> D[requestPasswordReset<br/>redirectTo=/reset-password]
    D --> E[Card: 'check your email']
    E --> F[User opens email link]
    F --> G{Link valid?}
    G -- yes: ?token= --> H[/reset-password/: new password + confirm]
    H --> I{≥ 8 chars and match?}
    I -- no --> H
    I -- yes --> J[resetPassword]
    J --> K[Password changed<br/>other devices signed out]
    K --> L[Back to login]
    G -- no: expired / used / ?error= --> M["This link doesn't work"]
    M --> N[Request a new link] --> C
```

- Reset links expire after 1 hour and work once.
- `/reset-password` is reachable whether or not someone is signed in.
- Known gap: the email service (Resend) is not configured in production yet, so reset links currently appear only in the server logs.

### 2.5 Sign out
1. Settings → **Sign out**.
2. Better Auth signs out (cookie cleared); the browser's AI cache is removed.
3. User state becomes empty → route guard sends the user to `/login`.

### 2.6 App start / session restore
1. A full-screen splash (logo + spinner) shows while the app calls `GET /me`.
2. 200 → signed in. 401 → signed out. Network error → stop the splash and keep whatever was known.

### 2.7 Session expiry
If **any** API call returns 401 (session expired, or signed out after a password reset on another device), the app raises an "unauthorized" event, clears the user, and the route guard redirects to `/login`.

---

## 3. Navigation Flow

### 3.1 Route map

```
/login                 ┐ public; redirect away if signed in
/signup                │
/forgot-password       ┘
/reset-password        always reachable (email link)
/join?code=XXXXXX      always reachable (invite link / QR)
/family-setup          signed in, no family
/
├── /lists             ┐
├── /analytics         │  main shell: header + bottom bar (phones)
├── /receipt           │  or sidebar (≥ 1280 px)
├── /ai                │
├── /activity          │
├── /settings          ┘  (header avatar; sidebar on desktop)
└── /lists/:listId     full screen, no bottom bar
any other path         → /lists
```

### 3.2 Guards

| Guard | Trigger | Action |
|---|---|---|
| `AuthGuard` | signed-in user opens `/login`, `/signup` or `/forgot-password` | → `/join?code=…` if an invite is pending and they have a family; else `/lists`; or `/family-setup` if no family |
| `ProtectedRoute` | signed-out user opens a main-app page | → `/login` |
| `ProtectedRoute` | signed-in user with no active family | → `/family-setup` |
| `FamilySetupLayout` | user who already has a family opens `/family-setup` | → `/lists` |
| List detail | list not found / no access once lists have loaded | → `/lists` |

### 3.3 Shell layout

```mermaid
flowchart TB
    subgraph Phone_and_tablet["Phones and tablets (< 1280 px)"]
      H1[Header: logo left · avatar button with gear badge right → /settings]
      C1[Page content]
      N1[Floating bottom bar: My Lists · Analytics · Scan Receipt · AI Assistant · Activity]
    end
    subgraph Desktop["Desktop (≥ 1280 px)"]
      S2[Left sidebar: the same 5 pages + Settings]
      H2[Header: avatar button right]
      C2[Page content]
    end
```

- Bottom-bar labels are 10 px; the active tab is shown by colour and a tinted icon background.
- The avatar's ring turns the primary colour while on `/settings`.
- The AI Shopping Coach is a floating button on every tab page.
- Dialogs and sheets (z-50) always cover the bottom bar and the coach button (z-40).
- List detail is a full-screen page, centred in a readable column (max ~768 px) on wide screens.
- The layout respects iPhone notches and the home indicator.

### 3.4 Deep links
- Any route can be opened directly by URL.
- `/join?code=` is the invite deep link (shared as a link or inside the QR code).
- `/reset-password?token=` is opened from the reset email.

---

## 4. Module-Wise Flows

### 4.1 Family setup
Shown to a signed-in user with no family. Starts on a choice screen, or directly on **Join** with the code filled in if an invite is pending.

```mermaid
flowchart TD
    A[/family-setup/] --> B{Pending invite?}
    B -- yes --> F
    B -- no --> C{Choose}
    C -- Create --> D[Enter family name] --> E[POST /family]
    C -- Join --> F[Enter 6-char code] --> G[POST /family/join]
    E --> H[GET /me → new active family]
    G --> H
    H --> I[/lists/]
```

- Join is disabled until the code has 6 characters. Codes are case-insensitive.
- Creating makes the user admin of the new family; joining makes them a member.

### 4.2 Invite link flow

```mermaid
flowchart TD
    A[Open /join?code=ABC123] --> B[Remember code in this browser tab]
    B --> C{Signed in?}
    C -- no --> D[/signup/] --> D2[Sign up or switch to log in]
    D2 --> E{Has family?}
    C -- yes --> E
    E -- no --> F[/family-setup/ with code pre-filled] --> G[POST /family/join]
    E -- yes --> H["Join another family?" card]
    H -- Join family --> G2[POST /family/join] --> I[Joined → /lists, new family active]
    H -- Not now --> J[Forget code → /lists]
    G --> I
```

- The code is kept in session storage, so it survives the trip through sign-up or log-in in the same tab.
- Joining another family keeps the current one; the user can switch back in Settings.

### 4.3 Lists home → list detail

```mermaid
flowchart LR
    A[/lists/] --> P[Predicted list card - AI]
    A --> B[Tap list card] --> C[/lists/:id/]
    A --> D[+ New list]
    D --> E[Name + icon + optional members]
    E --> F[POST /lists]
    F --> C
```

- While lists load, grey placeholder cards are shown (not "No lists yet").
- List cards are one per row on phones and truncate long names.
- **Privacy:** if no members are picked, only the creator (and family admins) can see the list.

### 4.4 List detail
Header: back, list name (up to 2 lines), progress, **Share** menu (copy as text, share, print) and **More** menu (manage members, archive/unarchive, delete).

```mermaid
flowchart TD
    L[/lists/:id/] --> Q[Quick add bar + suggestions]
    L --> V[Voice button]
    L --> R[Buy again suggestions]
    L --> B[Budget tracker]
    L --> I[Item rows]
    I --> T[Tap checkbox → toggle purchased]
    I --> SR[Swipe right → quick edit]
    I --> SL[Swipe left → delete]
    I --> FE[Full edit sheet]
    I --> DD[Drag to reorder → PUT /items/reorder]
    L --> M[More menu]
    M --> MM[Manage members → PUT /lists/:id/members]
    M --> AR[Archive / Unarchive]
    M --> DL[Delete → confirm → DELETE /lists/:id]
    L --> S[Sort: recent · A–Z · purchased last]
```

- Manage members, budget, archive and delete are allowed for the **list creator or a family admin**. The members sheet only shows edit controls to them; for others the server refuses with 403 and the app shows the error toast.
- When the last item is ticked, a completion celebration plays (with optional sound).
- The open list refreshes about every 5 s while visible (see §10).

### 4.5 Add item

```mermaid
sequenceDiagram
    participant U as User
    participant LD as List detail
    participant API as /api
    U->>LD: type "2kg rice and 1L milk"
    LD->>LD: parse into items (Smart Quick Add)
    U->>LD: confirm
    LD->>API: POST /items or POST /items/bulk
    API->>API: check list access from session
    API-->>LD: saved item(s)
    LD->>LD: update list + counts
```

- Price entered on an item is the **total for the whole quantity**.
- An empty name is ignored.

### 4.6 Toggle purchased

```mermaid
sequenceDiagram
    U->>Row: tap checkbox
    Row->>State: optimistic update + purchased count
    Row->>API: PUT /items/:id/toggle {is_purchased}
    alt success
        API-->>Row: saved item (buyer = session user)
        Row->>State: apply server copy
    else failure
        API-->>Row: error
        Row->>State: undo + toast
    end
```

A second tap while the first is still saving is ignored.

### 4.7 Receipt scan

```mermaid
flowchart TD
    A[Scan Receipt tab] --> B[Take photo / upload, 1–8 pages]
    B --> C[Resize each page; shrink all to fit ~4 MB]
    C --> D[POST /receipt/scan {images, language, familyGroupId}]
    D --> E{Result}
    E -- items --> F[Review: edit, select, duplicates flagged]
    E -- not_a_receipt --> G[Not a receipt → retake]
    E -- 413 / 429 / 503 / other --> H[Error message + try again]
    B -.-> V[Tap a photo → full-screen viewer:<br/>pinch / double-tap zoom, drag to pan]
    F --> I[Pick target list]
    I --> J[POST /items/bulk as purchased on receipt date]
    J --> K[POST /receipt/history]
    K --> L[Toast: items added as purchased]
```

- A 9th page is refused ("A receipt can have at most 8 pages"); files over 20 MB are refused.
- If saving to history fails after the items were added, the user is told the items were added but the receipt wasn't saved.
- **Checking a photo up close:** tapping a receipt photo opens it full screen. There the user can pinch to zoom, double-tap to zoom in or out, and drag to pan; closing the viewer returns to the scanner. This viewer is the only place the app zooms: elsewhere on phones and tablets, pinch-zoom, double-tap zoom and zoom-on-focus of text fields are disabled (see `04-Design-System.md` §14).

### 4.8 Receipt history and re-add

```mermaid
flowchart LR
    A[Receipt history] --> B[Open receipt details]
    A --> C[Swipe / Delete → DELETE receipt]
    A --> D[Re-add items]
    D --> E[Review screen, today's date]
    E --> F[POST /items/bulk as NOT purchased]
    F --> G[No spend, no new history entry]
```

### 4.9 Voice input

```mermaid
sequenceDiagram
    U->>Mic: tap mic
    Mic->>SpeechAPI: start(lang = current language, e.g. ml-IN)
    SpeechAPI-->>Mic: interim transcript
    SpeechAPI-->>Mic: final transcript
    Mic->>Parser: parse into items
    Parser-->>Sheet: preview
    U->>Sheet: edit / remove / confirm
    Sheet->>API: POST /items/bulk
```

Not available in Firefox (no speech recognition).

### 4.10 AI Assistant

```mermaid
flowchart LR
    A[AI Assistant tab] --> B{Section}
    B -- Budget --> C[POST /ai/budget-advisor]
    B -- Nutrition --> D[POST /ai/nutrition-insights]
    B -- Expiry --> E[POST /ai/expiry-tracker]
    C & D & E --> F{Browser cache ≤ 7 days?}
    F -- yes --> G[Show cached + age]
    F -- no / Refresh --> H[Server: check membership]
    H --> I{Server cache hit?}
    I -- yes --> J[Return cached - no quota used]
    I -- no --> K{Family under 50 calls today?}
    K -- no --> L[429: try again tomorrow]
    K -- yes --> M[Call OpenAI, validate, cache]
    M -- provider fails --> N[Refund quota, 502/503 message]
```

- The Shopping Coach (floating chat) uses `POST /ai/coach`; the predicted list card uses `GET /ai/predict-list`. Both follow the same quota and error rules.
- **Current state:** the OpenAI account has no credit, so the server returns 503 and cards show "AI features are temporarily unavailable. Please try again later."

### 4.11 Analytics

```mermaid
flowchart LR
    A[Analytics tab] --> B[GET /analytics/:familyId]
    B --> C[Summary cards]
    B --> D[Monthly spend chart]
    B --> E[Top items]
    B --> F[Category breakdown]
    B --> G[Price history]
    A --> H[Export budget report as PNG]
```

All amounts are the sum of purchased item prices, shown in the family currency.

### 4.12 Activity
Activity tab → `GET /activity/:familyId` → timeline of items added, bought and deleted and lists created.

### 4.13 Settings
Opened from the header avatar (phones/tablets) or the sidebar (desktop). Sections: profile, appearance (theme), language, currency, celebration sound, family, sign out.

```mermaid
flowchart TD
    S[Settings] --> P[Profile sheet: name, avatar]
    S --> CU[Currency → PUT /family/:id]
    S --> F[Family]
    F --> SW[Switch family → PUT /me/active-family]
    F --> NJ[Create / join another family]
    F --> INV[Invite: copy code · copy/share link · QR]
    F --> MEM[Members]
    MEM --> A{Admin?}
    A -- yes --> RM[Remove → DELETE /family/:id/members/:memberId]
    A -- yes --> TA[Transfer admin → PUT /family/:id/transfer-admin]
    A -- yes --> BG[Monthly budget → PUT /family/:id/monthly-budget]
    F --> LV[Leave family → confirm → POST /family/:id/leave]
```

- **Switch family:** the app reloads lists, analytics, budget and currency for the newly active family.
- Profile edit: name → `PUT /me`; avatar → `POST /me/avatar` (stored as a small image on the profile), remove → `DELETE /me/avatar`.

### 4.14 Leave family

```mermaid
flowchart TD
    A[Settings → Leave family] --> B[Confirm dialog]
    B -- Cancel --> X[Nothing changes]
    B -- Leave --> C[POST /family/:id/leave]
    C --> D{Who is left?}
    D -- nobody --> E[Family and its data deleted]
    D -- others, no admin --> F[Longest-standing member becomes admin]
    D -- others with admin --> G[No role change]
    E & F & G --> H[User recorded as former member; their lists pass to an admin]
    H --> I[GET /me]
    I --> J{Other families?}
    J -- yes --> K[Another family becomes active → /lists]
    J -- no --> L[/family-setup/]
```

---

## 5. CRUD Flows by Entity

| Entity | Create | Read | Update | Delete |
|---|---|---|---|---|
| User | Better Auth sign-up / Google | `GET /me` | `PUT /me`, `PUT /me/active-family`, `POST /me/avatar` | `DELETE /me/avatar` (avatar only; account deletion not implemented) |
| Family | `POST /family` | `GET /family/:id` | `PUT /family/:id` (name: admin; currency: any member), `PUT /family/:id/transfer-admin` | Automatic when the last member leaves |
| Family member | `POST /family/join` | with `GET /family/:id` | role transfer | `DELETE /family/:id/members/:memberId`, `POST /family/:id/leave` |
| Family budget | — | `GET /family/:id/monthly-budget` | `PUT /family/:id/monthly-budget` | amount ≤ 0 = no budget |
| List | `POST /lists` | `GET /lists/:familyId` | `PUT /lists/:id/members`, `/archive`, `/unarchive`, `/budget` | `DELETE /lists/:id` |
| Item | `POST /items`, `POST /items/bulk` | `GET /items/:listId` | `PUT /items/:id`, `/items/:id/toggle`, `PUT /items/reorder` | `DELETE /items/:id` |
| Receipt | `POST /receipt/scan` then `POST /receipt/history` | `GET /receipt/history/…` | not editable after saving | `DELETE /receipt/history/…` |
| AI insight | `POST /ai/…` / `GET /ai/…` on demand | server + browser cache | Refresh | cache expiry |

---

## 6. Admin / Member Interactions

Roles are per family; the server checks them on every request.

| Action | Member | Admin |
|---|---|---|
| Create a list | ✅ | ✅ |
| See a list | ✅ if shared with them or created by them | ✅ all lists |
| Manage members / budget / archive / delete a list | ✅ own lists only | ✅ any list |
| Add, edit, tick, delete items on a visible list | ✅ | ✅ |
| Remove a family member | ❌ | ✅ (not themselves) |
| Transfer admin role | ❌ | ✅ |
| Rename family | ❌ | ✅ |
| Set family monthly budget | ❌ | ✅ |
| Change family currency | ✅ | ✅ |
| Leave the family | ✅ | ✅ |
| Analytics, activity, AI, receipts | ✅ | ✅ |

---

## 7. Error Handling Flows

### 7.1 API errors

```mermaid
flowchart LR
    A[API call] --> B{Response}
    B -- 2xx --> C[State updated]
    B -- 401 --> D[Clear user → /login]
    B -- 403 / 404 / 400 --> E[Toast with server message]
    B -- 429 --> F[Toast: wait / try tomorrow]
    B -- 5xx --> G[Toast; optimistic changes undone]
    B -- offline --> H[Toast; refresh when back online]
```

### 7.2 Auth failures
| Failure | Surface |
|---|---|
| Wrong email/password | Toast "Incorrect email or password." |
| Email already registered (sign-up) | Toast suggesting log in instead |
| Password < 8 characters | Toast before any request is sent |
| Rate-limited | Toast "Too many attempts…" |
| Google cancelled / not linked / failed | Toast on `/login` (see §2.3) |
| Google not configured | Button hidden |
| Reset link expired / used | "This link doesn't work" card with "Request a new link" |
| Session expired mid-use | Back to `/login` |

### 7.3 Receipt failures
| Outcome | UI |
|---|---|
| Not a receipt | "Not a receipt" state with retake |
| Too large (413) | "These photos are too large to send. Try fewer pages or retake them a bit further away." |
| More than 8 pages | Extra photos refused with a toast |
| Rate limit (429) | Toast asking to wait |
| AI unavailable (503) | "Temporarily unavailable" message |
| History save fails after items added | Warning toast; items remain on the list |

### 7.4 AI failures
| Outcome | UI |
|---|---|
| 503 (not configured / no credit) | "AI features are temporarily unavailable. Please try again later." |
| 429 (family daily limit) | "Your family has used today's AI requests. Please try again tomorrow." |
| 429 (provider busy) | "The AI service is busy. Please try again in a minute." |
| 502 (timeout / bad answer) | "Please try again" message; quota refunded |

### 7.5 Form validation
- Login / sign-up: empty fields → toast; password < 8 → toast.
- Reset password: < 8 characters or mismatch → toast; Save disabled until both fields are filled.
- Family join: button disabled until 6 characters.
- Family create / list create: empty name disables submit; list name max 80 characters.
- Item add: empty name ignored.

---

## 8. Empty States

| Screen | Trigger | UI |
|---|---|---|
| Lists home (loading) | lists not loaded yet | Grey placeholder cards |
| Lists home | no active lists | "No lists yet" with a create button |
| List detail | no items | "No items in this list" message |
| Analytics | no spending yet | "No spending data yet" |
| Receipt history | no receipts | "No receipts yet" |
| Family members | only the current user | User shown with the invite code / link / QR |
| AI cards before first run | no data yet | Prompt to generate insights |
| Buy again | nothing due | Hidden |

---

## 9. Edge Cases

| Case | Handling |
|---|---|
| Two members edit the same list | Each change is saved; others see it on their next poll (≈5 s). |
| Item deleted while someone ticks it | The toggle returns 404; the tap is undone with a toast. |
| Admin tries to remove themselves | Not offered in the UI; they use Leave family instead. |
| Last admin leaves | Longest-standing member becomes admin. |
| Last member leaves | Family and its data are deleted. |
| Member who created lists leaves or is removed | Their lists pass to an admin; private lists stay private. |
| Invite code typed in lowercase | Upper-cased before lookup. |
| Invite link opened by someone already in that family | Joining again is harmless: their role is kept and that family becomes active. |
| Too many join attempts | `POST /family/join` is limited to 10 tries per user per 10 minutes. |
| User switches family | Data for the old family is cleared and the new family is loaded. |
| Password reset on one device | Other devices' sessions are revoked; their next request gets 401 → login. |
| List opened by URL without access | Server returns 403/404; the app goes back to `/lists`. |
| Tab in background | Polling stops; it refreshes as soon as the tab is visible again. |
| New app version deployed | The service worker updates and the next load uses the new version. |
| User pinches or double-taps the page on a phone/tablet | Nothing happens; the page does not zoom (receipt photo viewer excepted). Larger text comes from the phone's system font size. |
| User taps into a text field on iPhone | The page does not zoom in. |
| OpenAI unavailable | AI and receipt reading show "temporarily unavailable"; cached AI answers still show. |

---

## 10. Live Updates (polling)

```mermaid
sequenceDiagram
    participant A as Browser A
    participant API as /api
    participant B as Browser B (same list open)
    A->>API: PUT /items/:id/toggle
    API-->>A: saved item
    loop every ~5 s while the tab is visible
        B->>API: GET /items/:listId
        API-->>B: current items
    end
    Note over B: also refreshes on focus, on becoming visible, and when back online
```

| What | Interval |
|---|---|
| Open list (items) | ~5 s |
| Lists overview | 15 s |
| Family (members, roles) | 60 s |

Implemented in `src/app/lib/useRealtimeSync.ts` (`usePolling`). Polling pauses while the tab is hidden.

---

## 11. Theming Flow

1. On sign-in the theme comes from the user's profile (`theme_preference`), defaulting to System.
2. Resolved theme = light or dark from the preference and `prefers-color-scheme`.
3. `<html>` gets the `.dark` class; a 300 ms transition smooths the switch.
4. Changing the theme in Settings applies at once and is saved to the profile.

---

## 12. Onboarding Tutorial

```mermaid
flowchart LR
    A[First /lists visit] --> B{Onboarding completed in this browser?}
    B -- no --> C[5-step carousel]
    C --> D[Welcome → Quick Add → Voice → Gestures → Family sharing → Budget]
    D --> E[Mark complete]
    B -- yes --> F[Skip]
```

---

## 13. Diagram Index

- §1 — Top-level user journey.
- §2.3 — Google sign-in sequence.
- §2.4 — Forgot / reset password flow.
- §3.1 — Route map (text tree).
- §3.3 — Shell layout (phone vs desktop).
- §4.1 — Family setup.
- §4.2 — Invite link flow.
- §4.3 — Lists home.
- §4.4 — List detail actions.
- §4.5 — Add item sequence.
- §4.6 — Toggle purchased (with undo).
- §4.7 — Receipt scan.
- §4.8 — Receipt history and re-add.
- §4.9 — Voice input.
- §4.10 — AI request with cache and quota.
- §4.11 — Analytics.
- §4.13 — Settings and family management.
- §4.14 — Leave family.
- §7.1 — API error handling.
- §10 — Live updates (polling).
- §12 — Onboarding.
