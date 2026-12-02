# Deploying TrolleyBee (web)

TrolleyBee's web app runs entirely on **Vercel**:

| Part | What it is | Where it lives |
|---|---|---|
| Website | React app built by Vite | Vercel (static files) |
| API | `server/` — Hono app, served at `/api/*` | Vercel Function (`api/index.ts`) |
| Database | Postgres | **Neon**, added through the Vercel Marketplace (billed in Vercel) |
| Sign-in | Better Auth (email + password, Google, password reset) | Inside the API; users stored in Neon |
| Emails | Password-reset emails | Resend (optional) |
| AI | Receipt scanning, coach, insights | OpenAI API, called only from the server |

Nothing uses Supabase any more.

---

## Part 1 — Put the code on GitHub

The repository is **`trolleybee-web`** (private) under your GitHub account. It holds only
the web app: the `Flutter/`, `Documents/` and `Android app screenshots/` folders are
excluded by `.gitignore` and stay on your computer.

### First time (already done for you by Claude)

```bash
cd "/Users/ajaysm/Documents/Claude Applications/TrolleyBee"
gh repo create trolleybee-web --private --source . --remote origin --push
```

### Every time you change something

```bash
git add -A
git commit -m "Describe what you changed"
git push
```

Each push to `main` runs the checks in `.github/workflows/ci.yml` (type-check, tests,
build) and — once Vercel is connected to GitHub — deploys automatically.

Never commit `.env.local` (it holds your secrets). It is already ignored.

---

## Part 2 — Set up Vercel

You need: a Vercel account (free Hobby plan is fine to start), and an OpenAI API key for
the AI features.

### Step 1 — Log in to the Vercel CLI (once, in your own terminal)

```bash
cd "/Users/ajaysm/Documents/Claude Applications/TrolleyBee"
npx vercel@65.16.0 login
```

A browser window opens; approve the login.

### Step 2 — Create and link the Vercel project

```bash
npx vercel@65.16.0 link --yes --project trolleybee-web
```

This creates the project and a hidden `.vercel/` folder (ignored by git).

### Step 3 — Connect GitHub (automatic deploys)

1. Open <https://vercel.com/dashboard> → **trolleybee-web** → **Settings** → **Git**.
2. Click **Connect Git Repository** → **GitHub** → choose **trolleybee-web**.
   If it isn't listed, click **Adjust GitHub App Permissions** and give Vercel access to it.

From now on: push to `main` → production deploy; push another branch / open a PR → a
preview deploy with its own URL.

### Step 4 — Add the Neon database

1. In the project, open the **Storage** tab → **Create Database** (or **Browse Marketplace**)
   → choose **Neon** (Serverless Postgres) → **Continue**.
2. Pick the region closest to your users (e.g. *Singapore* / `aws-ap-southeast-1` for India)
   and the free plan → **Create**.
3. On the next screen, connect it to **trolleybee-web** for **all environments**
   (Development, Preview, Production). Leave the variable prefix empty.

Vercel now adds `DATABASE_URL` (and a few other `PG…`/`POSTGRES_…` variables) to the project.

### Step 5 — Add the other environment variables

Project → **Settings** → **Environment Variables**. Add each for **Production** and **Preview**:

| Name | Value |
|---|---|
| `BETTER_AUTH_SECRET` | A long random string. Create one in Terminal: `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | Your production address, e.g. `https://trolleybee-web.vercel.app` |
| `OPENAI_API_KEY` | From <https://platform.openai.com/api-keys> |
| `RESEND_API_KEY` | *(optional, for reset emails)* — see Step 8 |
| `EMAIL_FROM` | *(optional)* e.g. `TrolleyBee <noreply@yourdomain.com>` |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | *(optional)* — see Step 7 |
| `APP_DOMAIN` | *(optional)* your own domain, e.g. `trolleybee.app` |
| `VITE_POSTHOG_KEY` | *(optional)* PostHog analytics key |

Or from the terminal (it asks for the value):

```bash
npx vercel@65.16.0 env add BETTER_AUTH_SECRET production
```

### Step 6 — Create the database tables and deploy

```bash
# Copy the cloud variables (including DATABASE_URL) into .env.local
npx vercel@65.16.0 env pull .env.local --environment=production

# Create all tables in Neon (safe to run again after updates)
npm run db:migrate

# Deploy to production
npx vercel@65.16.0 deploy --prod
```

Open the URL it prints. Check `https://<your-app>/api/health` shows `{"status":"ok"}`, then
sign up.

> `env pull` overwrites `.env.local`. After this, `npm run dev` on your computer uses the
> **real** Neon database. If you'd rather keep a separate database for development, create
> a Neon *branch* (Neon dashboard → Branches) and put its connection string in
> `.env.local` instead.

### Step 7 — Google sign-in (optional)

1. Go to <https://console.cloud.google.com/apis/credentials> (create a project if asked).
2. **OAuth consent screen**: User type *External*, app name *TrolleyBee*, your email. Add
   scopes `email`, `profile`, `openid`. While in *Testing*, add your Google account under
   *Test users*; click **Publish app** when ready for everyone.
3. **Credentials** → **Create credentials** → **OAuth client ID** → *Web application*.
   - **Authorised JavaScript origins**: `https://trolleybee-web.vercel.app` and `http://localhost:5173`
   - **Authorised redirect URIs**:
     `https://trolleybee-web.vercel.app/api/auth/callback/google` and
     `http://localhost:5173/api/auth/callback/google`
   - (Add your own domain too if you use one.)
4. Copy the client ID and secret into `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` on Vercel
   (and in `.env.local` for local testing), then redeploy. The **Continue with Google**
   button appears automatically once both are set.

Google sign-in does not work on random preview URLs (Google needs exact addresses); use
email sign-in there.

### Step 8 — Password-reset emails (optional but recommended)

1. Create a free account at <https://resend.com> → **API Keys** → create a key →
   put it in `RESEND_API_KEY`.
2. Until you verify a domain, Resend only delivers to your own email address (sender
   `onboarding@resend.dev`). To email everyone: Resend → **Domains** → add your domain, add
   the DNS records it shows, then set `EMAIL_FROM` to an address on that domain.

Without `RESEND_API_KEY`, the reset link is written to the Vercel function log
(Project → **Logs**) instead of being emailed.

### Step 9 — Your own domain (optional)

Project → **Settings** → **Domains** → add it and follow the DNS instructions. Then set
`APP_DOMAIN` (e.g. `trolleybee.app`) and change `BETTER_AUTH_URL` to `https://trolleybee.app`,
add the domain to Google's origins/redirects, and redeploy.

---

## Running it on your computer

```bash
npm install
cp .env.example .env.local     # then fill in DATABASE_URL and BETTER_AUTH_SECRET at least
npm run db:migrate
npm run dev                    # http://localhost:5173 — the API runs at /api in the same server
```

Other commands:

```bash
npm run typecheck   # TypeScript checks
npm test            # unit tests
npm run build       # production build into dist/
```

---

## How things fit together (for later changes)

- `server/schema.sql` — every TrolleyBee table. Add new columns here with
  `ALTER TABLE … ADD COLUMN IF NOT EXISTS …`, then run `npm run db:migrate`.
- `server/auth.ts` — sign-in settings.
- `server/routes/*.ts` — API endpoints. Every route checks family/list access with
  `server/lib/access.ts`, using the signed-in user from the session cookie.
- `src/app/lib/api.ts` — how the website calls the API.
- Live updates: the website re-checks the open list every 5 seconds (lists every 15 s,
  family every 60 s) while the tab is visible — see `src/app/lib/useRealtimeSync.ts`.
- Prices: an item's `price` is the **total for that line** (what the receipt says), never a
  per-unit price.
- Region: the API runs in Singapore (`"regions": ["sin1"]` in `vercel.json`) because the Neon
  database is in Singapore. Keep them in the same region — otherwise every request waits on
  cross-ocean database calls (it was ~3 s per request before this was set).
- App updates: the service worker activates new versions immediately and the page reloads once
  (`registerSW` in `src/main.tsx`, `skipWaiting`/`clientsClaim` in `vite.config.ts`).

## Daily maintenance job (Vercel Cron)

`vercel.json` has a `crons` entry that calls `GET /api/cron/daily` once a day at 21:00 UTC
(about 02:30 IST; the Hobby plan allows one run per day). The code is in
`server/routes/cron.ts` and `server/lib/maintenance.ts`. It:

- **Promotes a new admin when a family's admins have gone quiet.** If every admin of a family
  has not opened the app for 240 days (`profiles.last_active_at`), and at least one member
  has, the active member who joined the family first is made an admin as well. The inactive
  admins keep their role. Families where nobody is active are left alone.
- **Anonymises former members** who left more than 180 days ago (their name on old items and
  activity becomes "Former member"), across all families. This also happens whenever someone
  leaves or is removed; the job just makes sure it happens even when nobody does.

It returns `{ "promoted": n, "anonymized": n }` and logs a one-line summary (see the Vercel
function logs).

**`CRON_SECRET` must be set** in Vercel → Settings → Environment Variables (Production) — a long
random string, e.g. `openssl rand -hex 32` (Claude will set it). Vercel Cron sends it
automatically as `Authorization: Bearer <CRON_SECRET>`; any other caller gets 401. If it is
not set, the endpoint answers 503 and does nothing. Redeploy after adding it.

## Not done yet

- The **Flutter app** still points at the old Supabase backend and will not work until it
  is updated to use this API (`/api/...` with Better Auth sign-in).
