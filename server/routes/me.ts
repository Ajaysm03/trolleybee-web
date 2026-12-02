/**
 * The signed-in user's own profile. These replace the old /user/:userId routes:
 * the user is always taken from the session, so nobody can edit someone else.
 */
import { Hono } from 'hono';
import { query } from '../db.js';
import { requireFamilyMember } from '../lib/access.js';
import { HttpError, readJson, type AppEnv } from '../lib/http.js';
import { buildUserPayload } from '../lib/users.js';

export const meRoutes = new Hono<AppEnv>();

const LANGUAGES = ['en', 'ml', 'ta', 'te', 'kn', 'hi'];
const THEMES = ['light', 'dark', 'system'];

// GET /api/me — the current user's profile (replaces POST /user/ensure)
meRoutes.get('/me', async (c) => {
  return c.json(await buildUserPayload(c.get('user').id));
});

// PUT /api/me — update name, language or theme. Other fields are ignored.
meRoutes.put('/me', async (c) => {
  const userId = c.get('user').id;
  const body = await readJson<{ name?: string; language?: string; theme_preference?: string }>(c);

  if (body.name !== undefined) {
    const name = String(body.name).trim();
    if (!name || name.length > 80) throw new HttpError(400, 'Name must be 1–80 characters');
    await query(`UPDATE "user" SET name = $2, "updatedAt" = now() WHERE id = $1`, [userId, name]);
  }
  if (body.language !== undefined) {
    if (!LANGUAGES.includes(body.language)) throw new HttpError(400, 'Unsupported language');
    await query(`UPDATE profiles SET language = $2 WHERE user_id = $1`, [userId, body.language]);
  }
  if (body.theme_preference !== undefined) {
    if (!THEMES.includes(body.theme_preference)) throw new HttpError(400, 'Unsupported theme');
    await query(`UPDATE profiles SET theme_preference = $2 WHERE user_id = $1`, [userId, body.theme_preference]);
  }
  return c.json(await buildUserPayload(userId));
});

// PUT /api/me/active-family — switch which family the app shows
meRoutes.put('/me/active-family', async (c) => {
  const userId = c.get('user').id;
  const { familyGroupId } = await readJson<{ familyGroupId?: string }>(c);
  await requireFamilyMember(userId, familyGroupId);
  await query(`UPDATE profiles SET active_family_id = $2 WHERE user_id = $1`, [userId, familyGroupId]);
  return c.json(await buildUserPayload(userId));
});

// POST /api/me/avatar — { imageBase64: "data:image/jpeg;base64,..." }
// The app shrinks photos before uploading, so we keep them in the database as
// a small data URL instead of needing a separate file store.
const MAX_AVATAR_CHARS = 400_000; // ~300 KB image

meRoutes.post('/me/avatar', async (c) => {
  const userId = c.get('user').id;
  const { imageBase64 } = await readJson<{ imageBase64?: string }>(c);
  if (!imageBase64 || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(imageBase64)) {
    throw new HttpError(400, 'Please upload a JPEG, PNG or WebP image');
  }
  if (imageBase64.length > MAX_AVATAR_CHARS) throw new HttpError(413, 'Image is too large');
  await query(`UPDATE profiles SET avatar = $2 WHERE user_id = $1`, [userId, imageBase64]);
  return c.json(await buildUserPayload(userId));
});

// DELETE /api/me/avatar — go back to the Google photo (or initials)
meRoutes.delete('/me/avatar', async (c) => {
  const userId = c.get('user').id;
  await query(`UPDATE profiles SET avatar = NULL WHERE user_id = $1`, [userId]);
  return c.json(await buildUserPayload(userId));
});
