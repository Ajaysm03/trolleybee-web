import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { apiFetch } from './supabase';
import { useAuth } from './AuthContext';
import { useRealtimeKvSync } from './useRealtimeSync';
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
  updateItem: (itemId: string, listId: string, updates: Partial<GroceryItem>) => Promise<void>;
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

// Use a globalThis-cached context to survive HMR (Hot Module Replacement).
// Without this, HMR creates a new context object but stale consumer modules
// still reference the old one, causing "useData must be used within DataProvider".
const DATA_CTX_KEY = '__trolleybee_data_ctx__';
const DataContext: React.Context<DataContextType | null> =
  (globalThis as any)[DATA_CTX_KEY] ??= createContext<DataContextType | null>(null);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const { user, refreshUser } = useAuth();
  const [family, setFamily] = useState<FamilyGroup | null>(null);
  const [familyMembers, setFamilyMembers] = useState<User[]>([]);
  const [formerMembers, setFormerMembers] = useState<FormerMembers>({});
  const [lists, setLists] = useState<GroceryList[]>([]);
  const [items, setItems] = useState<Record<string, GroceryItem[]>>({});
  const [recurringSuggestions, setRecurringSuggestions] = useState<RecurringSuggestion[]>([]);
  const [userFamilies, setUserFamilies] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(false);

  const loadFamily = useCallback(async () => {
    if (!user?.family_group_id) return;
    try {
      const data = await apiFetch(`/family/${user.family_group_id}`);
      setFamily(data.family);
      setFamilyMembers(data.members || []);
      setFormerMembers(data.formerMembers || {});
    } catch (err) {
      console.error('Load family error:', err);
    }
  }, [user?.family_group_id]);

  // Load the names of every family the user belongs to (for the switcher).
  const loadUserFamilies = useCallback(async () => {
    const ids = user?.family_group_ids && user.family_group_ids.length > 0
      ? user.family_group_ids
      : (user?.family_group_id ? [user.family_group_id] : []);
    if (ids.length === 0) {
      setUserFamilies([]);
      return;
    }
    try {
      const results = await Promise.all(
        ids.map(async (id) => {
          try {
            const data = await apiFetch(`/family/${id}`);
            return { id, name: data.family?.name || '' };
          } catch {
            return { id, name: '' };
          }
        })
      );
      setUserFamilies(results);
    } catch (err) {
      console.error('Load user families error:', err);
    }
  }, [user?.family_group_ids, user?.family_group_id]);

  // Switch the active family group (user must already be a member).
  const switchFamily = useCallback(async (familyGroupId: string) => {
    if (!user?.id || familyGroupId === user.family_group_id) return;
    setLoading(true);
    try {
      await apiFetch(`/user/${user.id}/active-family`, {
        method: 'PUT',
        body: JSON.stringify({ familyGroupId }),
      });
      // Refresh the user profile so family_group_id / role update everywhere.
      // The initial-load effect (keyed on family_group_id) then reloads
      // family + lists + suggestions for the newly active family.
      await refreshUser();
    } catch (err: any) {
      toast.error(err.message || 'Failed to switch family');
      throw err;
    } finally {
      setLoading(false);
    }
  }, [user?.id, user?.family_group_id, refreshUser]);

  const createFamily = useCallback(async (name: string) => {
    if (!user) return;
    setLoading(true);
    try {
      const data = await apiFetch('/family', {
        method: 'POST',
        body: JSON.stringify({ name, userId: user.id }),
      });
      setFamily(data.family);
      setFamilyMembers(data.members || []);
      // Refresh the user so family_group_id + family_group_ids update
      // (keeps the multi-family switcher and active family in sync).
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
      const data = await apiFetch('/family/join', {
        method: 'POST',
        body: JSON.stringify({ inviteCode, userId: user.id }),
      });
      setFamily(data.family);
      setFamilyMembers(data.members || []);
      // Refresh the user so family_group_id + family_group_ids update
      // (multi-family: the joined family is added and becomes active).
      await refreshUser();
    } catch (err: any) {
      toast.error(err.message || 'Failed to join family');
      throw err;
    } finally {
      setLoading(false);
    }
  }, [user, refreshUser]);

  const removeFamilyMember = useCallback(async (memberId: string) => {
    if (!user?.family_group_id) return;
    setLoading(true);
    try {
      const data = await apiFetch(`/family/${user.family_group_id}/members/${memberId}`, {
        method: 'DELETE',
        body: JSON.stringify({ requesterId: user.id }),
      });
      setFamilyMembers(data.members || []);
      setFormerMembers(data.formerMembers || {});
      toast.success('Member removed from family');
    } catch (err: any) {
      toast.error(err.message || 'Failed to remove member');
      throw err;
    } finally {
      setLoading(false);
    }
  }, [user]);

  const leaveFamily = useCallback(async () => {
    if (!user?.family_group_id || !user?.id) return;
    setLoading(true);
    try {
      await apiFetch(`/family/${user.family_group_id}/members/${user.id}`, {
        method: 'DELETE',
        body: JSON.stringify({ requesterId: user.id }),
      });
      setFamily(null);
      setFamilyMembers([]);
      // Refresh user so family_group_id is cleared
      await refreshUser();
      toast.success('You have left the family group');
    } catch (err: any) {
      toast.error(err.message || 'Failed to leave family');
      throw err;
    } finally {
      setLoading(false);
    }
  }, [user, refreshUser]);

  const transferAdmin = useCallback(async (newAdminId: string) => {
    if (!user?.family_group_id) return;
    setLoading(true);
    try {
      const data = await apiFetch(`/family/${user.family_group_id}/transfer-admin`, {
        method: 'PUT',
        body: JSON.stringify({ requesterId: user.id, newAdminId }),
      });
      setFamilyMembers(data.members || []);
      // Refresh current user to update their role
      await refreshUser();
      toast.success('Admin role transferred');
    } catch (err: any) {
      toast.error(err.message || 'Failed to transfer admin role');
      throw err;
    } finally {
      setLoading(false);
    }
  }, [user, refreshUser]);

  const loadLists = useCallback(async () => {
    if (!user?.family_group_id) return;
    try {
      const data = await apiFetch(`/lists/${user.family_group_id}`);
      setLists(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Load lists error:', err);
    }
  }, [user?.family_group_id]);

  const createList = useCallback(async (name: string, icon: string, memberIds?: string[]): Promise<GroceryList> => {
    if (!user?.family_group_id) throw new Error('No family group');
    setLoading(true);
    try {
      const data = await apiFetch('/lists', {
        method: 'POST',
        body: JSON.stringify({
          name,
          icon,
          familyGroupId: user.family_group_id,
          createdBy: user.id,
          createdByName: user.name,
          memberIds,
        }),
      });
      setLists(prev => [data, ...prev]);
      return data;
    } catch (err: any) {
      toast.error(err.message || 'Failed to create list');
      throw err;
    } finally {
      setLoading(false);
    }
  }, [user]);

  const updateListMembers = useCallback(async (listId: string, memberIds: string[]) => {
    if (!user?.family_group_id) return;
    try {
      const data = await apiFetch(`/lists/${listId}/members`, {
        method: 'PUT',
        body: JSON.stringify({
          familyGroupId: user.family_group_id,
          requesterId: user.id,
          memberIds,
        }),
      });
      setLists(prev => prev.map(l => l.id === listId ? { ...l, member_ids: data.member_ids } : l));
      toast.success('List members updated');
    } catch (err: any) {
      toast.error(err.message || 'Failed to update list members');
      throw err;
    }
  }, [user]);

  const setListBudget = useCallback(async (listId: string, budget: number | null) => {
    if (!user?.family_group_id) return;
    try {
      const data = await apiFetch(`/lists/${listId}/budget`, {
        method: 'PUT',
        body: JSON.stringify({
          familyGroupId: user.family_group_id,
          requesterId: user.id,
          budget,
        }),
      });
      setLists(prev => prev.map(l => l.id === listId ? { ...l, budget: data.budget } : l));
      toast.success('List budget updated');
    } catch (err: any) {
      toast.error(err.message || 'Failed to update list budget');
      throw err;
    }
  }, [user]);

  const archiveList = useCallback(async (listId: string) => {
    try {
      const list = lists.find(l => l.id === listId);
      await apiFetch(`/lists/${listId}/archive`, {
        method: 'PUT',
        body: JSON.stringify({ familyGroupId: list?.family_group_id }),
      });
      setLists(prev => prev.map(l => l.id === listId ? { ...l, is_archived: true } : l));
    } catch (err: any) {
      toast.error('Failed to archive list');
    }
  }, [lists]);

  const unarchiveList = useCallback(async (listId: string) => {
    try {
      const list = lists.find(l => l.id === listId);
      await apiFetch(`/lists/${listId}/unarchive`, {
        method: 'PUT',
        body: JSON.stringify({ familyGroupId: list?.family_group_id }),
      });
      setLists(prev => prev.map(l => l.id === listId ? { ...l, is_archived: false } : l));
    } catch (err: any) {
      toast.error('Failed to unarchive list');
    }
  }, [lists]);

  const deleteList = useCallback(async (listId: string) => {
    try {
      const list = lists.find(l => l.id === listId);
      const familyGroupId = list?.family_group_id;
      await apiFetch(`/lists/${listId}${familyGroupId ? `?family_group_id=${encodeURIComponent(familyGroupId)}` : ''}`, { method: 'DELETE' });
      setLists(prev => prev.filter(l => l.id !== listId));
      setItems(prev => {
        const next = { ...prev };
        delete next[listId];
        return next;
      });
    } catch (err: any) {
      toast.error('Failed to delete list');
    }
  }, [lists]);

  const loadItems = useCallback(async (listId: string) => {
    try {
      const data = await apiFetch(`/items/${listId}`);
      setItems(prev => ({ ...prev, [listId]: Array.isArray(data) ? data : [] }));
    } catch (err) {
      console.error('Load items error:', err);
    }
  }, []);

  const addItem = useCallback(async (listId: string, item: Partial<GroceryItem>) => {
    if (!user) return;
    try {
      const data = await apiFetch('/items', {
        method: 'POST',
        body: JSON.stringify({
          ...item,
          list_id: listId,
          created_by: user.id,
          created_by_name: user.name,
        }),
      });
      setItems(prev => ({
        ...prev,
        [listId]: [...(prev[listId] || []), data],
      }));
      setLists(prev => prev.map(l =>
        l.id === listId ? { ...l, item_count: (l.item_count || 0) + 1 } : l
      ));
    } catch (err: any) {
      toast.error('Failed to add item');
      throw err;
    }
  }, [user]);

  const addItems = useCallback(async (listId: string, newItems: Partial<GroceryItem>[]) => {
    if (!user) return;
    try {
      const data = await apiFetch('/items/bulk', {
        method: 'POST',
        body: JSON.stringify({
          items: newItems.map(item => ({
            ...item,
            list_id: listId,
            created_by: user.id,
            created_by_name: user.name,
          })),
        }),
      });
      setItems(prev => ({
        ...prev,
        [listId]: [...(prev[listId] || []), ...(data || [])],
      }));
      const purchasedCount = (data || []).filter((i: GroceryItem) => i.is_purchased).length;
      setLists(prev => prev.map(l =>
        l.id === listId ? {
          ...l,
          item_count: (l.item_count || 0) + newItems.length,
          purchased_count: (l.purchased_count || 0) + purchasedCount,
        } : l
      ));
    } catch (err: any) {
      toast.error('Failed to add items');
      throw err;
    }
  }, [user]);

  const togglePurchased = useCallback(async (itemId: string, listId: string) => {
    if (!user) return;
    const listItems = items[listId] || [];
    const item = listItems.find(i => i.id === itemId);
    if (!item) return;

    const newPurchased = !item.is_purchased;

    // Optimistic update
    setItems(prev => ({
      ...prev,
      [listId]: prev[listId]?.map(i =>
        i.id === itemId
          ? {
              ...i,
              is_purchased: newPurchased,
              purchased_by: newPurchased ? user.id : undefined,
              purchased_by_name: newPurchased ? user.name : undefined,
              purchased_at: newPurchased ? new Date().toISOString() : undefined,
            }
          : i
      ) || [],
    }));

    try {
      await apiFetch(`/items/${itemId}/toggle`, {
        method: 'PUT',
        body: JSON.stringify({
          is_purchased: newPurchased,
          purchased_by: newPurchased ? user.id : null,
          purchased_by_name: newPurchased ? user.name : null,
          list_id: listId,
        }),
      });
      setLists(prev => prev.map(l =>
        l.id === listId
          ? { ...l, purchased_count: (l.purchased_count || 0) + (newPurchased ? 1 : -1) }
          : l
      ));
    } catch (err) {
      // Revert on error
      setItems(prev => ({
        ...prev,
        [listId]: prev[listId]?.map(i => i.id === itemId ? item : i) || [],
      }));
      toast.error('Failed to update item');
    }
  }, [user, items]);

  const updateItem = useCallback(async (itemId: string, listId: string, updates: Partial<GroceryItem>) => {
    try {
      await apiFetch(`/items/${itemId}`, {
        method: 'PUT',
        body: JSON.stringify({ ...updates, list_id: listId }),
      });
      setItems(prev => ({
        ...prev,
        [listId]: prev[listId]?.map(i => i.id === itemId ? { ...i, ...updates } : i) || [],
      }));
    } catch (err: any) {
      toast.error('Failed to update item');
    }
  }, []);

  const deleteItem = useCallback(async (itemId: string, listId: string) => {
    try {
      await apiFetch(`/items/${itemId}?list_id=${encodeURIComponent(listId)}`, { method: 'DELETE' });
      setItems(prev => ({
        ...prev,
        [listId]: prev[listId]?.filter(i => i.id !== itemId) || [],
      }));
      setLists(prev => prev.map(l =>
        l.id === listId ? { ...l, item_count: Math.max(0, (l.item_count || 0) - 1) } : l
      ));
    } catch (err: any) {
      toast.error('Failed to delete item');
    }
  }, []);

  const reorderItems = useCallback(async (listId: string, orderedItemIds: string[]) => {
    // Optimistic: reorder local state immediately
    setItems(prev => {
      const current = prev[listId];
      if (!current) return prev;
      const idxMap = new Map(orderedItemIds.map((id, i) => [id, i]));
      const sorted = [...current].sort((a, b) => {
        const ai = idxMap.get(a.id) ?? 999999;
        const bi = idxMap.get(b.id) ?? 999999;
        return ai - bi;
      });
      return { ...prev, [listId]: sorted };
    });

    try {
      await apiFetch('/items/reorder', {
        method: 'PUT',
        body: JSON.stringify({ listId, itemIds: orderedItemIds }),
      });
    } catch (err: any) {
      toast.error('Failed to save item order');
      // Reload to revert
      loadItems(listId);
    }
  }, [loadItems]);

  const loadRecurringSuggestions = useCallback(async () => {
    if (!user?.family_group_id) return;
    try {
      const data = await apiFetch(`/recurring/${user.family_group_id}`);
      setRecurringSuggestions(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Load recurring suggestions error:', err);
    }
  }, [user?.family_group_id]);

  // Resolve a userId to a display name (current member, former member, or "Former Member")
  const getMemberName = useCallback((userId: string): string => {
    const member = familyMembers.find(m => m.id === userId);
    if (member) return member.name;
    const former = formerMembers[userId];
    if (former) return `${former.name} (Former)`;
    return 'Former Member';
  }, [familyMembers, formerMembers]);

  // Supabase Realtime
  useRealtimeKvSync(
    user?.family_group_id ? `lists_rt_${user.family_group_id}` : null,
    user?.family_group_id ? `list:${user.family_group_id}:` : null,
    loadLists,
    { debounceMs: 500, fallbackPollMs: 120000 }
  );

  // Realtime sync for family member changes (removal, role transfer)
  useRealtimeKvSync(
    user?.family_group_id ? `family_rt_${user.family_group_id}` : null,
    user?.family_group_id ? `family_members:${user.family_group_id}` : null,
    loadFamily,
    { debounceMs: 500, fallbackPollMs: 120000 }
  );

  // Initial load
  useEffect(() => {
    if (user?.family_group_id) {
      loadFamily();
      loadLists();
      loadRecurringSuggestions();
      loadUserFamilies();
    }
  }, [user?.family_group_id, loadFamily, loadLists, loadRecurringSuggestions, loadUserFamilies]);

  return (
    <DataContext.Provider value={{
      family, familyMembers, formerMembers, createFamily, joinFamily, loadFamily,
      removeFamilyMember, leaveFamily, transferAdmin,
      userFamilies, switchFamily,
      lists, loadLists, createList, updateListMembers, setListBudget, archiveList, unarchiveList, deleteList,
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