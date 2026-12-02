import React, { useState, useMemo } from 'react';
import { Plus, Archive, ChevronRight, X, Users, Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import { useNavigate } from 'react-router';
import { useAuth } from '../../lib/AuthContext';
import { useData } from '../../lib/DataContext';
import { useLanguage } from '../../lib/LanguageContext';
import { t } from '../../lib/i18n';
import { LIST_ICONS } from '../../lib/types';
import type { GroceryList } from '../../lib/types';
import { motion, AnimatePresence } from 'motion/react';
import { BudgetIndicator } from './BudgetTracker';
import { OnboardingTutorial, useOnboarding } from '../onboarding/OnboardingTutorial';
import { PredictiveListCard } from './PredictiveListCard';

export function ListsHome() {
  const { user } = useAuth();
  const { lists, listsLoaded, createList, familyMembers, family } = useData();
  const { language } = useLanguage();
  const navigate = useNavigate();
  // "1 item" / "2 items" (other languages use the same word for both)
  const itemsLabel = (n: number) => (n === 1 && language === 'en' ? 'item' : t('lists.items', language));
  const [showCreate, setShowCreate] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [selectedIcon, setSelectedIcon] = useState('🛒');
  const [creating, setCreating] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  // Member selection for new list
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [showMemberPicker, setShowMemberPicker] = useState(false);
  // Onboarding
  const { showOnboarding, completeOnboarding } = useOnboarding();

  // Filter lists: show all lists where user is in member_ids, or lists without member_ids (backward compat)
  const userVisibleLists = useMemo(() => {
    if (!user) return lists;
    return lists.filter(list => {
      // Legacy lists without member_ids — visible to all
      if (!list.member_ids || list.member_ids.length === 0) return true;
      // User is in member_ids
      if (list.member_ids.includes(user.id)) return true;
      // Admin can see all lists
      if (user.role === 'admin') return true;
      return false;
    });
  }, [lists, user]);

  const { activeLists, archivedLists } = useMemo(() => {
    const active: GroceryList[] = [];
    const archived: GroceryList[] = [];
    for (const list of userVisibleLists) {
      if (list.is_archived) {
        archived.push(list);
      } else {
        active.push(list);
      }
    }
    return { activeLists: active, archivedLists: archived };
  }, [userVisibleLists]);

  // Other family members (not the current user)
  const otherMembers = useMemo(() => {
    if (!user) return [];
    return familyMembers.filter(m => m.id !== user.id);
  }, [familyMembers, user]);

  const toggleMember = (memberId: string) => {
    setSelectedMemberIds(prev =>
      prev.includes(memberId)
        ? prev.filter(id => id !== memberId)
        : [...prev, memberId]
    );
  };

  const selectAllMembers = () => {
    setSelectedMemberIds(otherMembers.map(m => m.id));
  };

  const deselectAllMembers = () => {
    setSelectedMemberIds([]);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListName.trim() || creating || !user) return;
    setCreating(true);
    try {
      // Always include the creator; add selected members
      const memberIds = [user.id, ...selectedMemberIds];
      const newList = await createList(newListName.trim(), selectedIcon, memberIds);
      setShowCreate(false);
      setNewListName('');
      setSelectedIcon('🛒');
      setSelectedMemberIds([]);
      setShowMemberPicker(false);
      navigate(`/lists/${newList.id}`);
    } catch (err) {
      // handled in context
    } finally {
      setCreating(false);
    }
  };

  const handleOpenCreate = () => {
    setShowCreate(true);
    setSelectedMemberIds([]);
    setShowMemberPicker(false);
  };

  // Resolve member name for list cards
  const getMemberCount = (list: GroceryList) => {
    if (!list.member_ids || list.member_ids.length === 0) return null;
    return list.member_ids.length;
  };

  return (
    <div className="p-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">{t('lists.title', language)}</h1>
          <p className="text-sm text-muted-foreground">
            {listsLoaded
              ? t(activeLists.length === 1 ? 'lists.active_count_one' : 'lists.active_count', language).replace('{count}', String(activeLists.length))
              : ' '}
          </p>
        </div>
        <button
          onClick={handleOpenCreate}
          aria-label={t('lists.create', language)}
          className="flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground font-medium rounded-xl hover:bg-primary-hover transition-all shadow-md"
        >
          <Plus className="w-4 h-4" />
          <span className="hidden sm:inline">{t('lists.create', language)}</span>
        </button>
      </div>

      {/* Predictive List Card */}
      <PredictiveListCard familyGroupId={user?.family_group_id} />

      {/* Family-of-one nudge */}
      {familyMembers.length === 1 && family?.invite_code && (
        <div className="bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-800 rounded-xl p-3 mb-4">
          <p className="text-sm font-semibold text-green-800 dark:text-green-300 mb-0.5">
            👨‍👩‍👧 {t('lists.invite_nudge_title', language)}
          </p>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-green-700 dark:text-green-400">
              {t('lists.invite_nudge_desc', language)} <span className="font-mono font-bold">{family.invite_code}</span>
            </p>
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(family.invite_code);
                  toast.success(t('family.copied', language));
                } catch {
                  toast.error(t('lists.copy_failed', language));
                }
              }}
              className="flex-shrink-0 flex items-center gap-1 px-3 py-2 text-xs font-semibold bg-green-100 dark:bg-green-900/40 text-green-800 dark:text-green-300 rounded-lg hover:bg-green-200 dark:hover:bg-green-900/60 transition-colors"
            >
              <Copy className="w-3.5 h-3.5" /> {t('lists.copy', language)}
            </button>
          </div>
        </div>
      )}

      {/* Active Lists — placeholders until the first load finishes, so "No lists yet" never flashes */}
      {!listsLoaded ? (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2" role="status" aria-live="polite" aria-busy="true" aria-label={t('common.loading', language)}>
          {[0, 1, 2].map(i => (
            <div key={i} className="h-[88px] rounded-2xl bg-card border border-border animate-pulse" />
          ))}
        </div>
      ) : activeLists.length === 0 && !showCreate ? (
        <div className="text-center py-20">
          <div className="text-6xl mb-4">🛒</div>
          <p className="text-lg font-medium text-muted-foreground">{t('lists.empty', language)}</p>
          <button
            onClick={handleOpenCreate}
            className="mt-4 px-6 py-3 bg-primary text-primary-foreground rounded-xl font-medium hover:bg-primary-hover transition-all"
          >
            {t('lists.create', language)}
          </button>
        </div>
      ) : (
        // grid-cols-1 = minmax(0,1fr): cards shrink to the screen and long names get "…"
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          <AnimatePresence>
            {activeLists.map(list => {
              const memberCount = getMemberCount(list);
              return (
                <motion.button
                  key={list.id}
                  layout
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -100 }}
                  onClick={() => navigate(`/lists/${list.id}`)}
                  className="w-full flex items-center gap-4 p-4 bg-card rounded-2xl shadow-sm border border-border hover:shadow-md hover:border-primary/30 transition-all text-left group"
                >
                  <div className="w-12 h-12 rounded-xl bg-primary/10 dark:bg-primary/10 flex items-center justify-center text-2xl flex-shrink-0">
                    {list.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-foreground truncate">{list.name}</h3>
                    {/* whitespace-nowrap: each fact stays on one line; the row wraps between facts on narrow phones */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground mt-0.5 [&>span]:whitespace-nowrap">
                      <span>{list.item_count || 0} {itemsLabel(list.item_count || 0)}</span>
                      {(list.purchased_count || 0) > 0 && (
                        <>
                          <span className="text-border">|</span>
                          <span className="text-green-500">{list.purchased_count} {t('lists.complete', language)}</span>
                        </>
                      )}
                      {memberCount && memberCount > 1 && (
                        <>
                          <span className="text-border">|</span>
                          <span className="flex items-center gap-0.5">
                            <Users className="w-3 h-3" />
                            {memberCount}
                          </span>
                        </>
                      )}
                      {list.budget && list.budget > 0 && (
                        <>
                          <span className="text-border">|</span>
                          <BudgetIndicator list={list} />
                        </>
                      )}
                    </div>
                    {(list.item_count || 0) > 0 && (
                      <div className="mt-2 h-1.5 bg-muted rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-green-400 to-emerald-500 rounded-full transition-all"
                          style={{ width: `${Math.round(((list.purchased_count || 0) / (list.item_count || 1)) * 100)}%` }}
                        />
                      </div>
                    )}
                  </div>
                  <ChevronRight className="w-5 h-5 text-muted-foreground/50 group-hover:text-primary transition-colors flex-shrink-0" />
                </motion.button>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Archived Lists */}
      {archivedLists.length > 0 && (
        <div className="mt-8">
          <button
            onClick={() => setShowArchived(!showArchived)}
            className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground mb-3"
          >
            <Archive className="w-4 h-4" />
            {t('lists.archived', language)} ({archivedLists.length})
            <ChevronRight className={`w-4 h-4 transition-transform ${showArchived ? 'rotate-90' : ''}`} />
          </button>

          {showArchived && (
            <div className="grid gap-2">
              {archivedLists.map(list => (
                <button
                  key={list.id}
                  onClick={() => navigate(`/lists/${list.id}`)}
                  className="w-full flex items-center gap-3 p-3 bg-muted/50 rounded-xl hover:bg-muted transition-all text-left opacity-70"
                >
                  <span className="text-lg">{list.icon}</span>
                  <div className="flex-1">
                    <span className="text-sm font-medium text-muted-foreground">{list.name}</span>
                    <span className="text-xs text-muted-foreground/70 ml-2">{list.item_count || 0} {itemsLabel(list.item_count || 0)}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Create List Dialog */}
      <AnimatePresence>
        {showCreate && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-4"
            onClick={() => setShowCreate(false)}
          >
            <motion.div
              initial={{ y: 100 }}
              animate={{ y: 0 }}
              exit={{ y: 100 }}
              className="bg-card rounded-2xl shadow-2xl w-full max-w-md border border-border max-h-[85dvh] flex flex-col"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between p-4 border-b border-border flex-shrink-0">
                <h3 className="text-lg font-semibold text-foreground">{t('lists.create', language)}</h3>
                <button
                  onClick={() => setShowCreate(false)}
                  aria-label={t('common.close', language)}
                  className="p-1 rounded-lg hover:bg-muted"
                >
                  <X className="w-5 h-5 text-muted-foreground" />
                </button>
              </div>

              <form onSubmit={handleCreate} className="p-4 space-y-4 overflow-y-auto flex-1">
                <div>
                  <label htmlFor="new-list-name" className="block text-sm font-medium text-foreground/80 mb-1">{t('lists.name', language)}</label>
                  <input
                    id="new-list-name"
                    type="text"
                    value={newListName}
                    onChange={e => setNewListName(e.target.value)}
                    className="w-full px-4 py-3 rounded-xl border border-border bg-input-background text-foreground focus:bg-card focus:border-primary outline-none"
                    placeholder={t('lists.name_placeholder', language)}
                    autoFocus
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-foreground/80 mb-2">{t('lists.icon', language)}</label>
                  <div className="flex flex-wrap gap-2">
                    {LIST_ICONS.map(icon => (
                      <button
                        key={icon}
                        type="button"
                        onClick={() => setSelectedIcon(icon)}
                        className={`w-10 h-10 rounded-lg text-xl flex items-center justify-center transition-all ${
                          selectedIcon === icon
                            ? 'bg-primary/20 dark:bg-primary/20 ring-2 ring-primary'
                            : 'bg-muted/50 hover:bg-muted'
                        }`}
                      >
                        {icon}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Member Selection */}
                {otherMembers.length > 0 && (
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="text-sm font-medium text-foreground/80 flex items-center gap-1.5">
                        <Users className="w-4 h-4" />
                        {t('lists.add_members', language)}
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowMemberPicker(!showMemberPicker)}
                        className="text-xs text-primary font-medium hover:text-primary-hover"
                      >
                        {showMemberPicker
                          ? t('lists.hide', language)
                          : t('lists.select_count', language).replace('{count}', String(selectedMemberIds.length))}
                      </button>
                    </div>

                    {/* Selected member avatars preview */}
                    {selectedMemberIds.length > 0 && !showMemberPicker && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {selectedMemberIds.map(id => {
                          const member = familyMembers.find(m => m.id === id);
                          if (!member) return null;
                          return (
                            <button
                              key={id}
                              type="button"
                              onClick={() => toggleMember(id)}
                              aria-label={`${t('lists.remove_from_list', language)}: ${member.name}`}
                              className="flex items-center gap-1.5 px-2.5 py-1 bg-primary/10 dark:bg-primary/10 rounded-full text-xs font-medium text-primary hover:bg-primary/20 transition-colors"
                            >
                              <div className="w-5 h-5 rounded-full overflow-hidden flex-shrink-0">
                                {member.avatar ? (
                                  <img src={member.avatar} alt="" className="w-full h-full object-cover" loading="lazy" />
                                ) : (
                                  <div className="w-full h-full bg-primary/30 flex items-center justify-center text-primary text-[10px] leading-none font-bold">
                                    {member.name?.charAt(0)?.toUpperCase()}
                                  </div>
                                )}
                              </div>
                              {member.name?.split(' ')[0]}
                              <X className="w-3 h-3" />
                            </button>
                          );
                        })}
                      </div>
                    )}

                    <AnimatePresence initial={false}>
                      {showMemberPicker && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="overflow-hidden"
                        >
                          <div className="border border-border rounded-xl overflow-hidden mt-2">
                            {/* Select all / none */}
                            <div className="flex items-center justify-between px-3 py-2 bg-muted/30 border-b border-border">
                              <span className="text-xs text-muted-foreground">{t('lists.all_members', language)}</span>
                              <button
                                type="button"
                                onClick={selectedMemberIds.length === otherMembers.length ? deselectAllMembers : selectAllMembers}
                                className="text-xs text-primary font-medium"
                              >
                                {selectedMemberIds.length === otherMembers.length ? t('lists.deselect_all', language) : t('lists.select_all', language)}
                              </button>
                            </div>

                            {otherMembers.map(member => {
                              const isSelected = selectedMemberIds.includes(member.id);
                              return (
                                <button
                                  key={member.id}
                                  type="button"
                                  onClick={() => toggleMember(member.id)}
                                  className={`w-full flex items-center gap-3 px-3 py-2.5 transition-colors ${
                                    isSelected ? 'bg-primary/5 dark:bg-primary/10' : 'hover:bg-muted/30'
                                  }`}
                                >
                                  <div className="w-8 h-8 rounded-full overflow-hidden flex-shrink-0">
                                    {member.avatar ? (
                                      <img src={member.avatar} alt="" className="w-full h-full object-cover" loading="lazy" />
                                    ) : (
                                      <div className="w-full h-full bg-gradient-to-br from-gray-300 to-gray-400 dark:from-gray-600 dark:to-gray-700 flex items-center justify-center text-white text-xs font-bold">
                                        {member.name?.charAt(0)?.toUpperCase()}
                                      </div>
                                    )}
                                  </div>
                                  <div className="flex-1 text-left min-w-0">
                                    <p className="text-sm font-medium text-foreground truncate">{member.name}</p>
                                    <p className="text-xs text-muted-foreground truncate">{member.email}</p>
                                  </div>
                                  <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-all ${
                                    isSelected
                                      ? 'bg-primary border-primary'
                                      : 'border-border'
                                  }`}>
                                    {isSelected && <Check className="w-3.5 h-3.5 text-primary-foreground" />}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!newListName.trim() || creating}
                  className="w-full py-3 bg-primary text-primary-foreground font-semibold rounded-xl hover:bg-primary-hover disabled:opacity-60"
                >
                  {creating ? t('common.loading', language) : t('lists.create', language)}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Onboarding Tutorial */}
      <OnboardingTutorial open={showOnboarding} onComplete={completeOnboarding} />
    </div>
  );
}