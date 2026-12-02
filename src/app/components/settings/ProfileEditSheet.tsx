import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Drawer } from 'vaul';
import { Camera, Image as ImageIcon, Lock, Loader2, X } from 'lucide-react';
import { useAuth } from '../../lib/AuthContext';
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
        <Drawer.Overlay className="fixed inset-0 bg-black/40 z-50" />
        <Drawer.Content className="fixed bottom-0 left-0 right-0 z-50 outline-none" aria-describedby={undefined}>
          <div className="bg-card rounded-t-3xl shadow-2xl pb-[env(safe-area-inset-bottom)]">
            {/* Drag handle */}
            <div className="flex justify-center pt-3 pb-1">
              <div className="w-10 h-1 rounded-full bg-muted-foreground/30" />
            </div>

            <Drawer.Title className="text-center text-lg font-bold text-foreground pb-2">
              Edit Profile
            </Drawer.Title>

            <div className="px-6 pb-[max(2rem,env(safe-area-inset-bottom))]">
              {/* Avatar section */}
              <div className="flex flex-col items-center mb-6">
                {/* Circular avatar preview */}
                <div className="relative mb-3">
                  <div className="w-24 h-24 rounded-full overflow-hidden ring-4 ring-primary/20">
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
                              <div className="w-full h-full bg-gradient-to-r from-gray-200 via-gray-100 to-gray-200 dark:from-gray-700 dark:via-gray-600 dark:to-gray-700 animate-[shimmer_1.5s_infinite]" style={{ backgroundSize: '200% 100%' }} />
                            </motion.div>
                          )}
                        </AnimatePresence>

                        {/* Actual image */}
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
                      <div className="w-full h-full bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center text-primary-foreground text-3xl font-bold">
                        {userInitial}
                      </div>
                    )}
                  </div>

                  {/* Upload indicator overlay */}
                  {uploading && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/30 rounded-full">
                      <Loader2 className="w-6 h-6 text-white animate-spin" />
                    </div>
                  )}
                </div>

                {/* Change Photo button */}
                <button
                  onClick={() => setShowSourcePicker(true)}
                  disabled={uploading}
                  className="text-sm font-semibold text-primary hover:text-primary-hover active:text-primary/80 transition-colors disabled:opacity-50"
                >
                  Change Photo
                </button>
                {(pendingImageBase64 || user?.avatar) && (
                  <button
                    onClick={handleRemovePhoto}
                    disabled={uploading || removingPhoto || saving}
                    className="mt-1 text-xs font-medium text-muted-foreground hover:text-destructive transition-colors disabled:opacity-50"
                  >
                    {removingPhoto ? 'Removing…' : pendingImageBase64 ? 'Undo photo change' : 'Remove photo'}
                  </button>
                )}

                {/* Source picker modal */}
                <AnimatePresence>
                  {showSourcePicker && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 8 }}
                      transition={{ duration: 0.15 }}
                      className="mt-3 flex items-center gap-3"
                    >
                      <button
                        onClick={() => cameraInputRef.current?.click()}
                        className="flex items-center gap-2 px-4 py-2.5 bg-muted hover:bg-muted/80 rounded-xl text-sm font-medium text-foreground transition-colors active:scale-95"
                      >
                        <Camera className="w-4 h-4" />
                        Camera
                      </button>
                      <button
                        onClick={() => galleryInputRef.current?.click()}
                        className="flex items-center gap-2 px-4 py-2.5 bg-muted hover:bg-muted/80 rounded-xl text-sm font-medium text-foreground transition-colors active:scale-95"
                      >
                        <ImageIcon className="w-4 h-4" />
                        Gallery
                      </button>
                      <button
                        onClick={() => setShowSourcePicker(false)}
                        aria-label="Cancel photo change"
                        className="p-2 hover:bg-muted rounded-lg text-muted-foreground transition-colors"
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
              </div>

              {/* Name field */}
              <div className="mb-4">
                <label htmlFor="profile-name" className="block text-sm font-medium text-foreground/80 mb-1.5">Name</label>
                <input
                  id="profile-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-border bg-input-background text-foreground focus:bg-card focus:border-primary focus:ring-2 focus:ring-primary/20 dark:focus:ring-primary/20 outline-none text-sm font-medium transition-all"
                  placeholder="Your name"
                />
              </div>

              {/* Email field (read-only) */}
              <div className="mb-6">
                <label htmlFor="profile-email" className="block text-sm font-medium text-foreground/80 mb-1.5">Email</label>
                <div className="relative">
                  <input
                    id="profile-email"
                    type="email"
                    value={user?.email || ''}
                    readOnly
                    disabled
                    className="w-full px-4 py-3 pr-10 rounded-xl border border-border bg-muted text-sm text-muted-foreground cursor-not-allowed"
                  />
                  <Lock className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/50" />
                </div>
                <p className="text-[11px] text-muted-foreground mt-1.5 ml-1">
                  Email cannot be changed
                </p>
              </div>

              {/* Save button */}
              <button
                onClick={handleSave}
                disabled={saving || !hasChanges}
                className="w-full py-3.5 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-lg shadow-primary/20 dark:shadow-primary/20 transition-all active:scale-[0.98]"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  'Save'
                )}
              </button>
            </div>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}