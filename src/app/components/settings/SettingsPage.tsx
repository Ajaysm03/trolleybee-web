import React, { useState } from 'react';
import { Users, Copy, Check, LogOut, ChevronRight, ChevronLeft, ChevronDown, Sun, Moon, Monitor, UserMinus, Shield, AlertTriangle, Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useAuth } from '../../lib/AuthContext';
import { useData } from '../../lib/DataContext';
import { useTheme } from '../../lib/ThemeContext';
import { useLanguage } from '../../lib/LanguageContext';
import { useCurrency, CURRENCY_OPTIONS } from '../../lib/currencyContext';
import type { SupportedCurrency } from '../../lib/currencyContext';
import type { ThemePreference } from '../../lib/ThemeContext';
import { t, LANGUAGE_NAMES } from '../../lib/i18n';
import type { SupportedLanguage, User } from '../../lib/types';
import { toast } from 'sonner';
import { ProfileEditSheet } from './ProfileEditSheet';
import { InviteSheet } from './InviteQRCode';
import { GlassArt } from '../glass/GlassArt';
import { FamilyBudgetGoal } from './FamilyBudgetGoal';
import { motion, AnimatePresence } from 'motion/react';

const THEME_OPTIONS: Array<{
  value: ThemePreference;
  icon: React.ReactNode;
  labelKey: string;
  descKey?: string;
  recommended?: boolean;
}> = [
  { value: 'light', icon: <Sun className="w-4 h-4" />, labelKey: 'settings.theme_light' },
  { value: 'dark', icon: <Moon className="w-4 h-4" />, labelKey: 'settings.theme_dark' },
  {
    value: 'system',
    icon: <Monitor className="w-4 h-4" />,
    labelKey: 'settings.theme_system',
    descKey: 'settings.theme_system_desc',
    recommended: true,
  },
];

const LANGUAGES: SupportedLanguage[] = ['en', 'ml', 'hi', 'ta', 'te', 'kn'];

export function SettingsPage() {
  const { user, logout } = useAuth();
  const { family, familyMembers, formerMembers, removeFamilyMember, leaveFamily, transferAdmin, userFamilies, switchFamily, createFamily, joinFamily } = useData();
  const { themePreference, setThemePreference } = useTheme();
  const { language, setLanguage } = useLanguage();
  const { currency, setCurrency } = useCurrency();

  const [copiedCode, setCopiedCode] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const navigate = useNavigate();
  const [showLanguage, setShowLanguage] = useState(false);
  const [showCurrency, setShowCurrency] = useState(false);
  const [showFamily, setShowFamily] = useState(false);
  const [showMyFamilies, setShowMyFamilies] = useState(false);
  const [switchingFamilyId, setSwitchingFamilyId] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [confirmTransfer, setConfirmTransfer] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  // Inline create / join family (matches the mobile apps' _NoFamilySection)
  const [createName, setCreateName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [creatingFamily, setCreatingFamily] = useState(false);
  const [joiningFamily, setJoiningFamily] = useState(false);
  const [showAddFamily, setShowAddFamily] = useState(false);
  const [celebrationSoundMuted, setCelebrationSoundMuted] = useState(() => {
    try { return localStorage.getItem('trolleybee_celebration_sound_muted') === 'true'; } catch { return false; }
  });

  const isAdmin = user?.role === 'admin';

  const handleToggleCelebrationSound = () => {
    const newValue = !celebrationSoundMuted;
    setCelebrationSoundMuted(newValue);
    try { localStorage.setItem('trolleybee_celebration_sound_muted', String(newValue)); } catch {}
  };

  const handleCopyCode = async () => {
    if (!family?.invite_code) return;
    try {
      await navigator.clipboard.writeText(family.invite_code);
      setCopiedCode(true);
      toast.success(t('family.copied', language));
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      toast.error('Failed to copy');
    }
  };

  const handleCurrencyChange = async (code: SupportedCurrency) => {
    if (code === currency) return;
    try {
      // setCurrency rejects if the server didn't save it
      await setCurrency(code, family?.id);
      toast.success(`Currency updated to ${code}`);
    } catch (err: unknown) {
      toast.error(err instanceof Error && err.message ? err.message : 'Failed to update currency');
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
    } catch {
      toast.error('Failed to log out');
    } finally {
      setLoggingOut(false);
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    try {
      await removeFamilyMember(memberId);
      setConfirmRemove(null);
    } catch {
      // Error toast is shown by DataContext
    }
  };

  const handleLeaveFamily = async () => {
    try {
      await leaveFamily();
      setConfirmLeave(false);
    } catch {
      // Error toast shown by DataContext
    }
  };

  const handleTransferAdmin = async (newAdminId: string) => {
    try {
      await transferAdmin(newAdminId);
      setConfirmTransfer(null);
    } catch {
      // Error toast is shown by DataContext
    }
  };

  const handleSwitchFamily = async (familyGroupId: string) => {
    if (familyGroupId === user?.family_group_id || switchingFamilyId) return;
    setSwitchingFamilyId(familyGroupId);
    try {
      await switchFamily(familyGroupId);
      toast.success(t('family.switched', language));
    } catch {
      // Error toast is shown by DataContext
    } finally {
      setSwitchingFamilyId(null);
    }
  };

  const handleCreateFamily = async () => {
    const name = createName.trim();
    if (!name || creatingFamily) return;
    setCreatingFamily(true);
    try {
      await createFamily(name);
      toast.success(t('family.created', language));
      setCreateName('');
      setShowAddFamily(false);
    } catch {
      // Error toast is shown by DataContext
    } finally {
      setCreatingFamily(false);
    }
  };

  const handleJoinFamily = async () => {
    const code = joinCode.trim().toUpperCase();
    if (!code || joiningFamily) return;
    setJoiningFamily(true);
    try {
      await joinFamily(code);
      toast.success(t('family.joined', language));
      setJoinCode('');
      setShowAddFamily(false);
    } catch {
      // Error toast is shown by DataContext
    } finally {
      setJoiningFamily(false);
    }
  };

  const userInitial = user?.name?.charAt(0)?.toUpperCase() || 'U';

  // Inline "Create a family" + "Join with invite code" form, reused in the
  // no-family state and the "add another family" action (matches the mobile apps).
  const renderCreateJoin = () => (
    <div className="space-y-4">
      {/* Create */}
      <div>
        <p className="text-sm font-semibold text-foreground mb-1.5">{t('family.create', language)}</p>
        <div className="flex items-center gap-2">
          <label htmlFor="settings-create-family-name" className="sr-only">{t('family.name', language)}</label>
          <input
            id="settings-create-family-name"
            value={createName}
            onChange={(e) => setCreateName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handleCreateFamily(); }}
            placeholder={t('family.name', language)}
            className="flex-1 min-w-0 h-11 px-4 rounded-full border border-[var(--glass-border)] bg-[var(--glass-tile)] text-sm text-foreground placeholder:text-muted-foreground focus:bg-[var(--glass-strong)] focus:border-foreground/30 outline-none"
          />
          <button
            onClick={handleCreateFamily}
            disabled={creatingFamily || !createName.trim()}
            className="h-11 px-5 rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary-hover disabled:opacity-50 flex items-center gap-2 flex-shrink-0"
          >
            {creatingFamily ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            {t('family.create_action', language)}
          </button>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="flex-1 h-px bg-[var(--glass-border)]" />
        <span className="text-xs text-muted-foreground uppercase tracking-wider">{t('common.or', language)}</span>
        <div className="flex-1 h-px bg-[var(--glass-border)]" />
      </div>

      {/* Join */}
      <div>
        <p className="text-sm font-semibold text-foreground mb-1.5">{t('family.join', language)}</p>
        <div className="flex items-center gap-2">
          <label htmlFor="settings-join-family-code" className="sr-only">{t('family.invite_code', language)}</label>
          <input
            id="settings-join-family-code"
            autoCapitalize="characters"
            autoComplete="off"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
            onKeyDown={(e) => { if (e.key === 'Enter') handleJoinFamily(); }}
            placeholder={t('family.invite_code', language)}
            maxLength={8}
            className="flex-1 min-w-0 h-11 px-4 rounded-full border border-[var(--glass-border)] bg-[var(--glass-tile)] text-sm font-mono tracking-widest text-foreground placeholder:text-muted-foreground focus:bg-[var(--glass-strong)] focus:border-foreground/30 outline-none"
          />
          <button
            onClick={handleJoinFamily}
            disabled={joiningFamily || joinCode.trim().length < 6}
            className="h-11 px-5 rounded-full bg-[#DCF24A] text-[#1C1C1E] text-sm font-semibold hover:opacity-90 disabled:opacity-50 flex items-center gap-2 flex-shrink-0"
          >
            {joiningFamily ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            {t('family.join_action', language)}
          </button>
        </div>
      </div>
    </div>
  );

  const currencyOpt = CURRENCY_OPTIONS.find((c) => c.code === currency);
  const rowLine = 'border-b border-foreground/[0.07] dark:border-white/10';

  // One tappable preference row: label left, value + chevron right (expands below)
  const prefRow = ({
    label, value, open, onToggle, last = false,
  }: { label: string; value: React.ReactNode; open: boolean; onToggle: () => void; last?: boolean }) => (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className={`w-full min-h-[58px] py-2 flex items-center justify-between gap-3 text-left text-foreground ${last && !open ? '' : rowLine}`}
    >
      <span className="text-base">{label}</span>
      <span className="flex items-center gap-1.5 text-[15px] text-muted-foreground min-w-0">
        <span className="truncate">{value}</span>
        <ChevronRight className={`w-4 h-4 shrink-0 transition-transform duration-200 ${open ? 'rotate-90' : ''}`} strokeWidth={2} aria-hidden="true" />
      </span>
    </button>
  );

  const expand = (content: React.ReactNode, last = false) => (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{ duration: 0.2 }}
      className={`overflow-hidden ${last ? '' : rowLine}`}
    >
      <div className="py-3">{content}</div>
    </motion.div>
  );

  const memberAvatar = (m: User, size: string, text: string) => (
    <span className={`${size} rounded-full overflow-hidden flex-shrink-0 bg-[#F8D9C4] flex items-center justify-center ${text} font-semibold text-[#1C1C1E]`}>
      {m.avatar ? (
        <img src={m.avatar} alt="" className="w-full h-full object-cover" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
      ) : (
        m.name?.charAt(0)?.toUpperCase() || 'U'
      )}
    </span>
  );

  return (
    <div className="px-4 pt-2 pb-8 max-w-lg mx-auto flex flex-col gap-3">
      {/* Back + title */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate('/lists')}
          aria-label={t('common.back', language)}
          className="glass w-11 h-11 rounded-full flex items-center justify-center text-foreground shrink-0"
          style={{ boxShadow: 'none' }}
        >
          <ChevronLeft className="w-5 h-5" strokeWidth={2} />
        </button>
        <h1 className="m-0 text-[32px] font-light tracking-[-0.03em] text-foreground leading-tight">{t('settings.title', language)}</h1>
      </div>

      {/* Profile card */}
      <section className="glass rounded-[28px] p-4 flex items-center gap-3.5">
        <span className="w-[60px] h-[60px] rounded-full overflow-hidden flex-shrink-0 bg-[#FBE0A8] flex items-center justify-center text-2xl font-medium text-[#1C1C1E]">
          {user?.avatar ? (
            <img
              src={user.avatar}
              alt={user.name}
              className="w-full h-full object-cover"
              onError={(e) => { e.currentTarget.style.display = 'none'; }}
            />
          ) : userInitial}
        </span>
        <span className="flex-1 min-w-0 flex flex-col gap-0.5">
          <span className="text-[19px] font-medium text-foreground truncate">{user?.name || 'User'}</span>
          <span className="text-[13px] text-muted-foreground truncate">{user?.email}</span>
        </span>
        <button
          type="button"
          onClick={() => setShowProfile(true)}
          className="h-11 px-4 rounded-full border border-foreground/15 bg-[var(--glass-strong)] text-sm font-medium text-foreground shrink-0 hover:bg-[var(--glass-tile)] transition-colors"
        >
          {t('voice.edit', language)}
        </button>
      </section>

      {/* Family card */}
      {family ? (
        <section className="glass rounded-[28px] p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <span className="flex flex-col gap-0.5 min-w-0">
              <span className="section-label">{t('settings.family', language)}</span>
              <span className="font-display text-[22px] text-foreground truncate">{family.name}</span>
            </span>
            {family.invite_code && (
              <button
                type="button"
                onClick={() => setShowInvite(true)}
                className="h-11 px-[18px] rounded-full bg-[#DCF24A] text-[#1C1C1E] text-sm font-semibold shrink-0"
              >
                {t('family.invite', language)}
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 flex-wrap">
            {/* Overlapping member avatars — tap to manage members */}
            <button
              type="button"
              onClick={() => setShowFamily(!showFamily)}
              aria-expanded={showFamily}
              aria-label={`${t('family.members', language)} (${familyMembers.length})`}
              className="flex items-center gap-2 min-h-11 rounded-full"
            >
              <span className="flex">
                {familyMembers.slice(0, 5).map((m) => (
                  <span key={m.id} title={m.name} className="-mr-2 rounded-full border-2 border-[var(--glass-solid)]">
                    {memberAvatar(m, 'w-[34px] h-[34px]', 'text-xs')}
                  </span>
                ))}
                {familyMembers.length > 5 && (
                  <span className="-mr-2 w-[38px] h-[38px] rounded-full border-2 border-[var(--glass-solid)] bg-[var(--glass-tile)] flex items-center justify-center text-xs font-semibold text-foreground">
                    +{familyMembers.length - 5}
                  </span>
                )}
              </span>
              <ChevronDown className={`ml-3 w-4 h-4 text-muted-foreground transition-transform ${showFamily ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            {family.invite_code && (
              <button
                type="button"
                onClick={handleCopyCode}
                aria-label={`${t('family.copy_code', language)} ${family.invite_code}`}
                className="min-h-11 flex items-center gap-1.5 text-[13px] text-muted-foreground"
              >
                {t('family.invite_code', language)}
                <span className="font-mono font-semibold text-foreground tracking-[0.1em]">{family.invite_code}</span>
                {copiedCode ? <Check className="w-3.5 h-3.5 text-success" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>

          {/* Members list with admin actions */}
          <AnimatePresence>
            {showFamily && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <div className="flex flex-col gap-1.5">
                  {familyMembers.map((member) => {
                    const isSelf = member.id === user?.id;
                    const memberIsAdmin = member.role === 'admin';
                    return (
                      <div key={member.id} className="flex items-center gap-3 py-1.5 pl-1.5 pr-2 rounded-2xl bg-[var(--glass-tile)]">
                        {memberAvatar(member, 'w-10 h-10', 'text-sm')}
                        <div className="flex-1 min-w-0">
                          <p className="m-0 text-[15px] font-medium text-foreground truncate">
                            {member.name}{isSelf ? ' (You)' : ''}
                          </p>
                          <p className="m-0 text-xs text-muted-foreground">
                            {memberIsAdmin ? t('family.admin', language) : t('family.member', language)}
                          </p>
                        </div>
                        {isAdmin && !isSelf && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setConfirmTransfer(member.id)}
                              className="w-10 h-10 rounded-full flex items-center justify-center text-muted-foreground hover:text-warning hover:bg-[var(--glass-strong)] transition-colors"
                              title={t('family.transfer_admin', language)}
                              aria-label={`${t('family.transfer_admin', language)}: ${member.name}`}
                            >
                              <Shield className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRemove(member.id)}
                              className="w-10 h-10 rounded-full flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-[var(--glass-strong)] transition-colors"
                              title={t('family.remove_member', language)}
                              aria-label={`${t('family.remove_member', language)}: ${member.name}`}
                            >
                              <UserMinus className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      ) : (
        /* No-family state: inline create / join (matches the mobile apps) */
        <section className="glass rounded-[28px] p-5 flex flex-col gap-4">
          <div className="flex flex-col items-center gap-2 text-center">
            <GlassArt art="home" size={56} />
            <p className="m-0 text-sm text-muted-foreground">{t('family.none_yet', language)}</p>
          </div>
          {renderCreateJoin()}
        </section>
      )}

      {/* Preferences */}
      <section className="glass rounded-[28px] px-4 py-1 flex flex-col">
        {/* Appearance: Light / Dark / System */}
        <div className={`min-h-[58px] py-2 flex items-center justify-between gap-x-3 gap-y-2 flex-wrap ${rowLine}`}>
          <span className="text-base text-foreground">{t('settings.appearance', language)}</span>
          <div role="radiogroup" aria-label={t('settings.appearance', language)} className="flex p-[3px] rounded-full bg-[var(--glass-strong)]">
            {THEME_OPTIONS.map((opt) => {
              const on = themePreference === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setThemePreference(opt.value)}
                  title={opt.descKey ? t(opt.descKey, language) : undefined}
                  className={`h-9 px-3 rounded-full text-[13px] font-medium whitespace-nowrap transition-colors ${
                    on ? 'bg-primary text-primary-foreground' : 'text-foreground hover:bg-[var(--glass-tile)]'
                  }`}
                >
                  {t(opt.labelKey, language)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Celebration sound switch */}
        <div className={`min-h-[58px] py-2 flex items-center justify-between gap-3 ${rowLine}`}>
          <span className="min-w-0">
            <span id="settings-sound-label" className="block text-base text-foreground">{t('settings.celebration_sound', language)}</span>
            <span className="block text-xs text-muted-foreground">{t('settings.celebration_sound_desc', language)}</span>
          </span>
          <button
            type="button"
            onClick={handleToggleCelebrationSound}
            role="switch"
            aria-checked={!celebrationSoundMuted}
            aria-label={t('settings.celebration_sound', language)}
            className={`shrink-0 w-[52px] h-8 p-[3px] rounded-full flex transition-colors duration-200 ${
              celebrationSoundMuted ? 'bg-foreground/20 justify-start' : 'bg-primary justify-end'
            }`}
          >
            <motion.span
              layout
              transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              className="w-[26px] h-[26px] rounded-full bg-white dark:bg-[#1C1C1E] shadow-[0_2px_6px_rgba(0,0,0,0.2)]"
            />
          </button>
        </div>

        {/* Family monthly budget goal */}
        {family && <FamilyBudgetGoal compact />}

        {/* Currency */}
        {prefRow({ label: 'Currency', value: `${currencyOpt?.symbol ?? ''} ${currency}`, open: showCurrency, onToggle: () => setShowCurrency(!showCurrency) })}
        <AnimatePresence>
          {showCurrency && expand(
            <div className="flex flex-col gap-1">
              {CURRENCY_OPTIONS.map((opt) => {
                const on = currency === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => handleCurrencyChange(opt.code)}
                    aria-pressed={on}
                    className={`w-full min-h-11 flex items-center gap-3 px-3 py-2 rounded-2xl transition-colors ${
                      on ? 'bg-primary text-primary-foreground' : 'hover:bg-[var(--glass-tile)] text-foreground'
                    }`}
                  >
                    <span className="text-lg font-medium w-8 text-center">{opt.symbol}</span>
                    <span className="flex-1 text-left">
                      <span className="block text-sm font-medium">{opt.code}</span>
                      <span className={`block text-xs ${on ? 'opacity-70' : 'text-muted-foreground'}`}>{opt.label}</span>
                    </span>
                    {on && <Check className="w-4 h-4" />}
                  </button>
                );
              })}
            </div>,
          )}
        </AnimatePresence>

        {/* Language */}
        {prefRow({ label: t('settings.language', language), value: LANGUAGE_NAMES[language], open: showLanguage, onToggle: () => setShowLanguage(!showLanguage), last: !family })}
        <AnimatePresence>
          {showLanguage && expand(
            <div className="grid grid-cols-2 gap-2">
              {LANGUAGES.map((lang) => {
                const on = language === lang;
                return (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => setLanguage(lang)}
                    aria-pressed={on}
                    className={`flex items-center gap-2 px-4 h-11 rounded-full text-sm font-medium transition-colors ${
                      on ? 'bg-primary text-primary-foreground' : 'glass-tile bg-[var(--glass-tile)] hover:bg-[var(--glass-strong)] text-foreground'
                    }`}
                  >
                    {LANGUAGE_NAMES[lang]}
                    {on && <Check className="w-4 h-4 ml-auto" />}
                  </button>
                );
              })}
            </div>,
            !family,
          )}
        </AnimatePresence>

        {/* My Families (switch / create / join another) */}
        {family && (
          <>
            {prefRow({ label: t('family.my_families', language), value: family?.name || t("family.unnamed", language), open: showMyFamilies, onToggle: () => setShowMyFamilies(!showMyFamilies), last: true })}
            <AnimatePresence>
              {showMyFamilies && expand(
                <div className="flex flex-col gap-1.5">
                  {userFamilies.map((fam) => {
                    const isActive = fam.id === user?.family_group_id;
                    const isSwitching = switchingFamilyId === fam.id;
                    return (
                      <div
                        key={fam.id}
                        className={`flex items-center gap-3 min-h-12 px-3 py-1.5 rounded-2xl ${isActive ? 'bg-[var(--glass-strong)]' : 'bg-[var(--glass-tile)]'}`}
                      >
                        <GlassArt art="home" size={28} />
                        <p className={`m-0 flex-1 text-[15px] truncate text-foreground ${isActive ? 'font-semibold' : 'font-medium'}`}>
                          {fam.name || t('family.unnamed', language)}
                        </p>
                        {isActive ? (
                          <span className="text-[11px] font-semibold bg-[#DCF24A] text-[#1C1C1E] px-2.5 h-[22px] flex items-center rounded-full">
                            {t('family.active', language)}
                          </span>
                        ) : isSwitching ? (
                          <Loader2 className="w-4 h-4 text-muted-foreground animate-spin" />
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSwitchFamily(fam.id)}
                            disabled={!!switchingFamilyId}
                            className="h-9 px-3.5 text-[13px] font-medium bg-primary text-primary-foreground hover:bg-primary-hover rounded-full disabled:opacity-50"
                          >
                            {t('family.switch', language)}
                          </button>
                        )}
                      </div>
                    );
                  })}

                  {showAddFamily ? (
                    <div className="mt-1 rounded-[22px] bg-[var(--glass-tile)] p-3 flex flex-col gap-3">
                      {renderCreateJoin()}
                      <button
                        type="button"
                        onClick={() => setShowAddFamily(false)}
                        className="w-full h-10 text-sm text-muted-foreground hover:text-foreground"
                      >
                        {t('common.cancel', language)}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowAddFamily(true)}
                      className="mt-1 w-full flex items-center justify-center gap-2 px-3 h-11 rounded-full border border-dashed border-foreground/25 text-sm font-medium text-foreground hover:bg-[var(--glass-tile)] transition-colors"
                    >
                      <Users className="w-4 h-4" />
                      {t('family.add_another', language)}
                    </button>
                  )}
                </div>,
                true,
              )}
            </AnimatePresence>
          </>
        )}
      </section>

      {/* Leave family + Log out */}
      <div className="flex gap-2.5">
        {family && (
          <button
            type="button"
            onClick={() => setConfirmLeave(true)}
            className="flex-1 min-w-0 h-[52px] rounded-full border border-[var(--glass-border)] bg-[var(--glass-tile)] text-[15px] font-medium text-destructive hover:bg-destructive/10 transition-colors"
          >
            Leave Family
          </button>
        )}
        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="flex-1 min-w-0 h-[52px] rounded-full bg-[#1C1C1E] text-white text-[15px] font-medium disabled:opacity-50 dark:ring-1 dark:ring-white/10"
        >
          {loggingOut ? t('common.loading', language) : t('auth.logout', language)}
        </button>
      </div>

      {/* Confirm dialogs (remove member / transfer admin / leave family) */}
      {renderConfirm({
        open: !!confirmRemove,
        onClose: () => setConfirmRemove(null),
        icon: <AlertTriangle className="w-[26px] h-[26px]" />,
        tone: 'danger',
        title: t('family.remove_member', language),
        body: t('family.remove_confirm', language),
        cancel: t('common.cancel', language),
        confirm: t('family.remove_member', language),
        onConfirm: () => confirmRemove && handleRemoveMember(confirmRemove),
      })}

      {renderConfirm({
        open: !!confirmTransfer,
        onClose: () => setConfirmTransfer(null),
        icon: <Shield className="w-[26px] h-[26px]" />,
        tone: 'neutral',
        title: t('family.transfer_admin', language),
        body: t('family.transfer_confirm', language),
        cancel: t('common.cancel', language),
        confirm: t('family.transfer_admin', language),
        onConfirm: () => confirmTransfer && handleTransferAdmin(confirmTransfer),
      })}

      {renderConfirm({
        open: confirmLeave,
        onClose: () => setConfirmLeave(false),
        icon: <LogOut className="w-[26px] h-[26px]" />,
        tone: 'danger',
        title: (
          <>Leave <span className="font-display font-normal">{family?.name || t('family.unnamed', language)}</span>?</>
        ),
        body: 'You will lose access to all shared shopping lists. You can rejoin using an invite code.',
        cancel: 'Cancel',
        confirm: 'Leave',
        confirmIcon: <LogOut className="w-[18px] h-[18px]" strokeWidth={2.2} />,
        onConfirm: handleLeaveFamily,
      })}

      {/* Invite sheet */}
      {family?.invite_code && (
        <InviteSheet
          inviteCode={family.invite_code}
          familyName={family.name}
          open={showInvite}
          onOpenChange={setShowInvite}
        />
      )}

      {/* Profile Edit Sheet */}
      <ProfileEditSheet open={showProfile} onOpenChange={setShowProfile} />
    </div>
  );
}

/** Centered glass alert dialog (GlassLeaveFamily design). */
function renderConfirm({
  open, onClose, icon, tone, title, body, cancel, confirm, confirmIcon, onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  icon: React.ReactNode;
  tone: 'danger' | 'neutral';
  title: React.ReactNode;
  body: string;
  cancel: string;
  confirm: string;
  confirmIcon?: React.ReactNode;
  onConfirm: () => void;
}) {
  const danger = tone === 'danger';
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(60,40,48,0.2)] dark:bg-black/50 px-5"
          onClick={onClose}
        >
          <motion.section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="settings-confirm-title"
            aria-describedby="settings-confirm-desc"
            initial={{ scale: 0.92, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm pt-6 px-[22px] pb-[22px] rounded-[34px] border border-[var(--glass-border)] flex flex-col gap-4"
            style={{
              background: 'var(--glass-strong)',
              backdropFilter: 'blur(40px) saturate(1.3)',
              WebkitBackdropFilter: 'blur(40px) saturate(1.3)',
              boxShadow: '0 30px 70px rgba(120,70,80,0.2)',
            }}
          >
            <span
              aria-hidden="true"
              className={`glass-tile w-[60px] h-[60px] rounded-[22px] flex items-center justify-center ${danger ? 'text-[#A4161A] dark:text-destructive' : 'text-foreground'}`}
              style={{
                background: `radial-gradient(circle at 50% 72%, ${danger ? '#F7B4B4' : '#F8D27A'}, transparent 72%), var(--glass-tile)`,
              }}
            >
              {icon}
            </span>
            <h2 id="settings-confirm-title" className="m-0 text-[28px] leading-[1.1] font-light tracking-[-0.02em] text-foreground">
              {title}
            </h2>
            <p id="settings-confirm-desc" className="m-0 text-[15px] leading-[1.45] text-muted-foreground">
              {body}
            </p>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 h-14 rounded-full bg-[var(--glass-strong)] border border-[var(--glass-border)] text-base font-medium text-foreground"
              >
                {cancel}
              </button>
              <button
                type="button"
                onClick={onConfirm}
                className={`flex-1 h-14 rounded-full text-base font-medium flex items-center justify-center gap-2 ${
                  danger ? 'bg-[#A4161A] text-white' : 'bg-primary text-primary-foreground'
                }`}
              >
                {confirmIcon}
                {confirm}
              </button>
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
