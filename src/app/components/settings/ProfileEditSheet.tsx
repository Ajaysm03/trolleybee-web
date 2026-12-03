import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Drawer } from 'vaul';
import { Camera, Image as ImageIcon, Lock, Loader2, X, Check } from 'lucide-react';
import { useAuth } from '../../lib/AuthContext';
import { useLanguage } from '../../lib/LanguageContext';
import { t } from '../../lib/i18n';
import { apiFetch } from '../../lib/api';
import type { User } from '../../lib/types';
import { motion, AnimatePresence } from 'motion/react';
import { toast } from 'sonner';

interface ProfileEditSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Compress & center-crop an image file to a square JPEG.
 * Returns a base64 data URI string.
 */
function compressImage(file: File, maxSize = 256, quality = 0.8): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        // Center-crop to square
        const size = Math.min(img.width, img.height);
        const sx = (img.width - size) / 2;
        const sy = (img.height - size) / 2;
        canvas.width = maxSize;
        canvas.height = maxSize;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas context unavailable'));
        ctx.drawImage(img, sx, sy, size, size, 0, 0, maxSize, maxSize);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export function ProfileEditSheet({ open, onOpenChange }: ProfileEditSheetProps) {
  const { user, updateUserProfile, setUser } = useAuth();
  const { language } = useLanguage();
  const [name, setName] = useState(user?.name || '');
  const [avatarPreview, setAvatarPreview] = useState<string | null>(user?.avatar || null);
  const [pendingImageBase64, setPendingImageBase64] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [removingPhoto, setRemovingPhoto] = useState(false);
  const [showSourcePicker, setShowSourcePicker] = useState(false);
  const [avatarLoaded, setAvatarLoaded] = useState(!!user?.avatar);

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  // Sync with user data when sheet opens
  useEffect(() => {
    if (open) {
      setName(user?.name || '');
      setAvatarPreview(user?.avatar || null);
      setPendingImageBase64(null);
      setShowSourcePicker(false);
      setAvatarLoaded(!!user?.avatar);
    }
  }, [open, user?.name, user?.avatar]);

  const handleFileSelected = useCallback(async (file: File) => {
    setShowSourcePicker(false);
    setUploading(true);
    setAvatarLoaded(false);
    try {
      // Resize to 256 px JPEG — small enough for the server's ~300 KB limit
      let compressed = await compressImage(file, 256, 0.8);
      if (compressed.length > 280 * 1024) compressed = await compressImage(file, 256, 0.6);
      setAvatarPreview(compressed);
      setPendingImageBase64(compressed);
      // Small delay so the image has time to render before removing shimmer
      setTimeout(() => setAvatarLoaded(true), 200);
    } catch (err) {
      console.error('Image compression error:', err);
      toast.error('Failed to process image');
    } finally {
      setUploading(false);
    }
  }, []);

  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileSelected(file);
    }
    // Reset the input value so the same file can be selected again
    e.target.value = '';
  }, [handleFileSelected]);

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);

    try {
      // Step 1: If there's a pending image, upload it. The server returns the
      // full updated user, which we put straight into the auth state.
      if (pendingImageBase64) {
        const updatedUser = await apiFetch<User>('/me/avatar', {
          method: 'POST',
          body: JSON.stringify({ imageBase64: pendingImageBase64 }),
        });
        if (updatedUser && typeof updatedUser === 'object') {
          setUser(updatedUser);
          setAvatarPreview(updatedUser.avatar || null);
        }
        setPendingImageBase64(null);
      }

      // Step 2: Save name if changed (rejects on failure)
      if (name.trim() && name.trim() !== user.name) {
        await updateUserProfile({ name: name.trim() });
      }

      // Only reached when every step above succeeded
      toast.success('Profile updated');
      onOpenChange(false);
    } catch (err: unknown) {
      console.error('Profile save error:', err);
      const message = err instanceof Error && err.message ? err.message : 'Failed to save profile';
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleRemovePhoto = async () => {
    if (!user) return;
    // Photo picked but not saved yet → just discard it
    if (pendingImageBase64) {
      setPendingImageBase64(null);
      setAvatarPreview(user.avatar || null);
      return;
    }
    setRemovingPhoto(true);
    try {
      const updatedUser = await apiFetch<User>('/me/avatar', { method: 'DELETE' });
      if (updatedUser && typeof updatedUser === 'object') {
        setUser(updatedUser);
        setAvatarPreview(updatedUser.avatar || null);
      } else {
        setAvatarPreview(null);
      }
      toast.success('Photo removed');
    } catch (err: unknown) {
      console.error('Remove avatar error:', err);
      toast.error(err instanceof Error && err.message ? err.message : 'Failed to remove photo');
    } finally {
      setRemovingPhoto(false);
    }
  };

  const userInitial = user?.name?.charAt(0)?.toUpperCase() || 'U';
  const hasNameChanged = name.trim() !== (user?.name || '');
  const hasImageChanged = !!pendingImageBase64;
  const hasChanges = hasNameChanged || hasImageChanged;

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-[rgba(60,40,48,0.16)] dark:bg-black/40" />
        <Drawer.Content className="fixed bottom-0 left-0 right-0 z-50 outline-none sm:max-w-lg sm:mx-auto" aria-describedby={undefined}>
          <form
            onSubmit={(e) => { e.preventDefault(); if (!saving && hasChanges) handleSave(); }}
            className="m-0 max-h-[calc(100dvh-4rem)] overflow-y-auto rounded-t-[36px] border border-[var(--glass-border)] pt-2.5 px-5 pb-[max(2.125rem,calc(env(safe-area-inset-bottom)+1rem))] flex flex-col gap-[18px]"
            style={{
              background: 'var(--glass-strong)',
              backdropFilter: 'blur(40px) saturate(1.3)',
              WebkitBackdropFilter: 'blur(40px) saturate(1.3)',
              boxShadow: '0 -20px 60px rgba(120,70,80,0.14)',
            }}
          >
            {/* Drag handle */}
            <div aria-hidden="true" className="self-center w-11 h-[5px] rounded-full bg-foreground/20" />

            {/* Title + close */}
            <div className="flex items-center justify-between gap-3">
              <Drawer.Title className="m-0 text-[30px] font-light tracking-[-0.02em] text-foreground leading-tight">
                {t('settings.profile', language)}
              </Drawer.Title>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label={t('common.close', language)}
                className="shrink-0 w-11 h-11 rounded-full glass-tile bg-[var(--glass-tile)] text-foreground flex items-center justify-center"
              >
                <X className="w-[18px] h-[18px]" strokeWidth={2.2} />
              </button>
            </div>

            {/* Avatar + photo actions */}
            <div className="flex items-center gap-4">
              <div className="relative shrink-0 w-24 h-24">
                <div className="w-24 h-24 rounded-[34px] overflow-hidden border border-[var(--glass-border)] bg-[#F8D9C4] shadow-[0_14px_30px_rgba(120,70,80,0.14),inset_0_1px_0_#FFFFFF]">
                  {avatarPreview ? (
                    <div className="relative w-full h-full">
                      {/* Shimmer loading state */}
                      <AnimatePresence>
                        {!avatarLoaded && (
                          <motion.div
                            key="shimmer"
                            initial={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.3 }}
                            className="absolute inset-0 z-10"
                          >
                            <div className="w-full h-full bg-gradient-to-r from-[#F8D9C4] via-[#FBE9DD] to-[#F8D9C4] dark:from-white/10 dark:via-white/20 dark:to-white/10 animate-[shimmer_1.5s_infinite]" style={{ backgroundSize: '200% 100%' }} />
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <motion.img
                        key={avatarPreview}
                        src={avatarPreview}
                        alt="Avatar"
                        className="w-full h-full object-cover"
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: avatarLoaded ? 1 : 0, scale: avatarLoaded ? 1 : 0.9 }}
                        transition={{ duration: 0.4, ease: 'easeOut' }}
                        onLoad={() => setAvatarLoaded(true)}
                      />
                    </div>
                  ) : (
                    <div className="w-full h-full flex items-center justify-center font-display text-[42px] text-[#1C1C1E]">
                      {userInitial}
                    </div>
                  )}
                </div>

                {/* Upload indicator overlay */}
                {uploading && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/30 rounded-[34px]">
                    <Loader2 className="w-6 h-6 text-white animate-spin" />
                  </div>
                )}

                {/* Lime camera badge */}
                <span
                  aria-hidden="true"
                  className="absolute -right-1.5 -bottom-1.5 w-9 h-9 rounded-full bg-[#DCF24A] border-2 border-white dark:border-[var(--glass-solid)] flex items-center justify-center text-[#1C1C1E]"
                >
                  <Camera className="w-4 h-4" strokeWidth={2} />
                </span>
              </div>

              <div className="flex flex-col gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setShowSourcePicker(true)}
                  disabled={uploading}
                  className="h-11 px-[18px] rounded-full bg-[#1C1C1E] text-white text-[15px] font-medium disabled:opacity-50 dark:ring-1 dark:ring-white/10"
                >
                  Change Photo
                </button>
                {(pendingImageBase64 || user?.avatar) && (
                  <button
                    type="button"
                    onClick={handleRemovePhoto}
                    disabled={uploading || removingPhoto || saving}
                    className="h-11 px-[18px] rounded-full glass-tile bg-[var(--glass-strong)] text-foreground text-[15px] font-medium disabled:opacity-50"
                  >
                    {removingPhoto ? 'Removing…' : pendingImageBase64 ? 'Undo photo change' : 'Remove photo'}
                  </button>
                )}
              </div>
            </div>

            {/* Camera / gallery picker */}
            <AnimatePresence>
              {showSourcePicker && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 8 }}
                  transition={{ duration: 0.15 }}
                  className="-mt-1 flex items-center gap-2 flex-wrap"
                >
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="flex items-center gap-2 px-4 h-11 glass-tile bg-[var(--glass-tile)] hover:bg-[var(--glass-strong)] rounded-full text-sm font-medium text-foreground transition-colors active:scale-95"
                  >
                    <Camera className="w-4 h-4" />
                    Camera
                  </button>
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    className="flex items-center gap-2 px-4 h-11 glass-tile bg-[var(--glass-tile)] hover:bg-[var(--glass-strong)] rounded-full text-sm font-medium text-foreground transition-colors active:scale-95"
                  >
                    <ImageIcon className="w-4 h-4" />
                    Gallery
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSourcePicker(false)}
                    aria-label="Cancel photo change"
                    className="w-11 h-11 flex items-center justify-center hover:bg-[var(--glass-tile)] rounded-full text-muted-foreground transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Hidden file inputs */}
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="user"
              aria-label="Take a profile photo"
              onChange={handleInputChange}
              className="hidden"
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              aria-label="Choose a profile photo"
              onChange={handleInputChange}
              className="hidden"
            />

            {/* Name */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="profile-name" className="section-label pl-1.5">{t('auth.name', language)}</label>
              <input
                id="profile-name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={e => setName(e.target.value)}
                className="w-full h-14 px-5 rounded-full border border-[var(--glass-border)] bg-[var(--glass-strong)] text-base text-foreground placeholder:text-muted-foreground shadow-[0_8px_20px_rgba(120,70,80,0.08)] focus:ring-2 focus:ring-ring/30 outline-none transition-all"
                placeholder="Your name"
              />
            </div>

            {/* Email (read-only) */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="profile-email" className="section-label pl-1.5">{t('auth.email', language)}</label>
              <div className="relative">
                <input
                  id="profile-email"
                  type="email"
                  value={user?.email || ''}
                  readOnly
                  disabled
                  aria-describedby="profile-email-note"
                  className="w-full h-14 px-5 pr-11 rounded-full border border-dashed border-foreground/20 bg-[var(--glass-tile)] text-base text-foreground/70 cursor-not-allowed"
                />
                <Lock className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/60" aria-hidden="true" />
              </div>
              <span id="profile-email-note" className="pl-1.5 text-xs text-muted-foreground">
                Email cannot be changed
              </span>
            </div>

            {/* Save */}
            <button
              type="submit"
              disabled={saving || !hasChanges}
              className="mt-1 w-full h-14 pl-[22px] pr-1.5 rounded-full bg-[#1C1C1E] text-white text-base font-medium flex items-center justify-between disabled:opacity-50 disabled:cursor-not-allowed transition-transform active:scale-[0.98] dark:ring-1 dark:ring-white/10"
            >
              {saving ? 'Saving...' : t('common.save', language)}
              <span className="w-11 h-11 rounded-full bg-[#DCF24A] text-[#1C1C1E] flex items-center justify-center">
                {saving ? <Loader2 className="w-[18px] h-[18px] animate-spin" /> : <Check className="w-[18px] h-[18px]" strokeWidth={2.4} />}
              </span>
            </button>
          </form>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
