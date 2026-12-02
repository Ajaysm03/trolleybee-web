# TrolleyBee — Project Documentation

This folder contains complete professional documentation for **TrolleyBee**, a multilingual, family-oriented grocery management app with a React web client, a Flutter Android client, and a Supabase Edge Function backend.

All documents reflect the **actual state of the code** as of May 2026. Where features are not yet implemented, that is explicitly called out — nothing is assumed.

---

## Table of Contents

| # | Document | Audience | What it covers |
|---|---|---|---|
| 1 | [01-PRD.md](./01-PRD.md) | Product, exec, design | What we're building and why — overview, problem, goals, personas, user roles, features, FR/NFR, user stories, business rules, success metrics. |
| 2 | [02-TRD.md](./02-TRD.md) | Engineering | How we're building it — system architecture, frontend & backend stacks, auth flow, state management, deployment, security, performance, scalability, env setup, known tech debt. |
| 3 | [03-Application-Flow.md](./03-Application-Flow.md) | Engineering, QA, design | User journeys & screen flows — auth, navigation, every module's CRUD path, error handling, empty states, edge cases. Mermaid diagrams included. |
| 4 | [04-Design-System.md](./04-Design-System.md) | Design, frontend | Visual & interaction language — typography, full color palette (light & dark), spacing, radii, component inventory, button/form/card patterns, animation, accessibility, dark/light mode handling, microcopy tone. |
| 5 | [05-Backend-Schema.md](./05-Backend-Schema.md) | Backend engineering | Backend reference — KV store namespace map, ER diagram, every API endpoint with request/response, validation, authorization model, middleware, caching, storage. |
| 6 | [06-Implementation-Plan.md](./06-Implementation-Plan.md) | Eng leads, PM | What's done, what's pending, and how to sequence the rest — status matrix, phase plan (6 phases), priority matrix, technical dependencies, risks, team roles. |
| 7 | [07-Future-Roadmap.md](./07-Future-Roadmap.md) | Product, exec | Where we want to go — short / mid / long-term improvements, AI opportunities, UX enhancements, performance, security, infrastructure, monetization, open questions, 2-year vision. |

---

## Quick links

- **Web app source:** `../src/`
- **Flutter app source:** `../Flutter/lib/`
- **Backend source:** `../supabase/functions/server/`
- **Web entry point:** `../index.html` → `../src/main.tsx`
- **Flutter entry point:** `../Flutter/lib/main.dart`
- **Backend deploy target:** Supabase Edge Function `make-server-22eacafe`
- **Latest APK:** `../TrolleyBee-1.0.0.apk`

## Status legend used across docs

- ✅ **Production-ready** — implemented and tested manually.
- ⚠️ **Partial** — wired up but the UI / edge cases are incomplete.
- 🚧 **Stubbed** — placeholder UI; logic missing.
- ❌ **Not started** — planned but no code yet.

## Conventions

- All times are in ISO 8601.
- All money values are integers or floats in **₹ INR** (currency is currently hardcoded; multi-currency support is in the roadmap).
- All IDs are 16-char lowercase hex slices of `crypto.randomUUID()` (server-generated).
- All invite codes are 6 chars from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (no I, O, 0, 1).
- All API paths in this folder are relative to the Edge Function base URL:
  `https://vficvkicmazigttbwjir.supabase.co/functions/v1/make-server-22eacafe`

## Contributing to these docs

When you ship a feature, update:
1. The status table in `06-Implementation-Plan.md`.
2. The relevant FR section in `01-PRD.md` (if it changes product behavior).
3. The relevant flow diagram in `03-Application-Flow.md`.
4. New endpoints/fields in `05-Backend-Schema.md`.
5. New UI patterns in `04-Design-System.md`.

When you discover technical debt, add it to:
- §17 of `02-TRD.md` (known tech debt).
- §3.2 / §7 of `06-Implementation-Plan.md` (pending modules / risks).
