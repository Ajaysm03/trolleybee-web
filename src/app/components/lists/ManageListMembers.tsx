import React, { useState, useMemo } from 'react';
import { Drawer } from 'vaul';
import { Users, UserMinus, Check, Plus, Crown } from 'lucide-react';
import { useAuth } from '../../lib/AuthContext';
import { useData } from '../../lib/DataContext';
import { t } from '../../lib/i18n';
import type { GroceryList, SupportedLanguage } from '../../lib/types';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'sonner';
import { GlassTile, artForListIcon } from '../glass/GlassArt';

interface ManageListMembersProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  list: GroceryList;
  language: SupportedLanguage;
}

export function ManageListMembers({ open, onOpenChange, list, language }: ManageListMembersProps) {
  const { user } = useAuth();
  const { familyMembers, updateListMembers } = useData();
  const [saving, setSaving] = useState(false);
  const [showAddPicker, setShowAddPicker] = useState(false);

  // An empty member_ids means the list is shared with the whole family, so
  // every family member is a current member. Edits start from that full set
  // so removing one person doesn't accidentally hide the list from everyone else.
  const sharedWithEveryone = !list.member_ids || list.member_ids.length === 0;
  const currentMemberIds = useMemo(
    () => (sharedWithEveryone ? familyMembers.map(m => m.id) : list.member_ids!),
    [sharedWithEveryone, familyMembers, list.member_ids]
  );
  const isCreator = user?.id === list.created_by;
  const isAdmin = user?.role === 'admin';
  const canManage = isCreator || isAdmin;

  // Members currently on this list
  const listMembers = useMemo(() => {
    return familyMembers.filter(m => currentMemberIds.includes(m.id));
  }, [familyMembers, currentMemberIds]);

  // Members NOT on this list (available to add)
  const availableMembers = useMemo(() => {
    return familyMembers.filter(m => !currentMemberIds.includes(m.id));
  }, [familyMembers, currentMemberIds]);

  const handleRemoveMember = async (memberId: string) => {
    if (!canManage) return;
    // Cannot remove the list creator
    if (memberId === list.created_by) {
      toast.error(t('lists.cannot_remove_owner', language));
      return;
    }
    setSaving(true);
    try {
      const newIds = currentMemberIds.filter(id => id !== memberId);
      // Always keep the owner on the list.
      if (list.created_by && !newIds.includes(list.created_by)) newIds.push(list.created_by);
      await updateListMembers(list.id, newIds);
    } catch {
      // handled in context
    } finally {
      setSaving(false);
    }
  };

  const handleAddMember = async (memberId: string) => {
    if (!canManage) return;
    setSaving(true);
    try {
      const newIds = currentMemberIds.includes(memberId) ? currentMemberIds : [...currentMemberIds, memberId];
      await updateListMembers(list.id, newIds);
    } catch {
      // handled in context
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 bg-black/30 backdrop-blur-sm z-50" />
        <Drawer.Content className="fixed bottom-0 left-0 right-0 z-50 outline-none" aria-describedby={undefined}>
          <div className="glass-strong rounded-t-[28px] shadow-2xl pb-[env(safe-area-inset-bottom)] max-h-[80dvh] flex flex-col">
            {/* Drag handle */}
            <div className="flex justify-center pt-3 pb-1 flex-shrink-0">
              <div className="w-10 h-1 rounded-full bg-muted-foreground/30" />
            </div>

            <Drawer.Title className="text-center font-display text-2xl text-foreground pb-2 flex-shrink-0">
              <div className="flex items-center justify-center gap-2">
                <Users className="w-5 h-5 text-foreground" />
                {t('lists.manage_members', language)}
              </div>
            </Drawer.Title>

            <div className="px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] overflow-y-auto flex-1">
              {/* List info */}
              <div className="glass flex items-center gap-3 mb-4 p-3 rounded-3xl">
                <GlassTile art={artForListIcon(list.icon)} size={40} />
                <span className="font-display text-lg text-foreground">{list.name}</span>
                <span className="text-xs text-muted-foreground ml-auto">
                  {sharedWithEveryone
                    ? t('lists.all_members', language)
                    : `${currentMemberIds.length} ${t('lists.member_access', language)}`}
                </span>
              </div>

              {/* Current Members */}
              <div className="space-y-1.5 mb-4">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider px-1 mb-2">
                  {t('lists.current_members', language)}
                </p>
                {listMembers.map(member => {
                  const isSelf = member.id === user?.id;
                  const isOwner = member.id === list.created_by;
                  const canRemoveThis = canManage && !isOwner && !isSelf;

                  return (
                    <motion.div
                      key={member.id}
                      layout
                      className="glass flex items-center gap-3 p-2.5 rounded-3xl"
                    >
                      <div className="w-9 h-9 rounded-full overflow-hidden flex-shrink-0">
                        {member.avatar ? (
                          <img src={member.avatar} alt="" className="w-full h-full object-cover" loading="lazy" />
                        ) : (
                          <div className="w-full h-full bg-muted flex items-center justify-center text-foreground text-xs font-bold">
                            {member.name?.charAt(0)?.toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-foreground truncate">
                          {member.name}
                          {isSelf && <span className="text-xs text-muted-foreground ml-1">{t('lists.you', language)}</span>}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">{member.email}</p>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {isOwner && (
                          <span className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-highlight text-highlight-foreground font-medium">
                            <Crown className="w-3 h-3" />
                            {t('lists.list_owner', language)}
                          </span>
                        )}
                        {canRemoveThis && (
                          <button
                            onClick={() => handleRemoveMember(member.id)}
                            disabled={saving}
                            className="p-2 rounded-full hover:bg-destructive/10 text-destructive transition-colors disabled:opacity-50"
                            title={t('lists.remove_from_list', language)}
                            aria-label={`${t('lists.remove_from_list', language)}: ${member.name}`}
                          >
                            <UserMinus className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </div>

              {/* Add Members */}
              {canManage && availableMembers.length > 0 && (
                <div>
                  <button
                    onClick={() => setShowAddPicker(!showAddPicker)}
                    className="flex items-center gap-2 text-sm font-medium text-foreground hover:opacity-80 mb-2 px-1"
                  >
                    <Plus className="w-4 h-4" />
                    {t('lists.add_members', language)} ({t('lists.available_count', language).replace('{count}', String(availableMembers.length))})
                  </button>

                  <AnimatePresence initial={false}>
                    {showAddPicker && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden"
                      >
                        <div className="space-y-1.5">
                          {availableMembers.map(member => (
                            <button
                              key={member.id}
                              onClick={() => handleAddMember(member.id)}
                              disabled={saving}
                              className="w-full flex items-center gap-3 p-2.5 rounded-3xl border border-dashed border-foreground/20 hover:border-foreground/40 hover:bg-highlight/20 transition-all disabled:opacity-50"
                            >
                              <div className="w-9 h-9 rounded-full overflow-hidden flex-shrink-0">
                                {member.avatar ? (
                                  <img src={member.avatar} alt="" className="w-full h-full object-cover" loading="lazy" />
                                ) : (
                                  <div className="w-full h-full bg-muted flex items-center justify-center text-foreground text-xs font-bold">
                                    {member.name?.charAt(0)?.toUpperCase()}
                                  </div>
                                )}
                              </div>
                              <div className="flex-1 text-left min-w-0">
                                <p className="text-sm font-medium text-foreground truncate">{member.name}</p>
                                <p className="text-xs text-muted-foreground truncate">{member.email}</p>
                              </div>
                              <div className="w-8 h-8 rounded-full bg-[#1C1C1E] flex items-center justify-center flex-shrink-0 dark:ring-1 dark:ring-white/10">
                                <Plus className="w-4 h-4 text-[#DCF24A]" />
                              </div>
                            </button>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}

              {/* No permission notice */}
              {!canManage && (
                <p className="text-xs text-muted-foreground text-center mt-4 px-4">
                  {t('lists.manage_members_denied', language)}
                </p>
              )}
            </div>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
