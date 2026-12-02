import React, { useState, useEffect, useRef, Component } from 'react';
import type { ReactNode, ErrorInfo } from 'react';
import { RouterProvider } from 'react-router';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from './lib/AuthContext';
import { CurrencyProvider } from './lib/currencyContext';
import { router } from './routes';
import { Loader2 } from 'lucide-react';
import trolleyBeeLogo from 'figma:asset/b6430b3fab5e6241c0b16cd1d758c1cb8ef14200.png';

// Apply cached theme immediately on module load (before React renders)
// This prevents a flash of wrong theme on page refresh
(function initTheme() {
  try {
    const stored = localStorage.getItem('trolleybee-theme');
    const pref = (stored === 'light' || stored === 'dark' || stored === 'system') ? stored : 'system';
    const resolved = pref === 'system'
      ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      : pref;
    if (resolved === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    document.documentElement.style.colorScheme = resolved;
  } catch {}
})();

// Error boundary to catch and recover from render errors (e.g., HMR context mismatches)
class AppErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('AppErrorBoundary caught:', error, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="h-screen flex flex-col items-center justify-center bg-background">
          <img src={trolleyBeeLogo} alt="TrolleyBee" className="w-20 h-20 object-contain mb-6" />
          <h1 className="text-2xl font-bold text-foreground mb-2">TrolleyBee</h1>
          <p className="text-muted-foreground mb-4">Something went wrong</p>
          <button
            onClick={() => {
              this.setState({ hasError: false });
              window.location.reload();
            }}
            className="px-6 py-2 bg-primary text-primary-foreground rounded-xl font-medium"
          >
            Reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * AuthGate — the SINGLE point that decides when to show the router.
 *
 * Problem it solves:
 *   After an OAuth redirect, the app reloads at "/". If RouterProvider renders
 *   BEFORE Supabase has restored the session, ProtectedRoute sees user=null
 *   and fires <Navigate to="/login" replace />, sending the user to the login
 *   page even though they just authenticated.
 *
 * How it works:
 *   1. On app start, auth `loading` is `true` while Supabase processes the
 *      session (from localStorage, URL hash tokens, etc.).
 *   2. AuthGate shows a splash screen and does NOT render RouterProvider.
 *   3. Once `loading` becomes `false` for the first time (initial auth check
 *      complete), AuthGate latches `ready = true` and renders RouterProvider.
 *   4. `ready` is a one-way latch — it never goes back to `false`. This means
 *      the router is never unmounted once rendered (preserving navigation state).
 *   5. If `loading` goes back to `true` later (e.g., during login()), the
 *      route guards inside the router handle it with their own loading screens.
 */
function AuthGate() {
  const { loading } = useAuth();
  const [ready, setReady] = useState(false);
  const hasResolved = useRef(false);

  useEffect(() => {
    if (!loading && !hasResolved.current) {
      hasResolved.current = true;
      setReady(true);
      console.log('[AuthGate] Initial auth check complete — rendering router');
    }
  }, [loading]);

  if (!ready) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-background">
        <img src={trolleyBeeLogo} alt="TrolleyBee" className="w-20 h-20 object-contain mb-6" />
        <h1 className="text-2xl font-bold text-foreground mb-2">TrolleyBee</h1>
        <Loader2 className="w-6 h-6 text-primary animate-spin mt-4" />
      </div>
    );
  }

  return <RouterProvider router={router} />;
}

function ThemedToaster() {
  // Read dark mode from the DOM directly so the Toaster works
  // regardless of whether ThemeProvider is mounted
  const [isDark, setIsDark] = useState(() =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
  );

  useEffect(() => {
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains('dark'));
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  return (
    <Toaster
      theme={isDark ? 'dark' : 'light'}
      position="top-center"
      toastOptions={{
        style: {
          borderRadius: '12px',
          fontSize: '14px',
        },
      }}
    />
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AuthProvider>
        <CurrencyProvider>
          <ThemedToaster />
          <AuthGate />
        </CurrencyProvider>
      </AuthProvider>
    </AppErrorBoundary>
  );
}
