/**
 * Scheduled jobs. Vercel Cron calls GET /api/cron/daily once a day (see the
 * "crons" entry in vercel.json) with `Authorization: Bearer <CRON_SECRET>`.
 *
 * Mounted before the session middleware in server/app.ts, so it is protected
 * by CRON_SECRET instead of a signed-in user.
 */
import { timingSafeEqual } from 'node:crypto';
import { Hono } from 'hono';
import type { AppEnv } from '../lib/http.js';
import { anonymizeAllExpiredFormerMembers, promoteSuccessorsForInactiveAdmins } from '../lib/maintenance.js';

export const cronRoutes = new Hono<AppEnv>();

function isAuthorized(header: string | undefined, secret: string): boolean {
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header ?? '');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

// GET /cron/daily → { promoted, anonymized }
cronRoutes.get('/cron/daily', async (c) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) return c.json({ error: 'CRON_SECRET is not configured' }, 503);
  if (!isAuthorized(c.req.header('authorization'), secret)) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  const promoted = await promoteSuccessorsForInactiveAdmins();
  const anonymized = await anonymizeAllExpiredFormerMembers();
  console.log(`[cron] daily: promoted ${promoted} admin(s), anonymized ${anonymized} former member(s)`);
  return c.json({ promoted, anonymized });
});
