/**
 * Family groups: create, join with an invite code, view, rename, members,
 * leaving, admin transfer and the family's monthly budget goal.
 *
 * Roles are stored per family in family_members.role. The caller is always
 * c.get('user') — ids sent in request bodies are ignored.
 */
import { randomInt } from 'node:crypto';
import { Hono } from 'hono';
import { query, queryOne, transaction } from '../db.js';
import { ensureProfile } from '../auth.js';
import { isUuid, requireFamilyAdmin, requireFamilyMember } from '../lib/access.js';
import { HttpError, rateLimit, readJson, type AppEnv } from '../lib/http.js';
import { buildUserPayload } from '../lib/users.js';

export const familyRoutes = new Hono<AppEnv>();

const CURRENCIES = ['INR', 'USD', 'EUR', 'AED', 'SGD'];
const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const FORMER_MEMBER_TTL_DAYS = 180;
const MAX_BUDGET = 9_999_999_999; // fits numeric(12,2)

// ── Helpers ─────────────────────────────────────────────────────────────────

function generateInviteCode(): string {
  let code = '';
  for (let i = 0; i < 6; i++) code += INVITE_ALPHABET[randomInt(INVITE_ALPHABET.length)];
  return code;
}

function cleanFamilyName(raw: unknown): string {
  const name = typeof raw === 'string' ? raw.trim() : '';
  if (!name || name.length > 60) throw new HttpError(400, 'Family name must be 1–60 characters');
  return name;
}

/** The family object the app expects. */
async function loadFamily(familyId: string) {
  const family = await queryOne(
    `SELECT id, name, invite_code, currency, created_by, created_at FROM families WHERE id = $1`,
    [familyId],
  );
  if (!family) throw new HttpError(404, 'Family not found');
  return family;
}

/**
 * Current members in the app's `User` shape. `role` is the role in THIS family.
 * (We don't use buildUserPayload here: it updates the profile of the user it
 * loads, which must only happen for the caller.)
 */
async function loadMembers(familyId: string) {
  const rows = await query(
    `SELECT u.id, u.name, u.email, u.image, u."createdAt" AS created_at,
            p.avatar, p.language, p.theme_preference, p.last_active_at,
            fm.role, fm.joined_at
       FROM family_members fm
       JOIN "user" u ON u.id = fm.user_id
       LEFT JOIN profiles p ON p.user_id = fm.user_id
      WHERE fm.family_id = $1
      ORDER BY fm.joined_at`,
    [familyId],
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name || r.email?.split('@')[0] || 'User',
    email: r.email,
    avatar: r.avatar || r.image || null,
    language: r.language ?? 'en',
    theme_preference: r.theme_preference ?? 'system',
    family_group_id: familyId,
    role: r.role,
    joined_at: r.joined_at,
    last_active_at: r.last_active_at ?? null,
    created_at: r.created_at,
  }));
}

/**
 * Former members keyed by user id, as the old server returned them.
 * Entries older than the TTL are shown anonymised even if the stored row has
 * not been anonymised yet (that happens on the next leave/remove).
 */
async function loadFormerMembers(familyId: string) {
  const rows = await query(
    `SELECT user_id, name, email, avatar, left_at, anonymized,
            (left_at < now() - make_interval(days => $2)) AS expired
       FROM former_members WHERE family_id = $1`,
    [familyId, FORMER_MEMBER_TTL_DAYS],
  );
  const out: Record<string, { name: string; email: string; avatar: string | null; removedAt: string; left_at: string; anonymized: boolean }> = {};
  for (const r of rows) {
    const anon = r.anonymized || r.expired;
    const leftAt = new Date(r.left_at).toISOString();
    out[r.user_id] = {
      name: anon ? 'Former member' : r.name,
      email: anon ? '' : r.email ?? '',
      avatar: anon ? null : r.avatar ?? null,
      removedAt: leftAt,
      left_at: leftAt,
      anonymized: !!anon,
    };
  }
  return out;
}

type Tx = Parameters<Parameters<typeof transaction>[0]>[0];

/**
 * Removes a user from a family (used by both "remove member" and "leave").
 * Records them as a former member, takes them off private lists and hands
 * lists they created to `newOwnerId`.
 */
async function detachMember(tx: Tx, familyId: string, memberId: string, newOwnerId: string | null) {
  await tx.query(
    `INSERT INTO former_members (family_id, user_id, name, email, avatar, left_at, anonymized)
     SELECT $1, u.id, COALESCE(NULLIF(u.name, ''), split_part(u.email, '@', 1), 'Former member'),
            u.email, COALESCE(p.avatar, u.image), now(), false
       FROM "user" u LEFT JOIN profiles p ON p.user_id = u.id
      WHERE u.id = $2
     ON CONFLICT (family_id, user_id) DO UPDATE
       SET name = EXCLUDED.name, email = EXCLUDED.email, avatar = EXCLUDED.avatar,
           left_at = now(), anonymized = false`,
    [familyId, memberId],
  );
  await tx.query(`DELETE FROM family_members WHERE family_id = $1 AND user_id = $2`, [familyId, memberId]);

  // Hand over lists they created.
  if (newOwnerId) {
    await tx.query(
      `UPDATE grocery_lists
          SET created_by = $3,
              created_by_name = (SELECT COALESCE(NULLIF(name, ''), split_part(email, '@', 1)) FROM "user" WHERE id = $3),
              updated_at = now()
        WHERE family_group_id = $1 AND created_by = $2`,
      [familyId, memberId, newOwnerId],
    );
  }
  // Take them off private lists. A private list must not silently become
  // "shared with everyone" because its last member left, so give it to its owner.
  await tx.query(
    `UPDATE grocery_lists
        SET member_ids = CASE
              WHEN cardinality(array_remove(member_ids, $2)) = 0 AND created_by IS NOT NULL THEN ARRAY[created_by]
              ELSE array_remove(member_ids, $2) END,
            updated_at = now()
      WHERE family_group_id = $1 AND $2 = ANY(member_ids)`,
    [familyId, memberId],
  );
  await tx.query(
    `UPDATE profiles SET active_family_id = NULL WHERE user_id = $1 AND active_family_id = $2`,
    [memberId, familyId],
  );
}

/** Anonymises former members who left more than 180 days ago (a few cheap UPDATEs). */
async function anonymizeExpiredFormerMembers(tx: Tx, familyId: string) {
  const expired = await tx.query<{ user_id: string }>(
    `UPDATE former_members
        SET name = 'Former member', email = NULL, avatar = NULL, anonymized = true
      WHERE family_id = $1 AND NOT anonymized AND left_at < now() - make_interval(days => $2)
      RETURNING user_id`,
    [familyId, FORMER_MEMBER_TTL_DAYS],
  );
  if (expired.length === 0) return;
  const ids = expired.map((r) => r.user_id);
  await tx.query(
    `UPDATE grocery_items i SET created_by_name = 'Former member'
       FROM grocery_lists l
      WHERE l.id = i.list_id AND l.family_group_id = $1 AND i.created_by = ANY($2::text[])`,
    [familyId, ids],
  );
  await tx.query(
    `UPDATE grocery_items i SET purchased_by_name = 'Former member'
       FROM grocery_lists l
      WHERE l.id = i.list_id AND l.family_group_id = $1 AND i.purchased_by = ANY($2::text[])`,
    [familyId, ids],
  );
  await tx.query(
    `UPDATE activity SET user_name = 'Former member' WHERE family_group_id = $1 AND user_id = ANY($2::text[])`,
    [familyId, ids],
  );
}

// ── Routes ──────────────────────────────────────────────────────────────────

// POST /family — { name } → { family, members }. The creator becomes admin.
familyRoutes.post('/family', async (c) => {
  const userId = c.get('user').id;
  const body = await readJson<{ name?: unknown }>(c);
  const name = cleanFamilyName(body.name);
  await ensureProfile(userId);

  let familyId: string | null = null;
  for (let attempt = 0; attempt < 5 && !familyId; attempt++) {
    try {
      familyId = await transaction(async (tx) => {
        const fam = await tx.queryOne<{ id: string }>(
          `INSERT INTO families (name, invite_code, created_by) VALUES ($1, $2, $3) RETURNING id`,
          [name, generateInviteCode(), userId],
        );
        await tx.query(
          `INSERT INTO family_members (family_id, user_id, role) VALUES ($1, $2, 'admin')`,
          [fam!.id, userId],
        );
        await tx.query(`UPDATE profiles SET active_family_id = $2 WHERE user_id = $1`, [userId, fam!.id]);
        return fam!.id;
      });
    } catch (err: any) {
      // 23505 = unique violation (invite code clash) → try another code.
      if (err?.code !== '23505') throw err;
    }
  }
  if (!familyId) throw new HttpError(503, 'Could not create the family right now. Please try again.');

  return c.json({ family: await loadFamily(familyId), members: await loadMembers(familyId) });
});

// POST /family/join — { inviteCode } → { family, members }
familyRoutes.post('/family/join', async (c) => {
  const userId = c.get('user').id;
  rateLimit(`family-join:${userId}`, 10, 10 * 60_000);

  const body = await readJson<{ inviteCode?: unknown }>(c);
  const code = typeof body.inviteCode === 'string' ? body.inviteCode.trim().toUpperCase() : '';
  if (!/^[A-Z0-9]{6}$/.test(code)) throw new HttpError(400, 'Invalid invite code');

  const family = await queryOne<{ id: string }>(`SELECT id FROM families WHERE invite_code = $1`, [code]);
  if (!family) throw new HttpError(400, 'Invalid invite code');

  await ensureProfile(userId);
  await transaction(async (tx) => {
    // An existing member re-entering the code keeps their role.
    await tx.query(
      `INSERT INTO family_members (family_id, user_id, role) VALUES ($1, $2, 'member')
       ON CONFLICT (family_id, user_id) DO NOTHING`,
      [family.id, userId],
    );
    await tx.query(`DELETE FROM former_members WHERE family_id = $1 AND user_id = $2`, [family.id, userId]);
    await tx.query(`UPDATE profiles SET active_family_id = $2 WHERE user_id = $1`, [userId, family.id]);
  });

  return c.json({ family: await loadFamily(family.id), members: await loadMembers(family.id) });
});

// GET /family/:familyId → { family, members, formerMembers }
familyRoutes.get('/family/:familyId', async (c) => {
  const familyId = c.req.param('familyId');
  await requireFamilyMember(c.get('user').id, familyId);
  const [family, members, formerMembers] = await Promise.all([
    loadFamily(familyId),
    loadMembers(familyId),
    loadFormerMembers(familyId),
  ]);
  return c.json({ family, members, formerMembers });
});

// PUT /family/:familyId — { name?, currency? } → family.
// Renaming is admin-only; any member may change the currency (as before).
familyRoutes.put('/family/:familyId', async (c) => {
  const userId = c.get('user').id;
  const familyId = c.req.param('familyId');
  const role = await requireFamilyMember(userId, familyId);
  const body = await readJson<{ name?: unknown; currency?: unknown }>(c);

  if (body.currency !== undefined && body.currency !== null) {
    if (typeof body.currency !== 'string' || !CURRENCIES.includes(body.currency)) {
      throw new HttpError(400, `Invalid currency. Must be one of: ${CURRENCIES.join(', ')}`);
    }
    await query(`UPDATE families SET currency = $2 WHERE id = $1`, [familyId, body.currency]);
  }
  if (body.name !== undefined && body.name !== null && body.name !== '') {
    if (role !== 'admin') throw new HttpError(403, 'Only a family admin can rename the family');
    await query(`UPDATE families SET name = $2 WHERE id = $1`, [familyId, cleanFamilyName(body.name)]);
  }
  return c.json(await loadFamily(familyId));
});

// DELETE /family/:familyId/members/:memberId → { success, members, formerMembers } (admin only)
familyRoutes.delete('/family/:familyId/members/:memberId', async (c) => {
  const userId = c.get('user').id;
  const familyId = c.req.param('familyId');
  const memberId = c.req.param('memberId');
  await requireFamilyAdmin(userId, familyId);

  if (memberId === userId) {
    throw new HttpError(400, 'You cannot remove yourself. Use "Leave family" instead.');
  }

  await transaction(async (tx) => {
    const target = await tx.queryOne(
      `SELECT user_id FROM family_members WHERE family_id = $1 AND user_id = $2 FOR UPDATE`,
      [familyId, memberId],
    );
    if (!target) throw new HttpError(404, 'User is not a member of this family');
    await detachMember(tx, familyId, memberId, userId);
    await anonymizeExpiredFormerMembers(tx, familyId);
  });

  return c.json({
    success: true,
    members: await loadMembers(familyId),
    formerMembers: await loadFormerMembers(familyId),
  });
});

// POST /family/:familyId/leave → { success, familyDeleted, promotedUserId, user }
familyRoutes.post('/family/:familyId/leave', async (c) => {
  const userId = c.get('user').id;
  const familyId = c.req.param('familyId');
  await requireFamilyMember(userId, familyId);

  const result = await transaction(async (tx) => {
    // Lock the membership rows so two people leaving at once can't both skip succession.
    const members = await tx.query<{ user_id: string; role: string }>(
      `SELECT user_id, role FROM family_members WHERE family_id = $1 ORDER BY joined_at, user_id FOR UPDATE`,
      [familyId],
    );
    if (!members.some((m) => m.user_id === userId)) {
      throw new HttpError(403, 'You are not a member of this family');
    }
    const remaining = members.filter((m) => m.user_id !== userId);

    if (remaining.length === 0) {
      // Last member: delete the family (lists, items, receipts… cascade).
      await tx.query(`DELETE FROM families WHERE id = $1`, [familyId]);
      return { familyDeleted: true, promotedUserId: null as string | null };
    }

    let promotedUserId: string | null = null;
    let admin = remaining.find((m) => m.role === 'admin')?.user_id ?? null;
    if (!admin) {
      // The last admin is leaving: promote the longest-standing member.
      promotedUserId = remaining[0].user_id;
      admin = promotedUserId;
      await tx.query(
        `UPDATE family_members SET role = 'admin' WHERE family_id = $1 AND user_id = $2`,
        [familyId, promotedUserId],
      );
    }
    await detachMember(tx, familyId, userId, admin);
    await anonymizeExpiredFormerMembers(tx, familyId);
    return { familyDeleted: false, promotedUserId };
  });

  return c.json({ success: true, ...result, user: await buildUserPayload(userId) });
});

// PUT /family/:familyId/transfer-admin — { newAdminId } → { success, members }
familyRoutes.put('/family/:familyId/transfer-admin', async (c) => {
  const userId = c.get('user').id;
  const familyId = c.req.param('familyId');
  await requireFamilyAdmin(userId, familyId);

  const { newAdminId } = await readJson<{ newAdminId?: unknown }>(c);
  if (typeof newAdminId !== 'string' || !newAdminId) throw new HttpError(400, 'newAdminId is required');
  if (newAdminId === userId) throw new HttpError(400, 'You are already the admin');

  await transaction(async (tx) => {
    const target = await tx.queryOne(
      `SELECT user_id FROM family_members WHERE family_id = $1 AND user_id = $2 FOR UPDATE`,
      [familyId, newAdminId],
    );
    if (!target) throw new HttpError(404, 'Target user is not a member of this family');
    await tx.query(`UPDATE family_members SET role = 'admin' WHERE family_id = $1 AND user_id = $2`, [familyId, newAdminId]);
    await tx.query(`UPDATE family_members SET role = 'member' WHERE family_id = $1 AND user_id = $2`, [familyId, userId]);
    await tx.query(`UPDATE families SET created_by = $2 WHERE id = $1`, [familyId, newAdminId]);
  });

  return c.json({ success: true, members: await loadMembers(familyId) });
});

// GET /family/:familyId/monthly-budget → { amount, updated_at, updated_by }
familyRoutes.get('/family/:familyId/monthly-budget', async (c) => {
  const familyId = c.req.param('familyId');
  await requireFamilyMember(c.get('user').id, familyId);
  const row = await queryOne(
    `SELECT amount, updated_at, updated_by FROM family_budgets WHERE family_id = $1`,
    [familyId],
  );
  return c.json(row ?? { amount: null, updated_at: null, updated_by: null });
});

// PUT /family/:familyId/monthly-budget — { amount: number | null } (admin only)
familyRoutes.put('/family/:familyId/monthly-budget', async (c) => {
  const userId = c.get('user').id;
  const familyId = c.req.param('familyId');
  if (!isUuid(familyId)) throw new HttpError(400, 'A valid family id is required');
  await requireFamilyAdmin(userId, familyId);

  const { amount } = await readJson<{ amount?: unknown }>(c);
  if (amount !== null && amount !== undefined && (typeof amount !== 'number' || !Number.isFinite(amount))) {
    throw new HttpError(400, 'Budget must be a number');
  }
  if (typeof amount === 'number' && amount > MAX_BUDGET) throw new HttpError(400, 'Budget is too large');
  const value = typeof amount === 'number' && amount > 0 ? Math.round(amount * 100) / 100 : null;

  const row = await queryOne(
    `INSERT INTO family_budgets (family_id, amount, updated_by, updated_at) VALUES ($1, $2, $3, now())
     ON CONFLICT (family_id) DO UPDATE SET amount = EXCLUDED.amount, updated_by = EXCLUDED.updated_by, updated_at = now()
     RETURNING amount, updated_at, updated_by`,
    [familyId, value, userId],
  );
  return c.json(row);
});
