/**
 * TrolleyBee API (runs as a Vercel Function at /api/*, and inside the Vite dev
 * server locally).
 *
 * Route files live in server/routes/. Every route except /api/health,
 * /api/config and /api/auth/* requires a signed-in user; the user is taken
 * from the Better Auth session cookie and is available as c.get('user').
 */
import { Hono } from 'hono';
import { auth, isGoogleConfigured } from './auth.js';
import { HttpError, type AppEnv } from './lib/http.js';
import { meRoutes } from './routes/me.js';
import { familyRoutes } from './routes/family.js';
import { listRoutes } from './routes/lists.js';
import { itemRoutes } from './routes/items.js';
import { insightRoutes } from './routes/insights.js';
import { receiptRoutes } from './routes/receipts.js';
import { aiRoutes } from './routes/ai.js';
import { cronRoutes } from './routes/cron.js';

export const app = new Hono<AppEnv>().basePath('/api');

// ── Errors → { error: "message" } ──────────────────────────────────────────
app.onError((err, c) => {
  if (err instanceof HttpError) return c.json({ error: err.message }, err.status);
  console.error(`[api] ${c.req.method} ${c.req.path} failed:`, err);
  return c.json({ error: 'Something went wrong on our side. Please try again.' }, 500);
});
app.notFound((c) => c.json({ error: 'Not found' }, 404));

// ── Public routes ──────────────────────────────────────────────────────────
app.get('/health', (c) => c.json({ status: 'ok' }));
app.get('/config', (c) => c.json({ googleEnabled: isGoogleConfigured }));

// Better Auth handles sign-up, sign-in, Google, sign-out and password reset.
app.on(['GET', 'POST'], '/auth/*', (c) => auth.handler(c.req.raw));

// Daily Vercel Cron job — protected by CRON_SECRET, not a user session.
app.route('/', cronRoutes);

// ── Everything below needs a signed-in user ─────────────────────────────────
app.use('*', async (c, next) => {
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session?.user) return c.json({ error: 'Please sign in again' }, 401);
  c.set('user', {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    image: session.user.image ?? null,
  });
  await next();
});

app.route('/', meRoutes);
app.route('/', familyRoutes);
app.route('/', listRoutes);
app.route('/', itemRoutes);
app.route('/', insightRoutes);
app.route('/', receiptRoutes);
app.route('/', aiRoutes);
