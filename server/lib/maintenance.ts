/**
 * Housekeeping shared by the family routes and the daily cron job
 * (server/routes/cron.ts):
 *  - anonymising former members who left more than 180 days ago
 *  - promoting a new admin when a family's admins have gone quiet for 240 days
 */
import { query, transaction } from '../db.js';

/** Former members are shown by name for this many days after leaving. */
export const FORMER_MEMBER_TTL_DAYS = 180;

/** An admin counts as inactive after this many days without opening the app. */
export const ADMIN_INACTIVE_DAYS = 240;

export type Tx = Parameters<Parameters<typeof transaction>[0]>[0];

/**
 * Anonymises one family's former members who left more than 180 days ago
 * (a few cheap UPDATEs). Rows already anonymised are skipped, so it is safe
 * to run repeatedly. Returns how many former members were anonymised.
 */
export async function anonymizeExpiredFormerMembers(tx: Tx, familyId: string): Promise<number> {
  const expired = await tx.query<{ user_id: string }>(
    `UPDATE former_members
        SET name = 'Former member', email = NULL, avatar = NULL, anonymized = true
      WHERE family_id = $1 AND NOT anonymized AND left_at < now() - make_interval(days => $2)
      RETURNING user_id`,
    [familyId, FORMER_MEMBER_TTL_DAYS],
  );
  if (expired.length === 0) return 0;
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
  return expired.length;
}

/** Anonymises expired former members in every family. Returns the total anonymised. */
export async function anonymizeAllExpiredFormerMembers(): Promise<number> {
  const families = await query<{ family_id: string }>(
    `SELECT DISTINCT family_id FROM former_members
      WHERE NOT anonymized AND left_at < now() - make_interval(days => $1)`,
    [FORMER_MEMBER_TTL_DAYS],
  );
  let total = 0;
  for (const { family_id } of families) {
    total += await transaction((tx) => anonymizeExpiredFormerMembers(tx, family_id));
  }
  return total;
}

/**
 * Admin succession for inactive admins. A user is "active" when
 * profiles.last_active_at >= now() - 240 days (a missing profile counts as inactive).
 *
 * For each family where every admin is inactive and at least one member is
 * active, the active member who joined first becomes an admin too. The
 * inactive admins keep their role. Returns how many members were promoted.
 */
export async function promoteSuccessorsForInactiveAdmins(): Promise<number> {
  // Cheap pre-filter; each candidate is re-checked under row locks below.
  const candidates = await query<{ family_id: string }>(
    `SELECT fm.family_id
       FROM family_members fm
       LEFT JOIN profiles p ON p.user_id = fm.user_id
      GROUP BY fm.family_id
     HAVING bool_and(fm.role <> 'admin' OR p.last_active_at IS NULL
                     OR p.last_active_at < now() - make_interval(days => $1))
        AND bool_or(p.last_active_at >= now() - make_interval(days => $1))`,
    [ADMIN_INACTIVE_DAYS],
  );

  let promoted = 0;
  for (const { family_id } of candidates) {
    const didPromote = await transaction(async (tx) => {
      // Lock the membership rows, as the leave route does, so this can't race a leave/transfer.
      const members = await tx.query<{ user_id: string; role: string; active: boolean }>(
        `SELECT fm.user_id, fm.role,
                COALESCE(p.last_active_at >= now() - make_interval(days => $2), false) AS active
           FROM family_members fm
           LEFT JOIN profiles p ON p.user_id = fm.user_id
          WHERE fm.family_id = $1
          ORDER BY fm.joined_at, fm.user_id
            FOR UPDATE OF fm`,
        [family_id, ADMIN_INACTIVE_DAYS],
      );
      if (members.some((m) => m.role === 'admin' && m.active)) return false;
      const successor = members.find((m) => m.active && m.role !== 'admin');
      if (!successor) return false;
      await tx.query(
        `UPDATE family_members SET role = 'admin' WHERE family_id = $1 AND user_id = $2`,
        [family_id, successor.user_id],
      );
      return true;
    });
    if (didPromote) promoted++;
  }
  return promoted;
}
