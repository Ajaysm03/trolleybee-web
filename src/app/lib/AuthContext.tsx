import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { supabase, apiFetch } from './supabase';
import type { User } from './types';
import type { Session, AuthChangeEvent } from '@supabase/supabase-js';
import { toast } from 'sonner';

interface AuthState {
  user: User | null;
  session: Session | null;
  loading: boolean;
  googleLoading: boolean;
  error: string | null;
}

interface AuthContextType extends AuthState {
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string, name: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  updateUserProfile: (updates: Partial<User>) => Promise<void>;
  refreshUser: () => Promise<void>;
}

// Use a globalThis-cached context to survive HMR (Hot Module Replacement).
const AUTH_CTX_KEY = '__trolleybee_auth_ctx__';
const AuthContext: React.Context<AuthContextType | null> =
  (globalThis as any)[AUTH_CTX_KEY] ??= createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    session: null,
    loading: true,
    googleLoading: false,
    error: null,
  });
  // Track the in-flight profile fetch so we can cancel stale ones
  const fetchIdRef = useRef(0);
  // Track whether initAuth has resolved so SIGNED_IN doesn't double-process
  const initDoneRef = useRef(false);

  const fetchUserProfile = useCallback(async (userId: string, session: Session) => {
    // Increment fetch ID — any in-flight fetch with an older ID becomes stale
    const currentFetchId = ++fetchIdRef.current;
    try {
      const authUser = session.user;
      const name = authUser.user_metadata?.name
        || authUser.user_metadata?.full_name
        || authUser.email?.split('@')[0]
        || 'User';
      const avatar_url = authUser.user_metadata?.avatar_url
        || authUser.user_metadata?.picture
        || null;

      console.log(`[Auth] Fetching profile for user ${userId} (fetchId=${currentFetchId})`);

      // Pass the session token explicitly — avoids a race where getSession()
      // hasn't persisted the new token to localStorage yet (e.g. on first login).
      const profile = await apiFetch('/user/ensure', {
        method: 'POST',
        body: JSON.stringify({
          id: userId,
          email: authUser.email,
          name,
          avatar_url,
        }),
      }, session.access_token);

      // Only apply if this is still the latest fetch
      if (fetchIdRef.current !== currentFetchId) {
        console.log(`[Auth] Stale profile fetch ignored (fetchId=${currentFetchId}, current=${fetchIdRef.current})`);
        return;
      }

      if (profile && profile.id) {
        console.log(`[Auth] Profile loaded successfully for ${profile.name}`);
        setState(prev => ({ ...prev, user: profile, session, loading: false, googleLoading: false, error: null }));
      } else {
        console.warn('[Auth] Profile fetch returned no valid profile');
        setState(prev => ({ ...prev, user: null, session, loading: false, googleLoading: false }));
      }
    } catch (err) {
      if (fetchIdRef.current !== currentFetchId) return; // stale
      console.error('[Auth] Error fetching/creating user profile:', err);
      setState(prev => ({ ...prev, user: null, session, loading: false, googleLoading: false }));
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    // ── Step 1: Register listener for ONGOING auth state changes ──
    // We explicitly skip INITIAL_SESSION here because we handle initial
    // session detection ourselves via getSession() in initAuth() below.
    // This avoids race conditions where the async callback fires
    // concurrently with our own initialization logic.
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event: AuthChangeEvent, session: Session | null) => {
        if (!mounted) return;
        console.log(`[Auth] onAuthStateChange: event=${event}, hasSession=${!!session}`);

        // Skip INITIAL_SESSION — initAuth() handles this deterministically.
        if (event === 'INITIAL_SESSION') {
          console.log('[Auth] Skipping INITIAL_SESSION (handled by initAuth)');
          return;
        }

        if (event === 'SIGNED_OUT') {
          initDoneRef.current = false;
          setState({ user: null, session: null, loading: false, googleLoading: false, error: null });
          return;
        }

        if (event === 'TOKEN_REFRESHED' && session?.user) {
          // Just refresh the session object, don't re-fetch profile
          setState(prev => prev.user ? { ...prev, session } : prev);
          return;
        }

        // SIGNED_IN — fires on new sign-in (email/password, OAuth callback).
        // After an OAuth redirect, Supabase may fire SIGNED_IN AFTER our
        // initAuth() has already loaded the profile. We only need to re-fetch
        // if we don't already have this user loaded.
        if (event === 'SIGNED_IN' && session?.user) {
          // Use functional setState to read current state without stale closure
          let alreadyLoaded = false;
          setState(prev => {
            if (prev.user && prev.user.id === session.user.id) {
              // Same user already loaded — just update session reference
              alreadyLoaded = true;
              return { ...prev, session };
            }
            return prev;
          });
          if (alreadyLoaded) return;

          // New user or no user loaded yet — fetch profile
          setState(prev => prev.loading ? prev : { ...prev, loading: true });
          await fetchUserProfile(session.user.id, session);
          return;
        }
      }
    );

    // ── Step 2: Explicit session initialization ──
    // getSession() internally awaits Supabase's _initialize(), which is the
    // method that detects and processes OAuth tokens from the URL hash.
    // By calling it explicitly we GUARANTEE we wait for token processing
    // before making any routing decisions — unlike onAuthStateChange whose
    // async callback may race with other events.
    async function initAuth() {
      try {
        console.log('[Auth] initAuth: checking for existing session...');
        console.log('[Auth] initAuth: current URL =', window.location.href);

        // Detect OAuth callback tokens in URL (implicit flow = hash, PKCE = query)
        const hashParams = new URLSearchParams(window.location.hash.substring(1));
        const isImplicitCallback = hashParams.has('access_token');
        const queryParams = new URLSearchParams(window.location.search);
        const isPKCECallback = queryParams.has('code');
        const isOAuthCallback = isImplicitCallback || isPKCECallback;

        if (isOAuthCallback) {
          console.log('[Auth] initAuth: OAuth callback detected in URL', {
            implicit: isImplicitCallback,
            pkce: isPKCECallback,
          });
        }

        const { data: { session }, error } = await supabase.auth.getSession();
        if (!mounted) return;

        if (error) {
          console.error('[Auth] initAuth getSession error:', error);
          setState(prev => ({ ...prev, loading: false, error: error.message }));
          initDoneRef.current = true;
          return;
        }

        if (session?.user) {
          console.log(`[Auth] initAuth: session found for ${session.user.email}, loading profile...`);
          // Clean OAuth params from URL so they don't interfere on refresh
          if (isOAuthCallback) {
            window.history.replaceState(null, '', window.location.pathname);
          }
          await fetchUserProfile(session.user.id, session);
        } else if (isImplicitCallback) {
          // getSession() failed to pick up the hash tokens (known race condition).
          // Manually extract the access_token and refresh_token from the hash
          // and establish the session via setSession().
          const accessToken = hashParams.get('access_token');
          const refreshToken = hashParams.get('refresh_token');

          if (accessToken && refreshToken) {
            console.log('[Auth] initAuth: getSession missed hash tokens — calling setSession manually');
            const { data: { session: manualSession }, error: setErr } =
              await supabase.auth.setSession({
                access_token: accessToken,
                refresh_token: refreshToken,
              });

            if (!mounted) return;

            if (setErr) {
              console.error('[Auth] initAuth: manual setSession error:', setErr);
              setState(prev => ({ ...prev, loading: false, error: setErr.message }));
            } else if (manualSession?.user) {
              console.log(`[Auth] initAuth: manual session established for ${manualSession.user.email}`);
              // Clean OAuth params from URL
              window.history.replaceState(null, '', window.location.pathname);
              await fetchUserProfile(manualSession.user.id, manualSession);
            } else {
              console.warn('[Auth] initAuth: manual setSession returned no session');
              setState(prev => ({ ...prev, loading: false }));
            }
          } else {
            console.warn('[Auth] initAuth: OAuth hash present but missing access/refresh tokens');
            // Clean the hash to avoid stale params
            window.history.replaceState(null, '', window.location.pathname);
            setState(prev => ({ ...prev, loading: false }));
          }
        } else if (isPKCECallback) {
          // PKCE flow: the code is in the query string. Supabase should exchange
          // it automatically via _initialize(), but if it didn't, try explicitly.
          const code = queryParams.get('code')!;
          console.log('[Auth] initAuth: getSession missed PKCE code — calling exchangeCodeForSession');
          const { data: { session: pkceSession }, error: pkceErr } =
            await supabase.auth.exchangeCodeForSession(code);

          if (!mounted) return;

          if (pkceErr) {
            console.error('[Auth] initAuth: PKCE exchange error:', pkceErr);
            setState(prev => ({ ...prev, loading: false, error: pkceErr.message }));
          } else if (pkceSession?.user) {
            console.log(`[Auth] initAuth: PKCE session established for ${pkceSession.user.email}`);
            window.history.replaceState(null, '', window.location.pathname);
            await fetchUserProfile(pkceSession.user.id, pkceSession);
          } else {
            setState(prev => ({ ...prev, loading: false }));
          }
        } else {
          console.log('[Auth] initAuth: no session found');
          setState(prev => ({ ...prev, loading: false }));
        }
      } catch (err: any) {
        if (!mounted) return;
        console.error('[Auth] initAuth error:', err);
        setState(prev => ({ ...prev, loading: false }));
      } finally {
        if (mounted) {
          initDoneRef.current = true;
        }
      }
    }

    initAuth();

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [fetchUserProfile]);

  const login = async (email: string, password: string) => {
    setState(prev => ({ ...prev, loading: true, error: null }));
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      // onAuthStateChange will handle the session → no manual fetchUserProfile needed
      // but we call it directly to avoid the brief loading flash
      if (data.session?.user) {
        await fetchUserProfile(data.session.user.id, data.session);
      }
    } catch (err: any) {
      const msg = err?.message || 'Login failed';
      setState(prev => ({ ...prev, loading: false, error: msg }));
      throw new Error(msg);
    }
  };

  const signup = async (email: string, password: string, name: string) => {
    setState(prev => ({ ...prev, loading: true, error: null }));
    try {
      const result = await apiFetch('/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ email, password, name }),
      });

      if (result.error) throw new Error(result.error);

      // Sign in after signup
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      if (data.session?.user) {
        await fetchUserProfile(data.session.user.id, data.session);
      }
    } catch (err: any) {
      const msg = err?.message || 'Signup failed';
      setState(prev => ({ ...prev, loading: false, error: msg }));
      throw new Error(msg);
    }
  };

  const loginWithGoogle = async () => {
    setState(prev => ({ ...prev, googleLoading: true, error: null }));
    try {
      // Do not forget to complete setup at https://supabase.com/docs/guides/auth/social-login/auth-google
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
          queryParams: {
            access_type: 'offline',
            prompt: 'select_account',
          },
        },
      });
      if (error) throw error;
      // Browser redirects away to Google.
      // On return, the app reloads fresh. initAuth() detects the session
      // from the URL hash tokens and loads the user profile automatically.
      // NO manual navigation is needed here.
    } catch (err: any) {
      const msg = err?.message || 'Google login failed';
      setState(prev => ({ ...prev, googleLoading: false, error: msg }));
      toast.error(msg === 'provider is not enabled'
        ? 'Google Sign-In is not configured yet. Please enable the Google provider in Supabase Auth settings.'
        : `Google Sign-In failed: ${msg}`
      );
    }
  };

  const logout = async () => {
    await supabase.auth.signOut();
    // onAuthStateChange(SIGNED_OUT) will clear state, but we also clear eagerly
    setState({ user: null, session: null, loading: false, googleLoading: false, error: null });
  };

  const updateUserProfile = async (updates: Partial<User>) => {
    if (!state.user) return;
    try {
      await apiFetch(`/user/${state.user.id}`, {
        method: 'PUT',
        body: JSON.stringify(updates),
      });
      setState(prev => ({
        ...prev,
        user: prev.user ? { ...prev.user, ...updates } : null,
      }));
    } catch (err: any) {
      console.error('Update profile error:', err);
    }
  };

  const refreshUser = async () => {
    if (!state.session?.user) return;
    await fetchUserProfile(state.session.user.id, state.session);
  };

  return (
    <AuthContext.Provider value={{ ...state, login, signup, loginWithGoogle, logout, updateUserProfile, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

// Fallback for HMR/Fast Refresh: if context is null (e.g., module boundary reset),
// return a safe default so the app renders the loading screen instead of crashing.
const noop = async () => {};
const authFallback: AuthContextType = {
  user: null,
  session: null,
  loading: true,
  googleLoading: false,
  error: null,
  login: noop as any,
  signup: noop as any,
  loginWithGoogle: noop as any,
  logout: noop as any,
  updateUserProfile: noop as any,
  refreshUser: noop as any,
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  return ctx ?? authFallback;
}