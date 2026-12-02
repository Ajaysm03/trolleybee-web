/**
 * Family, lists and items for the signed-in user's active family.
 *
 * Every action calls the API and updates local state. Actions show their own
 * error toast and then RE-THROW, so callers can avoid showing "saved" when
 * nothing was saved:
 *
 *   try { await updateItem(...); toast.success('Saved'); } catch { // error already shown }
 */
import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { apiFetch } from './api';
import { useAuth } from './AuthContext';
import { usePolling } from './useRealtimeSync';
import type { GroceryList, GroceryItem, FamilyGroup, User } from './types';
import { toast } from 'sonner';

export interface RecurringSuggestion {
  canonicalName: string;
  displayName: string;
  category: string;
  unit: string;
  quantity: number;
  avgIntervalDays: number;
  daysSinceLast: number;
  overdueDays: number;
  purchaseCount: number;
}

interface FormerMembers {
  [userId: string]: {
    name: string;
    email: string;
    avatar: string | null;
    removedAt: string;
  };
}

interface DataContextType {
  // Family
  family: FamilyGroup | null;
  familyMembers: User[];
  formerMembers: FormerMembers;
  createFamily: (name: string) => Promise<void>;
  joinFamily: (inviteCode: string) => Promise<void>;
  loadFamily: () => Promise<void>;
  removeFamilyMember: (memberId: string) => Promise<void>;
  leaveFamily: () => Promise<void>;
  transferAdmin: (newAdminId: string) => Promise<void>;
  // Multi-family support
  userFamilies: Array<{ id: string; name: string }>;
  switchFamily: (familyGroupId: string) => Promise<void>;
  // Lists
  lists: GroceryList[];
  /** True once the lists of the current family have been loaded at least once. */
  listsLoaded: boolean;
  loadLists: () => Promise<void>;
  createList: (name: string, icon: string, memberIds?: string[]) => Promise<GroceryList>;
  updateListMembers: (listId: string, memberIds: string[]) => Promise<void>;
  setListBudget: (listId: string, budget: number | null) => Promise<void>;
  archiveList: (listId: string) => Promise<void>;
  unarchiveList: (listId: string) => Promise<void>;
  deleteList: (listId: string) => Promise<void>;
  // Items
  items: Record<string, GroceryItem[]>;
  loadItems: (listId: string) => Promise<void>;
  addItem: (listId: string, item: Partial<GroceryItem>) => Promise<void>;
  addItems: (listId: string, items: Partial<GroceryItem>[]) => Promise<void>;
  togglePurchased: (itemId: string, listId: string) => Promise<void>;
  /** Pass `null` for a field to clear it (e.g. `{ price: null }`). */
  updateItem: (itemId: string, listId: string, updates: Partial<Record<keyof GroceryItem, unknown>>) => Promise<void>;
  deleteItem: (itemId: string, listId: string) => Promise<void>;
  reorderItems: (listId: string, orderedItemIds: string[]) => Promise<void>;
  // Recurring suggestions
  recurringSuggestions: RecurringSuggestion[];
  loadRecurringSuggestions: () => Promise<void>;
  // Helpers
  getMemberName: (userId: string) => string;
  // State
  loading: boolean;
}

// Cached on globalThis so the context survives Vite hot reloads.
const DATA_CTX_KEY = '__trolleybee_data_ctx__';
const DataContext: React.Context<DataContextType | null> =
  (globalThis as any)[DATA_CTX_KEY] ??= createContext<DataContextType | null>(null);

const LISTS_POLL_MS = 15_000;
const FAMILY_POLL_MS = 60_000;

export function DataProvider({ children }: { children: React.ReactNode }) {
  const { user, refreshUser, setUser } = useAuth();
  const familyId = user?.family_group_id ?? null;

  const [family, setFamily] = useState<FamilyGroup | null>(null);
  const [familyMembers, setFamilyMembers] = useState<User[]>([]);
  const [formerMembers, setFormerMembers] = useState<FormerMembers>({});
  const [lists, setLists] = useState<GroceryList[]>([]);
  const [listsLoaded, setListsLoaded] = useState(false);
  const [items, setItems] = useState<Record<string, GroceryItem[]>>({});
  const [recurringSuggestions, setRecurringSuggestions] = useState<RecurringSuggestion[]>([]);
  const [userFamilies, setUserFamilies] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(false);

  // The family whose data is on screen. Responses for any other family are ignored,
  // so a slow request can never show the previous family's lists after a switch.
  const familyIdRef = useRef(familyId);
  // Latest items, readable inside callbacks without stale closures.
  const itemsRef = useRef(items);
  itemsRef.current = items;
  // Bumped whenever this device changes a list's items; a poll that started
  // before the change must not overwrite it with older data.
  const itemVersionRef = useRef<Record<string, number>>({});
  const togglesInFlight = useRef(new Set<string>());

  // Clear everything when the active family changes (or the user signs out).
  useEffect(() => {
    familyIdRef.current = familyId;
    setFamily(null);
    setFamilyMembers([]);
    setFormerMembers({});
    setLists([]);
    setListsLoaded(false);
    setItems({});
    setRecurringSuggestions([]);
    itemVersionRef.current = {};
  }, [familyId]);

  const bumpItems = (listId: string) => {
    itemVersionRef.current[listId] = (itemVersionRef.current[listId] ?? 0) + 1;
  };

  // ── Family ─────────────────────────────────────────────────────────────

  const loadFamily = useCallback(async () => {
    const fid = familyIdRef.current;
    if (!fid) return;
    try {
      const data = await apiFetch(`/family/${fid}`);
      if (familyIdRef.current !== fid) return;
      setFamily(data.family);
      setFamilyMembers(data.members || []);
      setFormerMembers(data.formerMembers || {});
    } catch (err) {
      console.error('Load family error:', err);
    }
  }, []);

  // Names of every family the user belongs to (for the switcher).
  const loadUserFamilies = useCallback(async () => {
    const ids = user?.family_group_ids?.length ? user.family_group_ids : (familyId ? [familyId] : []);
    if (ids.length === 0) {
      setUserFamilies([]);
      return;
    }
    const results = await Promise.all(
      ids.map(async (id) => {
        try {
          const data = await apiFetch(`/family/${id}`);
          return { id, name: data.family?.name || '' };
        } catch {
          return { id, name: '' };
        }
      }),
    );
    setUserFamilies(results);
  }, [user?.family_group_ids, familyId]);

  const switchFamily = useCallback(async (familyGroupId: string) => {
    if (!user || familyGroupId === familyId) return;
    setLoading(true);
    try {
      const updated = await apiFetch<User>('/me/active-family', {
        method: 'PUT',
        body: JSON.stringify({ familyGroupId }),
      });
      setUser(updated); // family_group_id changes → data is cleared and reloaded
    } catch (err: any) {
      toast.error(err.message || 'Failed to switch family');
      throw err;
    } finally {
      setLoading(false);
    }
  }, [user, familyId, setUser]);

  const createFamily = useCallback(async (name: string) => {
    if (!user) return;
    setLoading(true);
    try {
      await apiFetch('/family', { method: 'POST', body: JSON.stringify({ name }) });
      await refreshUser();
    } catch (err: any) {
      toast.error(err.message || 'Failed to create family');
      throw err;
    } finally {
      setLoading(false);
    }
  }, [user, refreshUser]);

  const joinFamily = useCallback(async (inviteCode: string) => {
    if (!user) return;
    setLoading(true);
    try {
      await apiFetch('/family/join', {
        method: 'POST',
        body: JSON.stringify({ inviteCode: inviteCode.trim().toUpperCase() }),
      });
      await refreshUser();
    } catch (err: any) {
      toast.error(err.message || 'Failed to join family');
      throw err;
    } finally {
      setLoading(false);
    }
  }, [user, refreshUser]);

  const removeFamilyMember = useCallback(async (memberId: string) => {
    if (!familyId) return;
    setLoading(true);
    try {
      const data = await apiFetch(`/family/${familyId}/members/${memberId}`, { method: 'DELETE' });
      if (data?.members) setFamilyMembers(data.members);
      if (data?.formerMembers) setFormerMembers(data.formerMembers);
      else await loadFamily();
      toast.success('Member removed from family');
    } catch (err: any) {
      toast.error(err.message || 'Failed to remove member');
      throw err;
    } finally {
      setLoading(false);
    }
  }, [familyId, loadFamily]);

  const leaveFamily = useCallback(async () => {
    if (!familyId) return;
    setLoading(true);
    try {
      await apiFetch(`/family/${familyId}/leave`, { method: 'POST' });
      await refreshUser(); // moves to another family, or to family setup
      toast.success('You have left the family group');
    } catch (err: any) {
      toast.error(err.message || 'Failed to leave family');
      throw err;
    } finally {
      setLoading(false);
    }
  }, [familyId, refreshUser]);

  const transferAdmin = useCallback(async (newAdminId: string) => {
    if (!familyId) return;
    setLoading(true);
    try {
      const data = await apiFetch(`/family/${familyId}/transfer-admin`, {
        method: 'PUT',
        body: JSON.stringify({ newAdminId }),
      });
      if (data?.members) setFamilyMembers(data.members);
      await refreshUser();
      toast.success('Admin role transferred');
    } catch (err: any) {
      toast.error(err.message || 'Failed to transfer admin role');
      throw err;
    } finally {
      setLoading(false);
    }
  }, [familyId, refreshUser]);

  // ── Lists ──────────────────────────────────────────────────────────────

  const loadLists = useCallback(async () => {
    const fid = familyIdRef.current;
    if (!fid) return;
    try {
      const data = await apiFetch(`/lists/${fid}`);
      if (familyIdRef.current !== fid) return;
      setLists(Array.isArray(data) ? data : []);
      setListsLoaded(true);
    } catch (err) {
      console.error('Load lists error:', err);
      if (familyIdRef.current === fid) setListsLoaded(true); // stop spinners; the page can show an empty state
    }
  }, []);

  const createList = useCallback(async (name: string, icon: string, memberIds?: string[]): Promise<GroceryList> => {
    if (!familyId) throw new Error('No family group');
    setLoading(true);
    try {
      const data = await apiFetch<GroceryList>('/lists', {
        method: 'POST',
        body: JSON.stringify({ name, icon, familyGroupId: familyId, memberIds }),
      });
      setLists(prev => [data, ...prev]);
      return data;
    } catch (err: any) {
      toast.error(err.message || 'Failed to create list');
      throw err;
    } finally {
      setLoading(false);
    }
  }, [familyId]);

  const updateListMembers = useCallback(async (listId: string, memberIds: string[]) => {
    try {
      const data = await apiFetch(`/lists/${listId}/members`, {
        method: 'PUT',
        body: JSON.stringify({ memberIds }),
      });
      setLists(prev => prev.map(l => (l.id === listId ? { ...l, member_ids: data.member_ids } : l)));
      toast.success('List members updated');
    } catch (err: any) {
      toast.error(err.message || 'Failed to update list members');
      throw err;
    }
  }, []);

  const setListBudget = useCallback(async (listId: string, budget: number | null) => {
    try {
      const data = await apiFetch(`/lists/${listId}/budget`, {
        method: 'PUT',
        body: JSON.stringify({ budget }),
      });
      setLists(prev => prev.map(l => (l.id === listId ? { ...l, budget: data.budget } : l)));
      toast.success('List budget updated');
    } catch (err: any) {
      toast.error(err.message || 'Failed to update list budget');
      throw err;
    }
  }, []);

  const archiveList = useCallback(async (listId: string) => {
    try {
      await apiFetch(`/lists/${listId}/archive`, { method: 'PUT' });
      setLists(prev => prev.map(l => (l.id === listId ? { ...l, is_archived: true } : l)));
    } catch (err: any) {
      toast.error(err.message || 'Failed to archive list');
      throw err;
    }
  }, []);

  const unarchiveList = useCallback(async (listId: string) => {
    try {
      await apiFetch(`/lists/${listId}/unarchive`, { method: 'PUT' });
      setLists(prev => prev.map(l => (l.id === listId ? { ...l, is_archived: false } : l)));
    } catch (err: any) {
      toast.error(err.message || 'Failed to unarchive list');
      throw err;
    }
  }, []);

  const deleteList = useCallback(async (listId: string) => {
    try {
      await apiFetch(`/lists/${listId}`, { method: 'DELETE' });
      setLists(prev => prev.filter(l => l.id !== listId));
      setItems(prev => {
        const next = { ...prev };
        delete next[listId];
        return next;
      });
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete list');
      throw err;
    }
  }, []);

  // ── Items ──────────────────────────────────────────────────────────────

  const loadItems = useCallback(async (listId: string) => {
    const fid = familyIdRef.current;
    const version = itemVersionRef.current[listId] ?? 0;
    try {
      const data = await apiFetch(`/items/${listId}`);
      // Skip if the family changed or this device edited the list meanwhile.
      if (familyIdRef.current !== fid || (itemVersionRef.current[listId] ?? 0) !== version) return;
      const next: GroceryItem[] = Array.isArray(data) ? data : [];
      setItems(prev => ({ ...prev, [listId]: next }));
      // Keep the Lists screen counts in step with what we just loaded.
      setLists(prev => prev.map(l => (l.id === listId
        ? { ...l, item_count: next.length, purchased_count: next.filter(i => i.is_purchased).length }
        : l)));
    } catch (err) {
      console.error('Load items error:', err);
    }
  }, []);

  const addItem = useCallback(async (listId: string, item: Partial<GroceryItem>) => {
    if (!user) return;
    bumpItems(listId);
    try {
      const data = await apiFetch<GroceryItem>('/items', {
        method: 'POST',
        body: JSON.stringify({ ...item, list_id: listId }),
      });
      setItems(prev => ({ ...prev, [listId]: [...(prev[listId] || []), data] }));
      setLists(prev => prev.map(l => (l.id === listId
        ? {
            ...l,
            item_count: (l.item_count || 0) + 1,
            purchased_count: (l.purchased_count || 0) + (data.is_purchased ? 1 : 0),
          }
        : l)));
    } catch (err: any) {
      toast.error(err.message || 'Failed to add item');
      throw err;
    }
  }, [user]);

  const addItems = useCallback(async (listId: string, newItems: Partial<GroceryItem>[]) => {
    if (!user || newItems.length === 0) return;
    bumpItems(listId);
    try {
      const data: GroceryItem[] = (await apiFetch('/items/bulk', {
        method: 'POST',
        body: JSON.stringify({ items: newItems.map(item => ({ ...item, list_id: listId })) }),
      })) || [];
      setItems(prev => ({ ...prev, [listId]: [...(prev[listId] || []), ...data] }));
      const purchasedCount = data.filter(i => i.is_purchased).length;
      setLists(prev => prev.map(l => (l.id === listId
        ? {
            ...l,
            item_count: (l.item_count || 0) + data.length,
            purchased_count: (l.purchased_count || 0) + purchasedCount,
          }
        : l)));
    } catch (err: any) {
      toast.error(err.message || 'Failed to add items');
      throw err;
    }
  }, [user]);

  const togglePurchased = useCallback(async (itemId: string, listId: string) => {
    if (!user) return;
    // Ignore a second tap while the first one is still being saved.
    if (togglesInFlight.current.has(itemId)) return;
    const item = (itemsRef.current[listId] || []).find(i => i.id === itemId);
    if (!item) return;

    togglesInFlight.current.add(itemId);
    bumpItems(listId);
    const newPurchased = !item.is_purchased;
    const previous = {
      is_purchased: item.is_purchased,
      purchased_by: item.purchased_by,
      purchased_by_name: item.purchased_by_name,
      purchased_at: item.purchased_at,
    };
    const patch = (fields: Partial<GroceryItem>) =>
      setItems(prev => ({
        ...prev,
        [listId]: prev[listId]?.map(i => (i.id === itemId ? { ...i, ...fields } : i)) || [],
      }));

    // Optimistic update
    patch({
      is_purchased: newPurchased,
      purchased_by: newPurchased ? user.id : undefined,
      purchased_by_name: newPurchased ? user.name : undefined,
      purchased_at: newPurchased ? new Date().toISOString() : undefined,
    });
    setLists(prev => prev.map(l => (l.id === listId
      ? { ...l, purchased_count: Math.max(0, (l.purchased_count || 0) + (newPurchased ? 1 : -1)) }
      : l)));

    try {
      const saved = await apiFetch<GroceryItem>(`/items/${itemId}/toggle`, {
        method: 'PUT',
        body: JSON.stringify({ is_purchased: newPurchased }),
      });
      if (saved && saved.id) patch(saved);
    } catch (err: any) {
      // Undo only the fields this tap changed.
      patch(previous);
      setLists(prev => prev.map(l => (l.id === listId
        ? { ...l, purchased_count: Math.max(0, (l.purchased_count || 0) + (newPurchased ? -1 : 1)) }
        : l)));
      toast.error(err.message || 'Failed to update item');
      throw err;
    } finally {
      togglesInFlight.current.delete(itemId);
    }
  }, [user]);

  const updateItem = useCallback(async (itemId: string, listId: string, updates: Partial<Record<keyof GroceryItem, unknown>>) => {
    bumpItems(listId);
    try {
      const saved = await apiFetch<GroceryItem>(`/items/${itemId}`, {
        method: 'PUT',
        body: JSON.stringify(updates),
      });
      setItems(prev => ({
        ...prev,
        [listId]: prev[listId]?.map(i => {
          if (i.id !== itemId) return i;
          if (saved && saved.id) return saved;
          // Fallback: apply locally, turning null into "no value".
          const merged: any = { ...i };
          for (const [k, v] of Object.entries(updates)) merged[k] = v === null ? undefined : v;
          return merged;
        }) || [],
      }));
    } catch (err: any) {
      toast.error(err.message || 'Failed to update item');
      throw err;
    }
  }, []);

  const deleteItem = useCallback(async (itemId: string, listId: string) => {
    const wasPurchased = !!(itemsRef.current[listId] || []).find(i => i.id === itemId)?.is_purchased;
    bumpItems(listId);
    try {
      await apiFetch(`/items/${itemId}`, { method: 'DELETE' });
      setItems(prev => ({ ...prev, [listId]: prev[listId]?.filter(i => i.id !== itemId) || [] }));
      setLists(prev => prev.map(l => (l.id === listId
        ? {
            ...l,
            item_count: Math.max(0, (l.item_count || 0) - 1),
            purchased_count: Math.max(0, (l.purchased_count || 0) - (wasPurchased ? 1 : 0)),
          }
        : l)));
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete item');
      throw err;
    }
  }, []);

  const reorderItems = useCallback(async (listId: string, orderedItemIds: string[]) => {
    bumpItems(listId);
    setItems(prev => {
      const current = prev[listId];
      if (!current) return prev;
      const idx = new Map(orderedItemIds.map((id, i) => [id, i]));
      const sorted = [...current].sort((a, b) => (idx.get(a.id) ?? 999999) - (idx.get(b.id) ?? 999999));
      return { ...prev, [listId]: sorted };
    });
    try {
      await apiFetch('/items/reorder', {
        method: 'PUT',
        body: JSON.stringify({ listId, itemIds: orderedItemIds }),
      });
    } catch (err: any) {
      toast.error(err.message || 'Failed to save item order');
      bumpItems(listId);
      loadItems(listId);
      throw err;
    }
  }, [loadItems]);

  const loadRecurringSuggestions = useCallback(async () => {
    const fid = familyIdRef.current;
    if (!fid) return;
    try {
      const data = await apiFetch(`/recurring/${fid}`);
      if (familyIdRef.current !== fid) return;
      setRecurringSuggestions(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Load recurring suggestions error:', err);
    }
  }, []);

  // Resolve a user id to a display name (current member, former member, or "Former Member").
  const getMemberName = useCallback((userId: string): string => {
    const member = familyMembers.find(m => m.id === userId);
    if (member) return member.name;
    const former = formerMembers[userId];
    if (former) return `${former.name} (Former)`;
    return 'Former Member';
  }, [familyMembers, formerMembers]);

  // ── Loading and syncing ───────────────────────────────────────────────

  useEffect(() => {
    if (!familyId) return;
    loadFamily();
    loadLists();
    loadRecurringSuggestions();
  }, [familyId, loadFamily, loadLists, loadRecurringSuggestions]);

  useEffect(() => {
    loadUserFamilies();
  }, [loadUserFamilies]);

  // Pick up other family members' changes while the app is open.
  usePolling(!!familyId, loadLists, LISTS_POLL_MS);
  usePolling(!!familyId, loadFamily, FAMILY_POLL_MS);

  return (
    <DataContext.Provider value={{
      family, familyMembers, formerMembers, createFamily, joinFamily, loadFamily,
      removeFamilyMember, leaveFamily, transferAdmin,
      userFamilies, switchFamily,
      lists, listsLoaded, loadLists, createList, updateListMembers, setListBudget, archiveList, unarchiveList, deleteList,
      items, loadItems, addItem, addItems, togglePurchased, updateItem, deleteItem, reorderItems,
      recurringSuggestions, loadRecurringSuggestions,
      getMemberName, loading,
    }}>
      {children}
    </DataContext.Provider>
  );
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used within DataProvider');
  return ctx;
}
