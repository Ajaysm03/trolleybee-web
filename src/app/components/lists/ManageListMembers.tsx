import React, { useState, useMemo } from 'react';
import { Drawer } from 'vaul';
import { Check, Archive, ArchiveRestore, Trash2 } from 'lucide-react';
import { useAuth } from '../../lib/AuthContext';
import { useData } from '../../lib/DataContext';
import { t } from '../../lib/i18n';
import type { GroceryList, SupportedLanguage } from '../../lib/types';
import { toast } from 'sonner';
import { GlassTile, artForListIcon } from '../glass/GlassArt';

interface ManageListMembersProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  list: GroceryList;
  language: SupportedLanguage;
  /** Optional list actions shown under the members (only passed to people who may use them). */
  onArchive?: () => void;
  onDelete?: () => void;
}

export function ManageListMembers({ open, onOpenChange, list, language, onArchive, onDelete }: ManageListMembersProps) {
  const { user } = useAuth();
  const { familyMembers, updateListMembers } = useData();
  const [saving, setSaving] = useState(false);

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

  const TINTS = ['#DCF24A', '#F2B6C6', '#BFE0F7', '#F7BE8A', '#CFC6F2', '#CFE2B0'];
  // Owner first, then you, then everyone else
  const orderedMembers = [...familyMembers].sort((a, b) => {
    const rank = (id: string) => (id === list.created_by ? 0 : id === user?.id ? 1 : 2);
    return rank(a.id) - rank(b.id);
  });
  const rowClass = 'w-full min-h-14 flex items-center gap-3 text-base font-medium border-b border-foreground/[0.08] last:border-b-0';

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 bg-[rgba(28,28,30,0.22)] z-50" />
        <Drawer.Content
          className="fixed z-50 left-2 right-2 bottom-[max(0.5rem,env(safe-area-inset-bottom))] sm:left-1/2 sm:right-auto sm:w-[460px] sm:-translate-x-1/2 outline-none"
          aria-describedby={undefined}
        >
          <div className="glass-strong rounded-[36px] shadow-[0_-10px_40px_rgba(90,46,16,0.12)] max-h-[calc(100dvh-92px)] flex flex-col">
            {/* Drag handle */}
            <div className="flex justify-center pt-2.5 pb-1 flex-shrink-0">
              <div className="w-10 h-[5px] rounded-full bg-foreground/20" />
            </div>

            <div className="px-[18px] pb-[18px] overflow-y-auto flex-1 flex flex-col gap-3.5">
              {/* Header: list art · title · who can change it */}
              <div className="flex items-center gap-3 pt-1">
                <GlassTile art={artForListIcon(list.icon)} size={58} radius={20} className="shadow-[0_8px_18px_rgba(120,70,80,0.12)]" />
                <div className="flex-1 min-w-0">
                  <Drawer.Title className="text-2xl leading-[1.1] font-light tracking-[-0.02em] text-foreground">
                    {t(canManage ? 'lists.manage_members' : 'lists.view_members', language)}
                  </Drawer.Title>
                  <p className="mt-1 text-[13px] leading-[1.35] text-muted-foreground">
                    {canManage ? list.name : t('lists.manage_members_denied', language)}
                  </p>
                </div>
              </div>

              {/* Everyone in the family, with a switch for access to this list */}
              <ul className="m-0 px-3.5 py-1 list-none rounded-[26px] bg-white/60 dark:bg-white/[0.06] border border-[var(--glass-border)] flex flex-col">
                {orderedMembers.map((member, index) => {
                  const isSelf = member.id === user?.id;
                  const isOwner = member.id === list.created_by;
                  const on = currentMemberIds.includes(member.id);
                  // Same rules as before: the owner and you can't be switched off; only managers can change access.
                  const fixed = !canManage || isOwner || (on && isSelf);
                  const labelId = `list-member-${list.id}-${member.id}`;
                  const role = isOwner
                    ? t('lists.list_owner', language)
                    : member.role === 'admin' ? t('family.admin', language) : t('family.member', language);

                  return (
                    <li key={member.id} className="min-h-16 flex items-center gap-3 border-b border-foreground/[0.08] last:border-b-0">
                      <span
                        aria-hidden="true"
                        className="flex-shrink-0 w-10 h-10 rounded-full border-2 border-white dark:border-white/20 overflow-hidden flex items-center justify-center text-sm font-semibold text-[#1C1C1E]"
                        style={{ background: TINTS[index % TINTS.length] }}
                      >
                        {member.avatar ? (
                          <img src={member.avatar} alt="" className="w-full h-full object-cover" loading="lazy" />
                        ) : (
                          member.name?.charAt(0)?.toUpperCase()
                        )}
                      </span>
                      <span className="flex-1 min-w-0 flex flex-col" title={member.email}>
                        <span id={labelId} className="text-base font-medium text-foreground truncate">
                          {member.name}
                          {isSelf && <span className="text-muted-foreground font-normal"> {t('lists.you', language)}</span>}
                        </span>
                        <span className="text-[13px] text-muted-foreground truncate">{role}</span>
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={on}
                        aria-labelledby={labelId}
                        aria-disabled={fixed || saving}
                        title={
                          isOwner && canManage
                            ? t('lists.cannot_remove_owner', language)
                            : on ? t('lists.remove_from_list', language) : t('lists.add_members', language)
                        }
                        onClick={() => {
                          if (saving) return;
                          if (isOwner && canManage && on) {
                            toast.error(t('lists.cannot_remove_owner', language));
                            return;
                          }
                          if (fixed) return;
                          if (on) handleRemoveMember(member.id);
                          else handleAddMember(member.id);
                        }}
                        className={`flex-shrink-0 w-14 h-11 flex items-center justify-center ${fixed ? 'cursor-default' : 'cursor-pointer'}`}
                      >
                        <span
                          className={`w-[52px] h-8 p-[3px] rounded-full flex transition-colors duration-200 ${
                            on ? 'bg-[#1C1C1E] justify-end dark:ring-1 dark:ring-white/20' : 'bg-foreground/[0.16] justify-start'
                          } ${fixed ? 'opacity-60' : ''}`}
                        >
                          <span className={`w-[26px] h-[26px] rounded-full shadow-[0_2px_6px_rgba(28,28,30,0.25)] ${on ? 'bg-[#DCF24A]' : 'bg-white'}`} />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="-mt-1 mx-1 text-[13px] text-muted-foreground">
                {sharedWithEveryone
                  ? t('lists.all_members', language)
                  : `${currentMemberIds.length} ${t('lists.member_access', language)}`}
                {canManage && availableMembers.length > 0 && ` · ${t('lists.available_count', language).replace('{count}', String(availableMembers.length))}`}
              </p>

              {/* List actions */}
              {(onArchive || onDelete) && (
                <div className="px-3.5 py-1 rounded-[26px] bg-white/60 dark:bg-white/[0.06] border border-[var(--glass-border)] flex flex-col">
                  {onArchive && (
                    <button type="button" onClick={() => { onOpenChange(false); onArchive(); }} className={`${rowClass} text-foreground`}>
                      {list.is_archived ? <ArchiveRestore className="w-5 h-5" /> : <Archive className="w-5 h-5" />}
                      <span className="flex-1 text-left">{t(list.is_archived ? 'lists.unarchive' : 'lists.archive', language)}</span>
                    </button>
                  )}
                  {onDelete && (
                    <button type="button" onClick={() => { onOpenChange(false); onDelete(); }} className={`${rowClass} text-destructive`}>
                      <Trash2 className="w-5 h-5" />
                      <span className="flex-1 text-left">{t('lists.delete', language)}</span>
                    </button>
                  )}
                </div>
              )}

              <Drawer.Close className="mt-1 h-14 pl-[22px] pr-1.5 rounded-full bg-[#1C1C1E] text-white dark:ring-1 dark:ring-white/15 flex items-center justify-between text-base font-medium hover:opacity-90">
                {t('common.done', language)}
                <span className="w-11 h-11 rounded-full bg-[#DCF24A] text-[#1C1C1E] flex items-center justify-center">
                  <Check className="w-5 h-5" strokeWidth={2.2} />
                </span>
              </Drawer.Close>
            </div>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
