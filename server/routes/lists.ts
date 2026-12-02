/**
 * Grocery lists. A list with an empty member_ids array is shared with the
 * whole family; otherwise only its members, its creator and family admins see it.
 * Only the list creator or a family admin may change members, budget,
 * archive state, or delete the list.
 */
import { Hono } from 'hono';
import { query, queryOne } from '../db.js';
import {
  canSeeList,
  getUserName,
  logActivity,
  requireFamilyMember,
  requireListAccess,
  type FamilyRole,
  type ListRow,
} from '../lib/access.js';
import { HttpError, readJson, type AppEnv } from '../lib/http.js';

export const listRoutes = new Hono<AppEnv>();

const MAX_BUDGET = 9_999_999_999; // fits numeric(12,2)

// item_count / purchased_count computed in SQL for every list returned.
const LIST_WITH_COUNTS = `
  SELECT l.*,
         COALESCE(c.item_count, 0)::int      AS item_count,
         COALESCE(c.purchased_count, 0)::int AS purchased_count
    FROM grocery_lists l
    LEFT JOIN LATERAL (
      SELECT count(*) AS item_count, count(*) FILTER (WHERE i.is_purchased) AS purchased_count
        FROM grocery_items i WHERE i.list_id = l.id
    ) c ON true`;

async function loadListWithCounts(listId: string) {
  const list = await queryOne(`${LIST_WITH_COUNTS} WHERE l.id = $1`, [listId]);
  if (!list) throw new HttpError(404, 'List not found');
  return list;
}

function requireListManager(list: ListRow, userId: string, role: FamilyRole) {
  if (role !== 'admin' && list.created_by !== userId) {
    throw new HttpError(403, 'Only the list creator or a family admin can do this');
  }
}

async function familyMemberIds(familyId: string): Promise<string[]> {
  const rows = await query<{ user_id: string }>(
    `SELECT user_id FROM family_members WHERE family_id = $1 ORDER BY joined_at`,
    [familyId],
  );
  return rows.map((r) => r.user_id);
}

function readIdArray(value: unknown, field: string): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > 500 || !value.every((v) => typeof v === 'string' && v.length <= 200)) {
    throw new HttpError(400, `${field} must be an array of user ids`);
  }
  return [...new Set(value as string[])];
}

// GET /lists/:familyGroupId → lists the caller can see, newest first, with counts
listRoutes.get('/lists/:familyGroupId', async (c) => {
  const userId = c.get('user').id;
  const familyId = c.req.param('familyGroupId');
  const role = await requireFamilyMember(userId, familyId);
  const lists = await query<ListRow>(
    `${LIST_WITH_COUNTS} WHERE l.family_group_id = $1 ORDER BY l.created_at DESC`,
    [familyId],
  );
  return c.json(lists.filter((l) => canSeeList(l, userId, role)));
});

// POST /lists — { name, icon?, familyGroupId, memberIds? } → list
// memberIds empty/missing → private to the creator (as before). The creator is always included.
listRoutes.post('/lists', async (c) => {
  const userId = c.get('user').id;
  const body = await readJson<{ name?: unknown; icon?: unknown; familyGroupId?: string; memberIds?: unknown }>(c);
  await requireFamilyMember(userId, body.familyGroupId);
  const familyId = body.familyGroupId!;

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name || name.length > 80) throw new HttpError(400, 'List name must be 1–80 characters');
  const icon = typeof body.icon === 'string' && body.icon.trim() && body.icon.length <= 16 ? body.icon.trim() : '🛒';

  const familyIds = new Set(await familyMemberIds(familyId));
  const requested = readIdArray(body.memberIds, 'memberIds').filter((id) => familyIds.has(id) && id !== userId);
  const memberIds = [userId, ...requested];

  const userName = await getUserName(userId);
  const created = await queryOne<{ id: string }>(
    `INSERT INTO grocery_lists (family_group_id, name, icon, created_by, created_by_name, member_ids)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [familyId, name, icon, userId, userName, memberIds],
  );

  await logActivity({
    family_group_id: familyId,
    type: 'list_created',
    list_id: created!.id,
    list_name: name,
    user_id: userId,
    user_name: userName,
  });

  return c.json(await loadListWithCounts(created!.id));
});

// PUT /lists/:listId/members — { memberIds } → list
// If the list was shared with everyone (member_ids = []), the app only knows
// "nobody is listed", so the ids it sends are treated as ADDITIONS to the whole
// family: the list becomes an explicit list of every current member (plus the
// sent ids), so adding one person never hides it from everyone else.
listRoutes.put('/lists/:listId/members', async (c) => {
  const userId = c.get('user').id;
  const { list, role } = await requireListAccess(userId, c.req.param('listId'));
  requireListManager(list, userId, role);

  const body = await readJson<{ memberIds?: unknown }>(c);
  if (!Array.isArray(body.memberIds)) throw new HttpError(400, 'memberIds must be an array of user ids');
  const requested = readIdArray(body.memberIds, 'memberIds');

  const familyIdsInOrder = await familyMemberIds(list.family_group_id);
  const familyIds = new Set(familyIdsInOrder);
  const wasShared = !list.member_ids || list.member_ids.length === 0;

  let next = wasShared ? [...familyIdsInOrder, ...requested] : requested;
  next = [...new Set(next)].filter((id) => familyIds.has(id));
  // The creator always stays on their list.
  if (list.created_by && familyIds.has(list.created_by) && !next.includes(list.created_by)) {
    next.unshift(list.created_by);
  }
  // Never let a private list turn into "shared with everyone" by accident.
  if (next.length === 0) next = [userId];

  await query(`UPDATE grocery_lists SET member_ids = $2, updated_at = now() WHERE id = $1`, [list.id, next]);
  return c.json(await loadListWithCounts(list.id));
});

async function setArchived(listId: string, archived: boolean) {
  await query(`UPDATE grocery_lists SET is_archived = $2, updated_at = now() WHERE id = $1`, [listId, archived]);
  return loadListWithCounts(listId);
}

// PUT /lists/:listId/archive → list
listRoutes.put('/lists/:listId/archive', async (c) => {
  const userId = c.get('user').id;
  const { list, role } = await requireListAccess(userId, c.req.param('listId'));
  requireListManager(list, userId, role);
  return c.json(await setArchived(list.id, true));
});

// PUT /lists/:listId/unarchive → list
listRoutes.put('/lists/:listId/unarchive', async (c) => {
  const userId = c.get('user').id;
  const { list, role } = await requireListAccess(userId, c.req.param('listId'));
  requireListManager(list, userId, role);
  return c.json(await setArchived(list.id, false));
});

// DELETE /lists/:listId → { success: true } (items are deleted by ON DELETE CASCADE)
listRoutes.delete('/lists/:listId', async (c) => {
  const userId = c.get('user').id;
  const { list, role } = await requireListAccess(userId, c.req.param('listId'));
  requireListManager(list, userId, role);
  await query(`DELETE FROM grocery_lists WHERE id = $1`, [list.id]);
  return c.json({ success: true });
});

// PUT /lists/:listId/budget — { budget: number | null } → list (0 / null clears it)
listRoutes.put('/lists/:listId/budget', async (c) => {
  const userId = c.get('user').id;
  const { list, role } = await requireListAccess(userId, c.req.param('listId'));
  requireListManager(list, userId, role);

  const { budget } = await readJson<{ budget?: unknown }>(c);
  if (budget !== null && budget !== undefined && (typeof budget !== 'number' || !Number.isFinite(budget))) {
    throw new HttpError(400, 'Budget must be a number');
  }
  if (typeof budget === 'number' && budget > MAX_BUDGET) throw new HttpError(400, 'Budget is too large');
  const value = typeof budget === 'number' && budget > 0 ? Math.round(budget * 100) / 100 : null;

  await query(`UPDATE grocery_lists SET budget = $2, updated_at = now() WHERE id = $1`, [list.id, value]);
  return c.json(await loadListWithCounts(list.id));
});
