# TrolleyBee — web app

Family grocery lists with receipt scanning, spending analytics and AI tips, in six
languages (English, Malayalam, Hindi, Tamil, Telugu, Kannada).

Original design: <https://www.figma.com/design/X8bPdY6GPZdNJ76l8Vwfba/TrolleyBee-Grocery-Management-App>

## Stack

- **Website:** React 18 + Vite + Tailwind (`src/`)
- **API:** Hono running as a Vercel Function at `/api/*` (`server/`, entry `api/index.ts`)
- **Database:** Neon Postgres (`server/schema.sql`)
- **Sign-in:** Better Auth — email/password, Google, password reset (`server/auth.ts`)
- **Hosting:** Vercel

## Quick start

```bash
npm install
cp .env.example .env.local   # fill in DATABASE_URL and BETTER_AUTH_SECRET
npm run db:migrate
npm run dev                  # http://localhost:5173
```

Full setup and deployment instructions: **[DEPLOYMENT.md](DEPLOYMENT.md)**.
