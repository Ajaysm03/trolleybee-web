# TrolleyBee — Project Documentation

This folder documents **TrolleyBee**, a multilingual, family-oriented grocery app: a React web app with its own API on Vercel. On phones and tablets it is installed as a PWA ("Add to Home Screen"); there is no separate native app.

**Docs version:** 2.1 · **Last updated:** December 2026

> **Update status:** all documents in this folder were updated to version 2.0 in December 2026 and describe the Vercel + Neon + Better Auth web app (v2.0 moved the app from Supabase to Vercel + Neon).
>
> **v2.1 (2 Dec 2026):** the Flutter app was dropped; TrolleyBee is web/PWA only. Page zoom is locked on phones and tablets, and receipt photos open in a zoomable full-screen viewer.

---

## Table of Contents

| # | Document | Audience | What it covers |
|---|---|---|---|
| 1 | [01-PRD.md](./01-PRD.md) | Product, exec, design | What we're building and why: features, roles, requirements, business rules, known gaps. |
| 2 | [02-TRD.md](./02-TRD.md) | Engineering | How it's built: architecture, stacks, auth, state, deployment, security, tech debt. |
| 3 | [03-Application-Flow.md](./03-Application-Flow.md) | Engineering, QA, design | Screen-by-screen flows: auth, invites, navigation, lists, receipts, AI, settings, errors, edge cases (Mermaid diagrams). |
| 4 | [04-Design-System.md](./04-Design-System.md) | Design, frontend | Typography, colours (light & dark), spacing, components, animation, accessibility. |
| 5 | [05-Backend-Schema.md](./05-Backend-Schema.md) | Backend engineering | Data model, API endpoints, validation, authorization. |
| 6 | [06-Implementation-Plan.md](./06-Implementation-Plan.md) | Eng leads, PM | What's done, what's pending, phases, priorities, risks. |
| 7 | [07-Future-Roadmap.md](./07-Future-Roadmap.md) | Product, exec | Short / mid / long-term improvements, AI ideas, monetisation, open questions. |
| — | [../DEPLOYMENT.md](../DEPLOYMENT.md) | Engineering, ops | **Setup and deployment guide:** Vercel, Neon, Better Auth, environment variables, migrations. |

---

## Current architecture at a glance

| Part | What we use |
|---|---|
| Production URL | https://trolleybee-web.vercel.app |
| Hosting | Vercel project `trolleybee-web`: static Vite build + one Vercel Function (`api/index.ts`, Node 22, Singapore region) running a Hono API at `/api/*` (`server/app.ts`). |
| Database | Neon Postgres (Singapore). Schema in `server/schema.sql`; migrate with `npm run db:migrate`. |
| Sign-in | Better Auth (`server/auth.ts`): email/password (min 8 characters), Google, password reset by email (Resend). Session in an http-only cookie. |
| Authorization | Every non-public route uses the session user and checks family membership / admin / list access (`server/lib/access.ts`). Roles are per family; users can be in several families. |
| Live updates | Polling while the tab is visible (≈5 s open list, 15 s lists, 60 s family). |
| AI | OpenAI, called only from the server (`server/lib/openai.ts`); 50 calls per family per day; results cached. |
| Code & CI | Private GitHub repo; CI runs typecheck, unit tests and build. Push to `main` deploys to production. |
| Phones & tablets | The same web app installed as a PWA; responsive layout (phones first, then tablets and desktop). Page zoom is locked except in the receipt photo viewer. |

Known gaps: AI unavailable until OpenAI billing is added; reset emails need Resend configured; nutrition badge blocked by CORS; no push notifications. See PRD §12.3.

---

## Quick links

- **Web app source:** `../src/` (entry: `../index.html` → `../src/main.tsx`)
- **API source:** `../server/` (routes in `../server/routes/`), Vercel entry `../api/index.ts`
- **Database schema:** `../server/schema.sql`
- **Environment variables:** `../.env.example`
- **Setup / deployment:** `../DEPLOYMENT.md`

## Status legend used across docs

- ✅ **Implemented** — built and tested.
- ⚠️ **Partial** — works with limitations, or built but currently unavailable.
- 🚧 **Stubbed** — placeholder UI; logic missing.
- ❌ **Not started** — planned but no code yet.

## Conventions

- Times are ISO 8601 (stored in UTC).
- Money is stored as numbers in the family's currency (INR, USD, EUR, AED or SGD). An item's `price` is the **line total** for its whole quantity.
- App record IDs (families, lists, items, receipts) are UUIDs; user IDs are text IDs issued by Better Auth.
- Invite codes are 6 characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (no I, O, 0, 1). Invite links look like `https://trolleybee-web.vercel.app/join?code=XXXXXX`.
- API paths in these docs are relative to `/api` on the app's own domain, e.g. `https://trolleybee-web.vercel.app/api/me`.

## Contributing to these docs

When you ship a feature, update:
1. The status table in `06-Implementation-Plan.md`.
2. The relevant feature / FR section in `01-PRD.md` (if product behaviour changes).
3. The relevant flow in `03-Application-Flow.md`.
4. New endpoints / fields in `05-Backend-Schema.md`.
5. New UI patterns in `04-Design-System.md`.
6. Setup or environment changes in `../DEPLOYMENT.md`.

When you discover technical debt, add it to:
- The known tech debt section of `02-TRD.md`.
- The pending modules / risks sections of `06-Implementation-Plan.md`.
- PRD §12.3 if users will notice it.
