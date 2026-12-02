import React, { useState } from 'react';
import { Globe, Users, Copy, Check, LogOut, ChevronRight, ChevronDown, Sun, Moon, Monitor, Palette, UserMinus, Shield, AlertTriangle, Volume2, VolumeX, DollarSign, Home, Loader2 } from 'lucide-react';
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
import { InviteQRButton } from './InviteQRCode';
import { FamilyBudgetGoal } from './FamilyBudgetGoal';
import { motion, AnimatePresence } from 'motion/react';

const THEME_OPTIONS: Array<{
  value: ThemePreference;
  icon: React.ReactNode;
  labelKey: string;
  descKey?: string;
  recommended?: boolean;
}> = [
  { value: 'light', icon: <Sun className="w-5 h-5" />, labelKey: 'settings.theme_light' },
  { value: 'dark', icon: <Moon className="w-5 h-5" />, labelKey: 'settings.theme_dark' },
  {
    value: 'system',
    icon: <Monitor className="w-5 h-5" />,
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
  const [showTheme, setShowTheme] = useState(false);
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
            className="flex-1 px-3 py-2.5 rounded-xl border border-border bg-input-background text-sm text-foreground focus:bg-card focus:border-primary outline-none"
          />
          <button
            onClick={handleCreateFamily}
            disabled={creatingFamily || !createName.trim()}
            className="px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary-hover disabled:opacity-50 flex items-center gap-2"
          >
            {creatingFamily ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            {t('family.create_action', language)}
          </button>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <div className="flex-1 h-px bg-border" />
        <span className="text-xs text-muted-foreground uppercase tracking-wider">{t('common.or', language)}</span>
        <div className="flex-1 h-px bg-border" />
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
            className="flex-1 px-3 py-2.5 rounded-xl border border-border bg-input-background text-sm font-mono tracking-widest text-foreground focus:bg-card focus:border-primary outline-none"
          />
          <button
            onClick={handleJoinFamily}
            disabled={joiningFamily || joinCode.trim().length < 6}
            className="px-4 py-2.5 rounded-xl bg-secondary text-secondary-foreground text-sm font-semibold hover:opacity-90 disabled:opacity-50 flex items-center gap-2 border border-border"
          >
            {joiningFamily ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            {t('family.join_action', language)}
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="p-4 max-w-lg mx-auto space-y-4 pb-8">
      {/* Profile Card */}
      <button
        onClick={() => setShowProfile(true)}
        className="w-full bg-card rounded-2xl p-4 flex items-center gap-4 shadow-sm border border-border hover:shadow-md transition-shadow text-left"
      >
        <div className="w-14 h-14 rounded-full overflow-hidden flex-shrink-0 ring-2 ring-primary/20">
          {user?.avatar ? (
            <img
              src={user.avatar}
              alt={user.name}
              className="w-full h-full object-cover"
              onError={(e) => { e.currentTarget.style.display = 'none'; }}
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center text-primary-foreground text-xl font-bold">
              {userInitial}
            </div>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-foreground truncate">{user?.name || 'User'}</p>
          <p className="text-sm text-muted-foreground truncate">{user?.email}</p>
          <p className="text-xs text-primary mt-0.5">
            {isAdmin ? t('family.admin', language) : t('family.member', language)}
          </p>
        </div>
        <ChevronRight className="w-5 h-5 text-muted-foreground flex-shrink-0" />
      </button>

      {/* Appearance Section */}
      <div className="bg-card rounded-2xl overflow-hidden shadow-sm border border-border">
        <button
          onClick={() => setShowTheme(!showTheme)}
          aria-expanded={showTheme}
          className="w-full px-4 py-3.5 flex items-center justify-between text-left"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center">
              <Palette className="w-5 h-5 text-primary" />
            </div>
            <div>
              <p className="font-medium text-foreground text-sm">{t('settings.appearance', language)}</p>
              <p className="text-xs text-muted-foreground">
                {t(`settings.theme_${themePreference}`, language)}
              </p>
            </div>
          </div>
          <motion.div animate={{ rotate: showTheme ? 180 : 0 }} transition={{ duration: 0.2 }}>
            <ChevronDown className="w-5 h-5 text-muted-foreground" />
          </motion.div>
        </button>

        <AnimatePresence>
          {showTheme && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="px-4 pb-4 space-y-2">
                {THEME_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => setThemePreference(opt.value)}
                    className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl transition-all ${
                      themePreference === opt.value
                        ? 'bg-primary/10 text-primary ring-1 ring-primary/20'
                        : 'hover:bg-muted text-foreground'
                    }`}
                  >
                    {opt.icon}
                    <div className="flex-1 text-left">
                      <p className="text-sm font-medium">{t(opt.labelKey, language)}</p>
                      {opt.descKey && (
                        <p className="text-xs text-muted-foreground">{t(opt.descKey, language)}</p>
                      )}
                    </div>
                    {opt.recommended && (
                      <span className="text-[10px] font-medium bg-primary/10 text-primary px-2 py-0.5 rounded-full">
                        {t('settings.theme_recommended', language)}
                      </span>
                    )}
                    {themePreference === opt.value && (
                      <Check className="w-4 h-4 text-primary" />
                    )}
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Language Section */}
      <div className="bg-card rounded-2xl overflow-hidden shadow-sm border border-border">
        <button
          onClick={() => setShowLanguage(!showLanguage)}
          aria-expanded={showLanguage}
          className="w-full px-4 py-3.5 flex items-center justify-between text-left"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-500/10 flex items-center justify-center">
              <Globe className="w-5 h-5 text-blue-500" />
            </div>
            <div>
              <p className="font-medium text-foreground text-sm">{t('settings.language', language)}</p>
              <p className="text-xs text-muted-foreground">{LANGUAGE_NAMES[language]}</p>
            </div>
          </div>
          <motion.div animate={{ rotate: showLanguage ? 180 : 0 }} transition={{ duration: 0.2 }}>
            <ChevronDown className="w-5 h-5 text-muted-foreground" />
          </motion.div>
        </button>

        <AnimatePresence>
          {showLanguage && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="px-4 pb-4 grid grid-cols-2 gap-2">
                {LANGUAGES.map((lang) => (
                  <button
                    key={lang}
                    onClick={() => setLanguage(lang)}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-xl transition-all text-sm ${
                      language === lang
                        ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 ring-1 ring-blue-500/20 font-semibold'
                        : 'hover:bg-muted text-foreground'
                    }`}
                  >
                    <span className="font-medium">{LANGUAGE_NAMES[lang]}</span>
                    {language === lang && <Check className="w-4 h-4 ml-auto" />}
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Currency Section */}
      <div className="bg-card rounded-2xl overflow-hidden shadow-sm border border-border">
        <button
          onClick={() => setShowCurrency(!showCurrency)}
          aria-expanded={showCurrency}
          className="w-full px-4 py-3.5 flex items-center justify-between text-left"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 flex items-center justify-center">
              <DollarSign className="w-5 h-5 text-emerald-500" />
            </div>
            <div>
              <p className="font-medium text-foreground text-sm">Currency</p>
              <p className="text-xs text-muted-foreground">
                {CURRENCY_OPTIONS.find((c) => c.code === currency)?.symbol} {currency}
                {' — '}
                {CURRENCY_OPTIONS.find((c) => c.code === currency)?.label}
              </p>
            </div>
          </div>
          <motion.div animate={{ rotate: showCurrency ? 180 : 0 }} transition={{ duration: 0.2 }}>
            <ChevronDown className="w-5 h-5 text-muted-foreground" />
          </motion.div>
        </button>

        <AnimatePresence>
          {showCurrency && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="px-4 pb-4 space-y-2">
                {CURRENCY_OPTIONS.map((opt) => (
                  <button
                    key={opt.code}
                    onClick={() => handleCurrencyChange(opt.code)}
                    className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl transition-all ${
                      currency === opt.code
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/20'
                        : 'hover:bg-muted text-foreground'
                    }`}
                  >
                    <span className="text-base font-bold w-8 text-center">{opt.symbol}</span>
                    <div className="flex-1 text-left">
                      <p className="text-sm font-medium">{opt.code}</p>
                      <p className="text-xs text-muted-foreground">{opt.label}</p>
                    </div>
                    {currency === opt.code && <Check className="w-4 h-4" />}
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Sounds Section */}
      <div className="bg-card rounded-2xl overflow-hidden shadow-sm border border-border">
        <div className="px-4 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-orange-500/10 flex items-center justify-center">
              {celebrationSoundMuted ? (
                <VolumeX className="w-5 h-5 text-orange-500" />
              ) : (
                <Volume2 className="w-5 h-5 text-orange-500" />
              )}
            </div>
            <div>
              <p className="font-medium text-foreground text-sm">{t('settings.celebration_sound', language)}</p>
              <p className="text-xs text-muted-foreground">{t('settings.celebration_sound_desc', language)}</p>
            </div>
          </div>
          <button
            onClick={handleToggleCelebrationSound}
            role="switch"
            aria-checked={!celebrationSoundMuted}
            aria-label={t('settings.celebration_sound', language)}
            // after:-inset-2.5 = a larger invisible tap area around the small switch
            className={`relative flex-shrink-0 after:absolute after:content-[''] after:-inset-2.5 w-11 h-6 rounded-full transition-colors ${
              celebrationSoundMuted ? 'bg-muted' : 'bg-primary'
            }`}
          >
            <motion.div
              className="absolute top-0.5 w-5 h-5 rounded-full bg-white shadow-sm"
              animate={{ left: celebrationSoundMuted ? '2px' : '22px' }}
              transition={{ type: 'spring', stiffness: 500, damping: 30 }}
            />
          </button>
        </div>
      </div>

      {/* No-family state: inline create / join (matches the mobile apps) */}
      {!family && (
        <div className="bg-card rounded-2xl overflow-hidden shadow-sm border border-border p-5">
          <div className="text-center mb-4">
            <div className="text-4xl mb-2">👨‍👩‍👧‍👦</div>
            <p className="text-sm text-muted-foreground">{t('family.none_yet', language)}</p>
          </div>
          {renderCreateJoin()}
        </div>
      )}

      {/* Family Section */}
      {family && (
      <div className="bg-card rounded-2xl overflow-hidden shadow-sm border border-border">
        <button
          onClick={() => setShowFamily(!showFamily)}
          aria-expanded={showFamily}
          className="w-full px-4 py-3.5 flex items-center justify-between text-left"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-green-500/10 flex items-center justify-center">
              <Users className="w-5 h-5 text-green-500" />
            </div>
            <div>
              <p className="font-medium text-foreground text-sm">{t('settings.family', language)}</p>
              <p className="text-xs text-muted-foreground">
                {family?.name} &middot; {familyMembers.length} {t('family.members', language).toLowerCase()}
              </p>
            </div>
          </div>
          <motion.div animate={{ rotate: showFamily ? 180 : 0 }} transition={{ duration: 0.2 }}>
            <ChevronDown className="w-5 h-5 text-muted-foreground" />
          </motion.div>
        </button>

        <AnimatePresence>
          {showFamily && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="px-4 pb-4 space-y-3">
                {/* Invite Code */}
                {family?.invite_code && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleCopyCode}
                      aria-label={`${t('family.invite_code', language)} ${family.invite_code}`}
                      className="flex-1 flex items-center gap-3 px-3 py-2.5 rounded-xl bg-muted/50 hover:bg-muted transition-colors"
                    >
                      {copiedCode ? (
                        <Check className="w-4 h-4 text-green-500" />
                      ) : (
                        <Copy className="w-4 h-4 text-muted-foreground" />
                      )}
                      <div className="flex-1 text-left">
                        <p className="text-xs text-muted-foreground">{t('family.invite_code', language)}</p>
                        <p className="text-sm font-mono font-semibold text-foreground tracking-widest">
                          {family.invite_code}
                        </p>
                      </div>
                    </button>
                    <InviteQRButton inviteCode={family.invite_code} familyName={family.name} />
                  </div>
                )}

                {/* Family Monthly Budget Goal */}
                <FamilyBudgetGoal compact />

                {/* Members list */}
                <div className="space-y-1">
                  {familyMembers.map((member) => {
                    const isSelf = member.id === user?.id;
                    const memberIsAdmin = member.role === 'admin';
                    return (
                      <div key={member.id} className="flex items-center gap-3 px-3 py-2.5 rounded-xl">
                        <div className="w-8 h-8 rounded-full overflow-hidden flex-shrink-0">
                          {member.avatar ? (
                            <img
                              src={member.avatar}
                              alt={member.name}
                              className="w-full h-full object-cover"
                              onError={(e) => { e.currentTarget.style.display = 'none'; }}
                            />
                          ) : (
                            <div className="w-full h-full bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center text-primary-foreground text-xs font-bold">
                              {member.name?.charAt(0)?.toUpperCase() || 'U'}
                            </div>
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">
                            {member.name}{isSelf ? ' (You)' : ''}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {memberIsAdmin ? t('family.admin', language) : t('family.member', language)}
                          </p>
                        </div>

                        {/* Admin actions on other members */}
                        {isAdmin && !isSelf && (
                          <div className="flex items-center gap-1">
                            {/* Transfer admin */}
                            <button
                              onClick={() => setConfirmTransfer(member.id)}
                              className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-amber-500 transition-colors"
                              title={t('family.transfer_admin', language)}
                              aria-label={`${t('family.transfer_admin', language)}: ${member.name}`}
                            >
                              <Shield className="w-4 h-4" />
                            </button>
                            {/* Remove member */}
                            <button
                              onClick={() => setConfirmRemove(member.id)}
                              className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-red-500 transition-colors"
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

                {/* Leave family (available to all members) */}
                <button
                  onClick={() => setConfirmLeave(true)}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors group"
                >
                  <LogOut className="w-4 h-4 text-red-500" />
                  <span className="text-sm font-medium text-red-500">Leave Family</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      )}

      {/* My Families (multi-family switcher) — always shown when in a family;
          lets you switch between families and create/join another. */}
      {family && (
        <div className="bg-card rounded-2xl overflow-hidden shadow-sm border border-border">
          <button
            onClick={() => setShowMyFamilies(!showMyFamilies)}
          aria-expanded={showMyFamilies}
            className="w-full px-4 py-3.5 flex items-center justify-between text-left"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-teal-500/10 flex items-center justify-center">
                <Home className="w-5 h-5 text-teal-500" />
              </div>
              <div>
                <p className="font-medium text-foreground text-sm">{t('family.my_families', language)}</p>
                <p className="text-xs text-muted-foreground">
                  {family?.name}
                </p>
              </div>
            </div>
            <motion.div animate={{ rotate: showMyFamilies ? 180 : 0 }} transition={{ duration: 0.2 }}>
              <ChevronDown className="w-5 h-5 text-muted-foreground" />
            </motion.div>
          </button>

          <AnimatePresence>
            {showMyFamilies && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <div className="px-4 pb-4 space-y-2">
                  {userFamilies.map((fam) => {
                    const isActive = fam.id === user?.family_group_id;
                    const isSwitching = switchingFamilyId === fam.id;
                    return (
                      <div
                        key={fam.id}
                        className={`flex items-center gap-3 px-3 py-3 rounded-xl transition-all ${
                          isActive ? 'bg-teal-500/10 ring-1 ring-teal-500/20' : 'hover:bg-muted'
                        }`}
                      >
                        <Home className={`w-5 h-5 flex-shrink-0 ${isActive ? 'text-teal-500' : 'text-muted-foreground'}`} />
                        <p className={`flex-1 text-sm truncate ${isActive ? 'font-semibold text-teal-600 dark:text-teal-400' : 'font-medium text-foreground'}`}>
                          {fam.name || t('family.unnamed', language)}
                        </p>
                        {isActive ? (
                          <span className="text-[11px] font-semibold bg-teal-500/15 text-teal-600 dark:text-teal-400 px-2 py-0.5 rounded-full">
                            {t('family.active', language)}
                          </span>
                        ) : isSwitching ? (
                          <Loader2 className="w-4 h-4 text-muted-foreground animate-spin" />
                        ) : (
                          <button
                            onClick={() => handleSwitchFamily(fam.id)}
                            disabled={!!switchingFamilyId}
                            className="text-xs font-medium text-primary hover:text-primary-hover px-2 py-1 rounded-lg disabled:opacity-50"
                          >
                            {t('family.switch', language)}
                          </button>
                        )}
                      </div>
                    );
                  })}

                  {/* Create or join another family */}
                  <div className="pt-1">
                    {showAddFamily ? (
                      <div className="rounded-xl border border-border p-3 space-y-4">
                        {renderCreateJoin()}
                        <button
                          onClick={() => setShowAddFamily(false)}
                          className="w-full text-xs text-muted-foreground hover:text-foreground py-1"
                        >
                          {t('common.cancel', language)}
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setShowAddFamily(true)}
                        className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-dashed border-border text-sm font-medium text-primary hover:bg-primary/5 transition-colors"
                      >
                        <Users className="w-4 h-4" />
                        {t('family.add_another', language)}
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Logout Button */}
      <button
        onClick={handleLogout}
        disabled={loggingOut}
        className="w-full bg-card rounded-2xl px-4 py-3.5 flex items-center gap-3 shadow-sm border border-border hover:shadow-md transition-shadow disabled:opacity-50"
      >
        <div className="w-9 h-9 rounded-xl bg-red-500/10 flex items-center justify-center">
          <LogOut className="w-5 h-5 text-red-500" />
        </div>
        <p className="font-medium text-red-500 text-sm">
          {loggingOut ? t('common.loading', language) : t('auth.logout', language)}
        </p>
      </button>

      {/* Confirm Remove Dialog */}
      <AnimatePresence>
        {confirmRemove && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-6"
            onClick={() => setConfirmRemove(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-card rounded-2xl p-6 max-w-sm w-full shadow-xl border border-border"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-full bg-red-500/10 flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5 text-red-500" />
                </div>
                <h3 className="text-lg font-bold text-foreground">{t('family.remove_member', language)}</h3>
              </div>
              <p className="text-sm text-muted-foreground mb-5">
                {t('family.remove_confirm', language)}
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setConfirmRemove(null)}
                  className="flex-1 py-2.5 rounded-xl bg-muted text-foreground text-sm font-medium hover:bg-muted/80 transition-colors"
                >
                  {t('common.cancel', language)}
                </button>
                <button
                  onClick={() => handleRemoveMember(confirmRemove)}
                  className="flex-1 py-2.5 rounded-xl bg-red-500 text-white text-sm font-medium hover:bg-red-600 transition-colors"
                >
                  {t('family.remove_member', language)}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Confirm Transfer Admin Dialog */}
      <AnimatePresence>
        {confirmTransfer && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-6"
            onClick={() => setConfirmTransfer(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-card rounded-2xl p-6 max-w-sm w-full shadow-xl border border-border"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-full bg-amber-500/10 flex items-center justify-center">
                  <Shield className="w-5 h-5 text-amber-500" />
                </div>
                <h3 className="text-lg font-bold text-foreground">{t('family.transfer_admin', language)}</h3>
              </div>
              <p className="text-sm text-muted-foreground mb-5">
                {t('family.transfer_confirm', language)}
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setConfirmTransfer(null)}
                  className="flex-1 py-2.5 rounded-xl bg-muted text-foreground text-sm font-medium hover:bg-muted/80 transition-colors"
                >
                  {t('common.cancel', language)}
                </button>
                <button
                  onClick={() => handleTransferAdmin(confirmTransfer)}
                  className="flex-1 py-2.5 rounded-xl bg-amber-500 text-white text-sm font-medium hover:bg-amber-600 transition-colors"
                >
                  {t('family.transfer_admin', language)}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Confirm Leave Family Dialog */}
      <AnimatePresence>
        {confirmLeave && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-6"
            onClick={() => setConfirmLeave(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-card rounded-2xl p-6 w-full max-w-sm shadow-2xl border border-border"
            >
              <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-500/20 flex items-center justify-center mx-auto mb-4">
                <AlertTriangle className="w-6 h-6 text-red-500" />
              </div>
              <h3 className="text-lg font-bold text-foreground text-center mb-2">Leave Family?</h3>
              <p className="text-sm text-muted-foreground text-center mb-6">
                You will lose access to all shared shopping lists. You can rejoin using an invite code.
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setConfirmLeave(false)}
                  className="flex-1 py-2.5 rounded-xl border border-border text-sm font-medium text-foreground hover:bg-muted transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleLeaveFamily}
                  className="flex-1 py-2.5 rounded-xl bg-red-500 text-white text-sm font-semibold hover:bg-red-600 transition-colors"
                >
                  Leave
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Profile Edit Sheet */}
      <ProfileEditSheet open={showProfile} onOpenChange={setShowProfile} />
    </div>
  );
}