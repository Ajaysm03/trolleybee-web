/**
 * Builds the `User` object the web app expects (see src/app/lib/types.ts).
 */
import { query, queryOne } from '../db.js';
import { ensureProfile } from '../auth.js';

export type AppUser = {
  id: string;
  name: string;
  email: string;
  avatar: string | null;
  language: string;
  theme_preference: 'light' | 'dark' | 'system';
  family_group_id: string | null;
  family_group_ids: string[];
  role: 'admin' | 'member';
  created_at: string;
};

export async function buildUserPayload(userId: string): Promise<AppUser> {
  await ensureProfile(userId);
  const row = await queryOne(
    `SELECT u.id, u.name, u.email, u.image, u."createdAt" AS created_at,
            p.language, p.theme_preference, p.avatar, p.active_family_id
       FROM "user" u JOIN profiles p ON p.user_id = u.id
      WHERE u.id = $1`,
    [userId],
  );
  if (!row) throw new Error('User not found');

  const memberships = await query<{ family_id: string; role: 'admin' | 'member' }>(
    `SELECT family_id, role FROM family_members WHERE user_id = $1 ORDER BY joined_at`,
    [userId],
  );

  // If the active family is gone (left / removed / deleted), fall back to another one.
  let active: string | null = row.active_family_id;
  if (!active || !memberships.some((m) => m.family_id === active)) {
    active = memberships[0]?.family_id ?? null;
    await query(`UPDATE profiles SET active_family_id = $2 WHERE user_id = $1`, [userId, active]);
  }
  const role = memberships.find((m) => m.family_id === active)?.role ?? 'admin';

  await query(`UPDATE profiles SET last_active_at = now() WHERE user_id = $1`, [userId]);

  return {
    id: row.id,
    name: row.name || row.email?.split('@')[0] || 'User',
    email: row.email,
    avatar: row.avatar || row.image || null,
    language: row.language,
    theme_preference: row.theme_preference,
    family_group_id: active,
    family_group_ids: memberships.map((m) => m.family_id),
    role,
    created_at: new Date(row.created_at).toISOString(),
  };
}
