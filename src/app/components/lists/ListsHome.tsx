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
import { GlassArt, GlassTile, artForListIcon } from '../glass/GlassArt';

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
          <h1 className="font-display text-[34px] leading-tight text-foreground">{t('lists.title', language)}</h1>
          <p className="text-sm text-muted-foreground">
            {listsLoaded
              ? t(activeLists.length === 1 ? 'lists.active_count_one' : 'lists.active_count', language).replace('{count}', String(activeLists.length))
              : ' '}
          </p>
        </div>
        <button
          onClick={handleOpenCreate}
          aria-label={t('lists.create', language)}
          className="flex items-center gap-2 h-12 min-w-12 justify-center px-3 sm:px-5 bg-[#1C1C1E] text-white font-medium rounded-full hover:opacity-90 transition-all shadow-[0_10px_24px_rgba(28,28,30,0.25)] dark:ring-1 dark:ring-white/10"
        >
          <Plus className="w-5 h-5 text-[#DCF24A]" strokeWidth={2.5} />
          <span className="hidden sm:inline">{t('lists.create', language)}</span>
        </button>
      </div>

      {/* Predictive List Card */}
      <PredictiveListCard familyGroupId={user?.family_group_id} />

      {/* Family-of-one nudge */}
      {familyMembers.length === 1 && family?.invite_code && (
        <div className="glass rounded-3xl p-4 mb-4">
          <p className="text-sm font-semibold text-foreground mb-0.5">
            👨‍👩‍👧 {t('lists.invite_nudge_title', language)}
          </p>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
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
              className="flex-shrink-0 flex items-center gap-1 px-3.5 py-2 text-xs font-semibold bg-highlight text-highlight-foreground rounded-full hover:opacity-90 transition-opacity"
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
            <div key={i} className="h-[92px] rounded-[28px] glass animate-pulse" />
          ))}
        </div>
      ) : activeLists.length === 0 && !showCreate ? (
        <div className="text-center py-20">
          <div className="flex justify-center mb-4"><GlassTile art="trolley" size={96} /></div>
          <p className="font-display text-2xl text-foreground">{t('lists.empty', language)}</p>
          <button
            onClick={handleOpenCreate}
            className="mt-5 px-6 py-3 bg-primary text-primary-foreground rounded-full font-medium hover:opacity-90 transition-all"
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
                  className="glass w-full flex items-center gap-4 p-4 rounded-[28px] hover:-translate-y-0.5 transition-all text-left group"
                >
                  <GlassTile art={artForListIcon(list.icon)} size={56} />
                  <div className="flex-1 min-w-0">
                    <h3 className="font-display text-xl leading-tight text-foreground truncate">{list.name}</h3>
                    {/* whitespace-nowrap: each fact stays on one line; the row wraps between facts on narrow phones */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground mt-0.5 [&>span]:whitespace-nowrap">
                      <span>{list.item_count || 0} {itemsLabel(list.item_count || 0)}</span>
                      {(list.purchased_count || 0) > 0 && (
                        <>
                          <span className="text-border">|</span>
                          <span className="text-success font-medium">{list.purchased_count} {t('lists.complete', language)}</span>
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
                      <div className="mt-2.5 h-2 bg-muted rounded-full overflow-hidden">
                        <div
                          className="h-full bg-highlight rounded-full transition-all"
                          style={{ width: `${Math.round(((list.purchased_count || 0) / (list.item_count || 1)) * 100)}%` }}
                        />
                      </div>
                    )}
                  </div>
                  <span className="glass-tile w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 bg-[var(--glass-tile)]">
                    <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors" />
                  </span>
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
                  className="glass w-full flex items-center gap-3 p-3 rounded-3xl hover:opacity-90 transition-all text-left opacity-70"
                >
                  <GlassTile art={artForListIcon(list.icon)} size={36} />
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
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/30 backdrop-blur-sm p-4"
            onClick={() => setShowCreate(false)}
          >
            <motion.div
              initial={{ y: 100 }}
              animate={{ y: 0 }}
              exit={{ y: 100 }}
              className="glass-strong rounded-[28px] shadow-2xl w-full max-w-md max-h-[85dvh] flex flex-col"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex items-center justify-between p-5 pb-3 flex-shrink-0">
                <h3 className="font-display text-2xl text-foreground">{t('lists.create', language)}</h3>
                <button
                  onClick={() => setShowCreate(false)}
                  aria-label={t('common.close', language)}
                  className="glass-tile w-9 h-9 flex items-center justify-center rounded-full bg-[var(--glass-tile)] hover:opacity-80"
                >
                  <X className="w-5 h-5 text-muted-foreground" />
                </button>
              </div>

              <form onSubmit={handleCreate} className="p-5 pt-2 space-y-4 overflow-y-auto flex-1">
                <div>
                  <label htmlFor="new-list-name" className="block text-sm font-medium text-foreground/80 mb-1">{t('lists.name', language)}</label>
                  <input
                    id="new-list-name"
                    type="text"
                    value={newListName}
                    onChange={e => setNewListName(e.target.value)}
                    className="w-full px-5 py-3 rounded-full border border-[var(--glass-border)] bg-[var(--glass-tile)] text-foreground focus:border-foreground/40 outline-none"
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
                        aria-pressed={selectedIcon === icon}
                        className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all glass-tile ${
                          selectedIcon === icon
                            ? 'bg-highlight ring-2 ring-[#1C1C1E] dark:ring-[#DCF24A]'
                            : 'bg-[var(--glass-tile)] hover:opacity-80'
                        }`}
                      >
                        <GlassArt art={artForListIcon(icon)} size={34} />
                        <span className="sr-only">{icon}</span>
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
                        className="text-xs text-foreground font-medium underline-offset-2 hover:underline"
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
                              className="flex items-center gap-1.5 px-2.5 py-1 bg-highlight rounded-full text-xs font-medium text-highlight-foreground hover:opacity-90 transition-colors"
                            >
                              <div className="w-5 h-5 rounded-full overflow-hidden flex-shrink-0">
                                {member.avatar ? (
                                  <img src={member.avatar} alt="" className="w-full h-full object-cover" loading="lazy" />
                                ) : (
                                  <div className="w-full h-full bg-[#1C1C1E]/15 flex items-center justify-center text-[#1C1C1E] text-[10px] leading-none font-bold">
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
                          <div className="glass-tile bg-[var(--glass-tile)] rounded-3xl overflow-hidden mt-2">
                            {/* Select all / none */}
                            <div className="flex items-center justify-between px-4 py-2 border-b border-[var(--glass-border)]">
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
                                    isSelected ? 'bg-highlight/25' : 'hover:bg-muted/30'
                                  }`}
                                >
                                  <div className="w-8 h-8 rounded-full overflow-hidden flex-shrink-0">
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
                                  <div className={`w-6 h-6 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all ${
                                    isSelected
                                      ? 'bg-highlight border-highlight'
                                      : 'border-border'
                                  }`}>
                                    {isSelected && <Check className="w-3.5 h-3.5 text-highlight-foreground" strokeWidth={3} />}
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
                  className="w-full py-3.5 bg-primary text-primary-foreground font-semibold rounded-full hover:opacity-90 disabled:opacity-60"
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