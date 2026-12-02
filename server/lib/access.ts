/**
 * Authorization checks. EVERY route that touches family data must go through
 * one of these, using the signed-in user from the session (c.get('user')) —
 * never a user id sent by the browser.
 */
import { query, queryOne } from '../db.js';
import { HttpError } from './http.js';

export type FamilyRole = 'admin' | 'member';

/** Returns the caller's role in the family, or throws 403 if they are not a member. */
export async function requireFamilyMember(userId: string, familyId: string | null | undefined): Promise<FamilyRole> {
  if (!familyId || !isUuid(familyId)) throw new HttpError(400, 'A valid family id is required');
  const row = await queryOne<{ role: FamilyRole }>(
    `SELECT role FROM family_members WHERE family_id = $1 AND user_id = $2`,
    [familyId, userId],
  );
  if (!row) throw new HttpError(403, 'You are not a member of this family');
  return row.role;
}

/** Throws 403 unless the caller is an admin of the family. */
export async function requireFamilyAdmin(userId: string, familyId: string): Promise<void> {
  const role = await requireFamilyMember(userId, familyId);
  if (role !== 'admin') throw new HttpError(403, 'Only a family admin can do this');
}

export type ListRow = {
  id: string;
  family_group_id: string;
  name: string;
  icon: string;
  is_archived: boolean;
  created_by: string | null;
  created_by_name: string | null;
  member_ids: string[];
  budget: number | null;
  item_order: string[];
  created_at: string;
  updated_at: string;
};

/**
 * Loads a list the caller may see. A list with an empty member_ids array is
 * shared with the whole family; otherwise only its members, its creator and
 * family admins can open it.
 */
export async function requireListAccess(userId: string, listId: string | null | undefined): Promise<{ list: ListRow; role: FamilyRole }> {
  if (!listId || !isUuid(listId)) throw new HttpError(400, 'A valid list id is required');
  const list = await queryOne<ListRow>(`SELECT * FROM grocery_lists WHERE id = $1`, [listId]);
  if (!list) throw new HttpError(404, 'List not found');
  const role = await requireFamilyMember(userId, list.family_group_id);
  if (!canSeeList(list, userId, role)) throw new HttpError(403, 'You do not have access to this list');
  return { list, role };
}

export function canSeeList(list: Pick<ListRow, 'member_ids' | 'created_by'>, userId: string, role: FamilyRole) {
  if (role === 'admin') return true;
  if (!list.member_ids || list.member_ids.length === 0) return true;
  return list.member_ids.includes(userId) || list.created_by === userId;
}

/** Loads an item and checks the caller can see its list. */
export async function requireItemAccess(userId: string, itemId: string | null | undefined) {
  if (!itemId || !isUuid(itemId)) throw new HttpError(400, 'A valid item id is required');
  const item = await queryOne(`SELECT * FROM grocery_items WHERE id = $1`, [itemId]);
  if (!item) throw new HttpError(404, 'Item not found');
  const { list, role } = await requireListAccess(userId, item.list_id);
  return { item, list, role };
}

/** The display name to store on items/activity for the caller. */
export async function getUserName(userId: string): Promise<string> {
  const row = await queryOne<{ name: string; email: string }>(`SELECT name, email FROM "user" WHERE id = $1`, [userId]);
  return row?.name || row?.email?.split('@')[0] || 'Someone';
}

/** Adds an entry to the family activity feed and keeps only the newest 200. Never throws. */
export async function logActivity(entry: {
  family_group_id: string;
  type: 'item_added' | 'item_purchased' | 'item_deleted' | 'list_created';
  item_name?: string | null;
  list_id?: string | null;
  list_name?: string | null;
  user_id: string;
  user_name: string;
}) {
  try {
    await query(
      `INSERT INTO activity (family_group_id, type, item_name, list_id, list_name, user_id, user_name)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [entry.family_group_id, entry.type, entry.item_name ?? null, entry.list_id ?? null, entry.list_name ?? null, entry.user_id, entry.user_name],
    );
    await query(
      `DELETE FROM activity WHERE family_group_id = $1 AND id NOT IN (
         SELECT id FROM activity WHERE family_group_id = $1 ORDER BY created_at DESC LIMIT 200)`,
      [entry.family_group_id],
    );
  } catch (err) {
    console.error('[activity] failed to log', err);
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function isUuid(v: unknown): v is string {
  return typeof v === 'string' && UUID_RE.test(v);
}
