/**
 * Who is signed in, and the sign-in / sign-up / sign-out actions.
 *
 * Sign-in is handled by Better Auth (see server/auth.ts). The session lives in a
 * secure http-only cookie, so this file never touches tokens: it just asks the
 * API "who am I?" (GET /api/me) and keeps the answer in `user`.
 */
import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { apiFetch, authClient, ApiError } from './api';
import type { User } from './types';

interface AuthState {
  user: User | null;
  /** True only while the app first checks whether someone is signed in. */
  loading: boolean;
  googleLoading: boolean;
  error: string | null;
}

interface AuthContextType extends AuthState {
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string, name: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  /** Saves name / language / theme. Rejects if the server refused the change. */
  updateUserProfile: (updates: Partial<User>) => Promise<void>;
  /** Re-reads the profile from the server (after joining a family, etc.). */
  refreshUser: () => Promise<void>;
  /** Replace the user object with one the server just returned. */
  setUser: (user: User) => void;
}

// Cached on globalThis so the context survives Vite hot reloads.
const AUTH_CTX_KEY = '__trolleybee_auth_ctx__';
const AuthContext: React.Context<AuthContextType | null> =
  (globalThis as any)[AUTH_CTX_KEY] ??= createContext<AuthContextType | null>(null);

/** localStorage keys that hold per-user data and must be cleared on sign-out. */
const PER_USER_STORAGE_KEYS = ['trolleybee_ai_cache'];

/** Turn Better Auth error codes into friendly sentences. */
function authErrorMessage(error: { code?: string; message?: string; status?: number } | null | undefined, fallback: string) {
  switch (error?.code) {
    case 'INVALID_EMAIL_OR_PASSWORD': return 'Incorrect email or password.';
    case 'USER_ALREADY_EXISTS':
    case 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL': return 'An account with this email already exists. Try logging in instead.';
    case 'PASSWORD_TOO_SHORT': return 'Password must be at least 8 characters.';
    case 'INVALID_EMAIL': return 'Please enter a valid email address.';
  }
  if (error?.status === 429) return 'Too many attempts. Please wait a minute and try again.';
  return error?.message || fallback;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    loading: true,
    googleLoading: false,
    error: null,
  });
  // Ignore answers from older "who am I?" requests if a newer one was started.
  const fetchIdRef = useRef(0);

  const loadUser = useCallback(async (): Promise<User | null> => {
    const fetchId = ++fetchIdRef.current;
    try {
      const me = await apiFetch<User>('/me');
      if (fetchId === fetchIdRef.current) {
        setState(prev => ({ ...prev, user: me, loading: false, error: null }));
      }
      return me;
    } catch (err) {
      if (fetchId !== fetchIdRef.current) return null;
      if (err instanceof ApiError && err.status === 401) {
        setState(prev => ({ ...prev, user: null, loading: false }));
        return null;
      }
      // Network/server problem: keep whatever we had, stop the splash screen.
      console.error('[Auth] Could not load profile:', err);
      setState(prev => ({ ...prev, loading: false, error: (err as Error).message }));
      throw err;
    }
  }, []);

  // Initial check on app start.
  useEffect(() => {
    loadUser().catch(() => {});
  }, [loadUser]);

  // If any API call says "not signed in" (session expired / signed out on
  // another device), drop the user so the route guards send them to /login.
  useEffect(() => {
    const onUnauthorized = () => setState(prev => (prev.user ? { ...prev, user: null } : prev));
    window.addEventListener('trolleybee:unauthorized', onUnauthorized);
    return () => window.removeEventListener('trolleybee:unauthorized', onUnauthorized);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    setState(prev => ({ ...prev, error: null }));
    const { error } = await authClient.signIn.email({ email, password });
    if (error) {
      const msg = authErrorMessage(error, 'Login failed. Please try again.');
      setState(prev => ({ ...prev, error: msg }));
      throw new Error(msg);
    }
    await loadUser();
  }, [loadUser]);

  const signup = useCallback(async (email: string, password: string, name: string) => {
    setState(prev => ({ ...prev, error: null }));
    const { error } = await authClient.signUp.email({ email, password, name });
    if (error) {
      const msg = authErrorMessage(error, 'Sign up failed. Please try again.');
      setState(prev => ({ ...prev, error: msg }));
      throw new Error(msg);
    }
    await loadUser();
  }, [loadUser]);

  const loginWithGoogle = useCallback(async () => {
    setState(prev => ({ ...prev, googleLoading: true, error: null }));
    const origin = window.location.origin;
    const { error } = await authClient.signIn.social({
      provider: 'google',
      // After Google, come back to the app (or to /login with ?error=… if it failed).
      callbackURL: `${origin}/`,
      errorCallbackURL: `${origin}/login`,
    });
    if (error) {
      const msg = error.status === 404 || /provider/i.test(error.message || '')
        ? 'Google sign-in is not set up yet.'
        : authErrorMessage(error, 'Google sign-in failed.');
      setState(prev => ({ ...prev, googleLoading: false, error: msg }));
      throw new Error(msg);
    }
    // On success the browser is redirected to Google; nothing else to do here.
  }, []);

  const logout = useCallback(async () => {
    try {
      await authClient.signOut();
    } finally {
      for (const key of PER_USER_STORAGE_KEYS) {
        try { localStorage.removeItem(key); } catch { /* storage unavailable */ }
      }
      fetchIdRef.current++;
      setState({ user: null, loading: false, googleLoading: false, error: null });
    }
  }, []);

  const updateUserProfile = useCallback(async (updates: Partial<User>) => {
    const body: Record<string, unknown> = {};
    if (updates.name !== undefined) body.name = updates.name;
    if (updates.language !== undefined) body.language = updates.language;
    if (updates.theme_preference !== undefined) body.theme_preference = updates.theme_preference;
    const updated = await apiFetch<User>('/me', { method: 'PUT', body: JSON.stringify(body) });
    setState(prev => ({ ...prev, user: updated }));
  }, []);

  const refreshUser = useCallback(async () => {
    await loadUser();
  }, [loadUser]);

  const setUser = useCallback((user: User) => {
    setState(prev => ({ ...prev, user }));
  }, []);

  return (
    <AuthContext.Provider
      value={{ ...state, login, signup, loginWithGoogle, logout, updateUserProfile, refreshUser, setUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// Fallback for hot reload: if the context is missing, render the loading screen instead of crashing.
const noop = async () => {};
const authFallback: AuthContextType = {
  user: null,
  loading: true,
  googleLoading: false,
  error: null,
  login: noop,
  signup: noop,
  loginWithGoogle: noop,
  logout: noop,
  updateUserProfile: noop,
  refreshUser: noop,
  setUser: () => {},
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  return ctx ?? authFallback;
}
