import React, { useState, useMemo } from 'react';
import { Plus, X, Users, Copy, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { useNavigate } from 'react-router';
import { useAuth } from '../../lib/AuthContext';
import { useData } from '../../lib/DataContext';
import { useLanguage } from '../../lib/LanguageContext';
import { useCurrency } from '../../lib/currencyContext';
import { t } from '../../lib/i18n';
import { LIST_ICONS } from '../../lib/types';
import type { GroceryList, SupportedLanguage, User } from '../../lib/types';
import { motion, AnimatePresence } from 'motion/react';
import { BudgetIndicator } from './BudgetTracker';
import { OnboardingTutorial, useOnboarding } from '../onboarding/OnboardingTutorial';
import { PredictiveListCard } from './PredictiveListCard';
import { GlassArt, GlassTile, artForListIcon, ART_GLOW } from '../glass/GlassArt';
import { GlassBasket } from '../glass/GlassBasket';

type ListFilter = 'active' | 'archived';

/** Soft colour behind a member's initial (cycled by position). */
const MEMBER_TINTS = ['#F8D9C4', '#CFC6F2', '#F6E08A', '#F7B4CB', '#CFE2B0', '#BFE0F7'];

/** Dark "primary" pill used for the New list / Create list buttons. */
const DARK_PILL = 'bg-[#1C1C1E] text-white dark:ring-1 dark:ring-white/15';

function Avatar({ member, size, index, className = '' }: { member: User; size: number; index: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`flex items-center justify-center rounded-full overflow-hidden flex-shrink-0 text-[#1C1C1E] font-semibold ${className}`}
      style={{ width: size, height: size, background: MEMBER_TINTS[index % MEMBER_TINTS.length], fontSize: Math.round(size * 0.4) }}
    >
      {member.avatar ? (
        <img src={member.avatar} alt="" className="w-full h-full object-cover" loading="lazy" />
      ) : (
        member.name?.charAt(0)?.toUpperCase()
      )}
    </span>
  );
}

export function ListsHome() {
  const { user } = useAuth();
  const { lists, listsLoaded, createList, setListBudget, familyMembers, family } = useData();
  const { language } = useLanguage();
  const { currencySymbol } = useCurrency();
  const navigate = useNavigate();
  // "1 item" / "2 items" (other languages use the same word for both)
  const itemsLabel = (n: number) => (n === 1 && language === 'en' ? 'item' : t('lists.items', language));
  const [showCreate, setShowCreate] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [selectedIcon, setSelectedIcon] = useState('🛒');
  const [newListBudget, setNewListBudget] = useState('');
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState<ListFilter>('active');
  // Member selection for new list
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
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

  // If the last archived list is restored, fall back to the active filter.
  const currentFilter: ListFilter = filter === 'archived' && archivedLists.length === 0 ? 'active' : filter;
  const shownLists = currentFilter === 'archived' ? archivedLists : activeLists;

  // Other family members (not the current user)
  const otherMembers = useMemo(() => {
    if (!user) return [];
    return familyMembers.filter(m => m.id !== user.id);
  }, [familyMembers, user]);

  // Week progress across active lists (desktop overview panel)
  const totals = useMemo(() => {
    let items = 0;
    let purchased = 0;
    for (const l of activeLists) {
      items += l.item_count || 0;
      purchased += l.purchased_count || 0;
    }
    return { items, purchased };
  }, [activeLists]);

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
      // Optional budget: the creator may always set it on their own list
      const budget = parseFloat(newListBudget);
      if (budget > 0) {
        try {
          await setListBudget(newList.id, budget);
        } catch {
          // handled in context; the list itself was created
        }
      }
      setShowCreate(false);
      setNewListName('');
      setSelectedIcon('🛒');
      setNewListBudget('');
      setSelectedMemberIds([]);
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
  };

  // Resolve member name for list cards
  const getMemberCount = (list: GroceryList) => {
    if (!list.member_ids || list.member_ids.length === 0) return null;
    return list.member_ids.length;
  };

  // First names of the other people on a shared list: "Rahul, Amma +2"
  const getMemberNames = (list: GroceryList) => {
    if (!list.member_ids || list.member_ids.length < 2) return null;
    const names = list.member_ids
      .filter(id => id !== user?.id)
      .map(id => familyMembers.find(m => m.id === id)?.name?.split(' ')[0])
      .filter(Boolean) as string[];
    if (names.length === 0) return null;
    const shown = names.slice(0, 2).join(', ');
    return names.length > 2 ? `${shown} +${names.length - 2}` : shown;
  };

  const copyInviteCode = async () => {
    if (!family?.invite_code) return;
    try {
      await navigator.clipboard.writeText(family.invite_code);
      toast.success(t('family.copied', language));
    } catch {
      toast.error(t('lists.copy_failed', language));
    }
  };

  const listCountText = t(activeLists.length === 1 ? 'lists.active_count_one' : 'lists.active_count', language)
    .replace('{count}', String(activeLists.length));
  const showEmpty = listsLoaded && activeLists.length === 0 && currentFilter === 'active';

  return (
    <div className="px-4 pt-2 xl:px-5 xl:pt-0 xl:pb-8 xl:flex xl:gap-6 xl:items-start">
      <div className="flex flex-col gap-3.5 xl:gap-6 xl:flex-1 xl:min-w-0">
        {/* Title block */}
        <div className="px-1 flex items-end justify-between gap-4">
          <div className="min-w-0">
            {/* Phone: family name above the title */}
            {family?.name && <p className="text-sm text-muted-foreground truncate xl:hidden">{family.name}</p>}
            <h1 className="page-title mt-0.5 xl:mt-0">{t('lists.title', language)}</h1>
            {/* Desktop: "Family name · 4 active lists" under the title */}
            <p className="hidden xl:block mt-2 text-[15px] text-muted-foreground">
              {family?.name && <span className="font-display text-[17px] text-foreground">{family.name}</span>}
              {family?.name && listsLoaded && ' · '}
              {listsLoaded ? listCountText : ' '}
            </p>
          </div>
          {/* Desktop "New list" pill */}
          <button
            onClick={handleOpenCreate}
            className={`hidden xl:flex flex-shrink-0 items-center gap-3.5 h-14 pl-[22px] pr-1.5 rounded-full text-base font-medium shadow-[0_14px_30px_rgba(28,28,30,0.22)] hover:opacity-90 transition-opacity ${DARK_PILL}`}
          >
            {t('lists.create', language)}
            <span className="w-11 h-11 rounded-full bg-highlight text-highlight-foreground flex items-center justify-center">
              <Plus className="w-[18px] h-[18px]" strokeWidth={2.4} />
            </span>
          </button>
          {/* Phone, empty state: small glass "New" pill next to the title */}
          {showEmpty && (
            <button
              onClick={handleOpenCreate}
              className="xl:hidden flex-shrink-0 flex items-center gap-1.5 h-11 pl-2 pr-4 rounded-full glass shadow-none text-sm font-medium text-foreground"
            >
              <span className="w-[30px] h-[30px] rounded-full bg-highlight text-highlight-foreground flex items-center justify-center">
                <Plus className="w-4 h-4" strokeWidth={2.4} />
              </span>
              {t('lists.create', language)}
            </button>
          )}
        </div>

        {/* Filter pills */}
        {listsLoaded && archivedLists.length > 0 && (
          <div role="tablist" aria-label={t('lists.title', language)} className="flex gap-2 flex-wrap">
            {([
              ['active', `${t('family.active', language)} · ${activeLists.length}`],
              ['archived', `${t('lists.archived', language)} · ${archivedLists.length}`],
            ] as const).map(([key, label]) => {
              const selected = currentFilter === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setFilter(key)}
                  className={`h-10 px-4 rounded-full text-sm transition-colors ${
                    selected
                      ? 'bg-foreground text-background font-medium'
                      : 'glass shadow-none text-foreground hover:bg-[var(--glass-strong)]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}

        {/* Suggestions ("Running low" style card) */}
        {currentFilter === 'active' && <PredictiveListCard familyGroupId={user?.family_group_id} />}

        {/* Family-of-one nudge */}
        {currentFilter === 'active' && familyMembers.length === 1 && family?.invite_code && (
          <section className="glass rounded-[28px] pl-[18px] pr-4 py-4 flex flex-col gap-2.5">
            <span className="self-start h-6 px-2.5 rounded-full bg-highlight text-highlight-foreground flex items-center text-[11px] font-semibold tracking-[0.03em]">
              {t('lists.invite_nudge_title', language)}
            </span>
            <div className="flex items-center justify-between gap-3">
              <p className="text-[15px] leading-[1.35] text-foreground">
                {t('lists.invite_nudge_desc', language)}{' '}
                <span className="font-mono font-semibold tracking-[0.12em]">{family.invite_code}</span>
              </p>
              <button
                onClick={copyInviteCode}
                className={`flex-shrink-0 flex items-center gap-1.5 h-11 px-3.5 rounded-full text-sm font-medium hover:opacity-90 transition-opacity ${DARK_PILL}`}
              >
                <Copy className="w-[15px] h-[15px]" /> {t('lists.copy', language)}
              </button>
            </div>
          </section>
        )}

        {/* Lists — placeholders until the first load finishes, so "No lists yet" never flashes */}
        {!listsLoaded ? (
          <div className="grid grid-cols-1 gap-2.5 xl:grid-cols-2 xl:gap-4" role="status" aria-live="polite" aria-busy="true" aria-label={t('common.loading', language)}>
            {[0, 1, 2].map(i => (
              <div key={i} className="h-[84px] xl:h-[150px] rounded-[28px] glass shadow-none animate-pulse" style={{ animationDelay: `${i * 160}ms` }} />
            ))}
          </div>
        ) : showEmpty ? (
          <section className="glass-rise glass mt-1.5 rounded-[34px] px-[22px] pt-7 pb-6 flex flex-col items-center gap-3 text-center xl:max-w-xl">
            <div
              aria-hidden="true"
              className="glass-tile w-[168px] h-[150px] rounded-[44px] flex items-center justify-center shadow-[0_18px_36px_rgba(229,138,31,0.16)]"
              style={{ background: 'radial-gradient(circle at 50% 74%, #F8D27A, transparent 70%), var(--glass-tile)' }}
            >
              <div style={{ transformOrigin: '50% 90%', animation: 'gb-turn 4.4s ease-in-out infinite' }}>
                <GlassArt art="trolley" size={124} />
              </div>
            </div>
            <h2 className="mt-1.5 text-[26px] leading-[1.1] font-light tracking-[-0.02em] text-foreground">
              {t('lists.empty', language)}
            </h2>
            <button
              onClick={handleOpenCreate}
              className={`mt-1.5 h-14 pl-[22px] pr-1.5 rounded-full flex items-center gap-3.5 text-base font-medium hover:opacity-90 transition-opacity ${DARK_PILL}`}
            >
              {t('lists.create', language)}
              <span className="w-11 h-11 rounded-full bg-highlight text-highlight-foreground flex items-center justify-center">
                <ArrowRight className="w-5 h-5" />
              </span>
            </button>
          </section>
        ) : (
          // grid-cols-1 = minmax(0,1fr): cards shrink to the screen and long names get "…"
          <div className="grid grid-cols-1 gap-2.5 xl:grid-cols-2 xl:gap-4">
            <AnimatePresence>
              {shownLists.map((list, index) => (
                <ListCard
                  key={list.id}
                  list={list}
                  index={index}
                  dimmed={currentFilter === 'archived'}
                  memberCount={getMemberCount(list)}
                  memberNames={getMemberNames(list)}
                  itemsLabel={itemsLabel}
                  language={language}
                  onOpen={() => navigate(`/lists/${list.id}`)}
                />
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* ── Desktop: Family overview panel ── */}
      <aside
        aria-label={t('family.members', language)}
        className="hidden xl:flex flex-col gap-4 w-[360px] 2xl:w-[420px] flex-shrink-0 sticky top-0"
      >
        <section className="glass rounded-[34px] p-6 flex flex-col gap-4 overflow-hidden">
          <div className="flex flex-col gap-1">
            <span className="section-label">{t('analytics.active_lists', language)} · {activeLists.length}</span>
            <h2 className="text-[28px] leading-tight font-light tracking-[-0.02em] text-foreground">
              {t('lists.progress', language)
                .replace('{purchased}', String(totals.purchased))
                .replace('{total}', String(totals.items))}
            </h2>
          </div>
          <div className="self-center">
            <GlassBasket scale={0.8} tilt={0} />
          </div>
          {familyMembers.length > 0 && (
            <div className="mt-auto flex flex-col gap-2.5">
              <span className="section-label">{t('family.members', language)}</span>
              <div className="grid grid-cols-4 gap-2">
                {familyMembers.slice(0, 8).map((m, i) => (
                  <span key={m.id} className="glass-tile bg-[var(--glass-tile)] rounded-[20px] px-2 py-2.5 flex flex-col items-center gap-1.5 min-w-0">
                    <span
                      aria-hidden="true"
                      className="w-10 h-10 rounded-[14px] overflow-hidden flex items-center justify-center font-display text-lg text-[#1C1C1E]"
                      style={{ background: MEMBER_TINTS[i % MEMBER_TINTS.length] }}
                    >
                      {m.avatar ? <img src={m.avatar} alt="" className="w-full h-full object-cover" loading="lazy" /> : m.name?.charAt(0)?.toUpperCase()}
                    </span>
                    <span className="text-[13px] font-medium text-foreground truncate max-w-full">{m.name?.split(' ')[0]}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>
      </aside>

      {/* Phone: extended "New list" button just above the bottom bar */}
      {listsLoaded && !showEmpty && (
        <button
          onClick={handleOpenCreate}
          className={`xl:hidden fixed right-5 z-30 h-[52px] pl-3.5 pr-5 rounded-full flex items-center gap-2 text-[15px] font-medium shadow-[0_14px_30px_rgba(28,28,30,0.28)] hover:opacity-95 active:scale-95 transition-transform ${DARK_PILL}`}
          style={{ bottom: 'calc(7.75rem + env(safe-area-inset-bottom))' }}
        >
          <span className="w-7 h-7 rounded-full bg-highlight text-highlight-foreground flex items-center justify-center">
            <Plus className="w-4 h-4" strokeWidth={2.4} />
          </span>
          {t('lists.create', language)}
        </button>
      )}

      {/* Create List sheet */}
      <AnimatePresence>
        {showCreate && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[rgba(60,40,48,0.16)] dark:bg-black/40 sm:p-4"
            onClick={() => setShowCreate(false)}
          >
            <motion.div
              initial={{ y: 60, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 60, opacity: 0 }}
              transition={{ duration: 0.45, ease: [0.2, 0.8, 0.2, 1] }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="new-list-title"
              className="glass-strong w-full sm:max-w-md max-h-[calc(100dvh-132px)] sm:max-h-[88dvh] rounded-t-[36px] sm:rounded-[36px] border-b-0 sm:border-b shadow-2xl flex flex-col"
              onClick={e => e.stopPropagation()}
            >
              <form onSubmit={handleCreate} className="flex flex-col gap-[18px] px-5 pt-2.5 pb-[max(1.75rem,env(safe-area-inset-bottom))] overflow-y-auto flex-1">
                <div aria-hidden="true" className="self-center w-10 h-[5px] rounded-full bg-foreground/20 sm:hidden" />
                <div className="flex items-center justify-between">
                  <h2 id="new-list-title" className="text-[30px] font-light tracking-[-0.02em] text-foreground">{t('lists.create', language)}</h2>
                  <button
                    type="button"
                    onClick={() => setShowCreate(false)}
                    aria-label={t('common.close', language)}
                    className="w-11 h-11 flex items-center justify-center rounded-full bg-white/80 dark:bg-white/10 text-foreground hover:opacity-80"
                  >
                    <X className="w-[18px] h-[18px]" />
                  </button>
                </div>

                {/* Name — floating-label field */}
                <div className="relative h-[60px] rounded-[20px] bg-white/85 dark:bg-white/10 border border-white dark:border-white/10 focus-within:ring-2 focus-within:ring-foreground/30">
                  <label htmlFor="new-list-name" className="absolute left-4 top-[9px] text-[11px] font-medium text-muted-foreground">{t('lists.name', language)}</label>
                  <input
                    id="new-list-name"
                    type="text"
                    value={newListName}
                    onChange={e => setNewListName(e.target.value)}
                    className="absolute left-4 right-4 bottom-2 h-7 bg-transparent border-0 p-0 text-[17px] text-foreground outline-none placeholder:text-muted-foreground/60"
                    placeholder={t('lists.name_placeholder', language)}
                    autoFocus
                  />
                </div>

                {/* Icon picker */}
                <fieldset className="m-0 p-0 border-0">
                  <legend className="p-0 mb-2.5 text-[13px] font-medium text-muted-foreground">{t('lists.icon', language)}</legend>
                  <div role="radiogroup" aria-label={t('lists.icon', language)} className="grid grid-cols-5 gap-2">
                    {LIST_ICONS.map(icon => {
                      const on = selectedIcon === icon;
                      const art = artForListIcon(icon);
                      return (
                        <button
                          key={icon}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          onClick={() => setSelectedIcon(icon)}
                          className={`h-[60px] rounded-[20px] border-2 flex items-center justify-center shadow-[0_8px_16px_rgba(120,70,80,0.08)] transition-transform duration-300 ${
                            on ? 'border-foreground scale-[1.06]' : 'border-[var(--glass-border)] hover:opacity-90'
                          }`}
                          style={{
                            transitionTimingFunction: 'cubic-bezier(.3,1.6,.5,1)',
                            background: `radial-gradient(circle at 50% 72%, ${ART_GLOW[art] ?? '#F3E4D4'}, transparent 72%), ${on ? 'var(--glass-strong)' : 'var(--glass-tile)'}`,
                          }}
                        >
                          <GlassArt art={art} size={40} />
                          <span className="sr-only">{icon}</span>
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                {/* Share with (member selection) */}
                {otherMembers.length > 0 && (
                  <div role="group" aria-labelledby="new-list-members-label">
                    <div className="flex items-center justify-between mb-2.5">
                      <span id="new-list-members-label" className="text-[13px] font-medium text-muted-foreground flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5" aria-hidden="true" />
                        {t('lists.add_members', language)}
                      </span>
                      <button
                        type="button"
                        onClick={selectedMemberIds.length === otherMembers.length ? deselectAllMembers : selectAllMembers}
                        className="text-[13px] font-medium text-foreground underline-offset-2 hover:underline"
                      >
                        {selectedMemberIds.length === otherMembers.length ? t('lists.deselect_all', language) : t('lists.select_all', language)}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {otherMembers.map((member, i) => {
                        const isSelected = selectedMemberIds.includes(member.id);
                        return (
                          <button
                            key={member.id}
                            type="button"
                            onClick={() => toggleMember(member.id)}
                            aria-pressed={isSelected}
                            title={member.email}
                            className={`h-11 pl-1.5 pr-4 rounded-full border flex items-center gap-2 text-[15px] font-medium transition-colors ${
                              isSelected
                                ? 'bg-foreground text-background border-foreground'
                                : 'bg-white/80 dark:bg-white/10 text-foreground border-foreground/10'
                            }`}
                          >
                            {isSelected && !member.avatar ? (
                              <span aria-hidden="true" className="w-8 h-8 rounded-full bg-highlight text-highlight-foreground flex items-center justify-center text-[13px] font-semibold">
                                {member.name?.charAt(0)?.toUpperCase()}
                              </span>
                            ) : (
                              <Avatar member={member} size={32} index={i + 1} />
                            )}
                            {member.name?.split(' ')[0]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Optional budget */}
                <div className="relative h-[60px] rounded-[20px] bg-white/85 dark:bg-white/10 border border-white dark:border-white/10 focus-within:ring-2 focus-within:ring-foreground/30">
                  <label htmlFor="new-list-budget" className="absolute left-4 top-[9px] text-[11px] font-medium text-muted-foreground">{t('budget.label', language)}</label>
                  <span aria-hidden="true" className="absolute left-4 bottom-2 h-7 flex items-center text-[17px] text-muted-foreground">{currencySymbol}</span>
                  <input
                    id="new-list-budget"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="50"
                    value={newListBudget}
                    onChange={e => setNewListBudget(e.target.value)}
                    className="absolute left-9 right-4 bottom-2 h-7 bg-transparent border-0 p-0 text-[17px] text-foreground outline-none placeholder:text-muted-foreground/50"
                    placeholder="0"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!newListName.trim() || creating}
                  className={`mt-auto h-[58px] pl-6 pr-[7px] rounded-full flex items-center justify-between text-base font-medium hover:opacity-90 disabled:opacity-60 transition-opacity ${DARK_PILL}`}
                >
                  {creating ? t('common.loading', language) : t('lists.create', language)}
                  <span className="w-11 h-11 rounded-full bg-highlight text-highlight-foreground flex items-center justify-center">
                    <ArrowRight className="w-5 h-5" />
                  </span>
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

/* ── One list card (phone: compact row; desktop: taller card with % bar) ── */

type ListCardProps = {
  list: GroceryList;
  index: number;
  dimmed: boolean;
  memberCount: number | null;
  memberNames: string | null;
  itemsLabel: (n: number) => string;
  language: SupportedLanguage;
  onOpen: () => void;
};

function ListCard({ list, index, dimmed, memberCount, memberNames, itemsLabel, language, onOpen }: ListCardProps) {
  const art = artForListIcon(list.icon);
  const total = list.item_count || 0;
  const done = list.purchased_count || 0;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  const hasBudget = !!list.budget && list.budget > 0;

  return (
    <motion.button
      layout
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: dimmed ? 0.7 : 1, y: 0 }}
      exit={{ opacity: 0, x: -100 }}
      transition={{ duration: 0.6, delay: Math.min(index, 6) * 0.06, ease: [0.2, 0.8, 0.2, 1] }}
      onClick={onOpen}
      className="glass w-full text-left rounded-[28px] xl:rounded-[30px] pl-3.5 pr-4 py-3.5 xl:p-5 flex flex-col gap-4 hover:-translate-y-0.5 transition-transform"
    >
      <div className="flex items-center gap-3.5 w-full min-w-0">
        <GlassTile art={art} size={56} radius={20} fill={0.75} className="xl:hidden shadow-[0_10px_18px_rgba(120,70,80,0.1)]" />
        <GlassTile art={art} size={64} radius={22} fill={0.75} className="hidden xl:inline-flex shadow-[0_10px_18px_rgba(120,70,80,0.1)]" />

        <span className="flex-1 min-w-0 flex flex-col gap-1.5 xl:gap-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="text-[17px] xl:text-xl font-medium xl:tracking-[-0.01em] text-foreground truncate">{list.name}</span>
            {/* Phone: done / total */}
            <span className="xl:hidden flex-shrink-0 text-[13px] font-medium text-foreground/80 tabular-nums">{done}/{total}</span>
          </span>

          {/* Phone: thin ink progress bar */}
          <span className="xl:hidden block h-1 rounded-full bg-foreground/10 overflow-hidden">
            <span className="block h-full rounded-full bg-foreground transition-[width] duration-500" style={{ width: `${pct}%` }} />
          </span>

          {/* Phone meta: who it's shared with · budget */}
          {(memberNames || hasBudget) && (
            <span className="xl:hidden flex items-center gap-1.5 text-[13px] text-muted-foreground min-w-0 [&>*]:whitespace-nowrap">
              {memberNames && (
                <span className="flex items-center gap-1 min-w-0 truncate">
                  <Users className="w-3 h-3 flex-shrink-0" aria-hidden="true" />
                  <span className="truncate">{memberNames}</span>
                </span>
              )}
              {memberNames && hasBudget && <span aria-hidden="true">·</span>}
              {hasBudget && <BudgetIndicator list={list} className="!text-[13px]" />}
            </span>
          )}

          {/* Desktop meta: 12 items · 7 complete · 3 members */}
          <span className="hidden xl:flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground [&>span]:whitespace-nowrap">
            <span>{total} {itemsLabel(total)}</span>
            <span aria-hidden="true">·</span>
            <span>{done} {t('lists.complete', language)}</span>
            {memberCount && memberCount > 1 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="flex items-center gap-1"><Users className="w-3 h-3" aria-hidden="true" />{memberCount}</span>
              </>
            )}
            {hasBudget && (
              <>
                <span aria-hidden="true">·</span>
                <BudgetIndicator list={list} className="!text-[13px]" />
              </>
            )}
          </span>
        </span>

        {total > 0 && pct === 100 && (
          <span className="hidden xl:flex flex-shrink-0 h-7 px-3 rounded-full bg-highlight text-highlight-foreground items-center text-xs font-semibold">
            {t('common.done', language)}
          </span>
        )}
      </div>

      {/* Desktop: 10px progress bar with percentage */}
      <span className="hidden xl:flex items-center gap-3 w-full">
        <span
          role="progressbar"
          aria-label={list.name}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          className="flex-1 h-2.5 rounded-full bg-foreground/[0.08] overflow-hidden"
        >
          <span className="block h-full rounded-full bg-foreground transition-[width] duration-500" style={{ width: `${pct}%` }} />
        </span>
        <span className="w-11 text-right text-sm font-semibold tabular-nums text-foreground">{pct}%</span>
      </span>
    </motion.button>
  );
}
