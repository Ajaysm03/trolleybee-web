import React, { useState, useEffect, useRef, Component } from 'react';
import type { ReactNode, ErrorInfo } from 'react';
import { RouterProvider } from 'react-router';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from './lib/AuthContext';
import { CurrencyProvider } from './lib/currencyContext';
import { router } from './routes';
import { Loader2 } from 'lucide-react';
import { GlassArt, GlassArtSprite } from './components/glass/GlassArt';
import { GlassBlobs } from './components/glass/GlassField';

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
        <div className="h-dvh flex flex-col items-center justify-center bg-background">
          <GlassArt art="trolley" size={80} className="mb-6" />
          <h1 className="wordmark text-4xl text-foreground mb-2">trolleybee</h1>
          <p className="text-muted-foreground mb-4">Something went wrong</p>
          <button
            onClick={() => {
              this.setState({ hasError: false });
              window.location.reload();
            }}
            className="h-11 px-6 bg-primary text-primary-foreground rounded-full font-medium"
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
 * AuthGate — shows a splash screen until the app knows whether someone is
 * signed in (GET /api/me), then renders the router. It latches: once the
 * router is shown it is never unmounted, so navigation state is preserved.
 */
function AuthGate() {
  const { loading } = useAuth();
  const [ready, setReady] = useState(false);
  const hasResolved = useRef(false);

  useEffect(() => {
    if (!loading && !hasResolved.current) {
      hasResolved.current = true;
      setReady(true);
    }
  }, [loading]);

  if (!ready) {
    return (
      <div className="h-dvh flex flex-col items-center justify-center relative">
        <div className="glass-strong w-28 h-28 rounded-[36px] flex items-center justify-center mb-6 glass-rise">
          <GlassArt art="trolley" size={84} />
        </div>
        <h1 className="wordmark text-4xl text-foreground mb-2">trolleybee</h1>
        <Loader2 className="w-6 h-6 text-foreground/70 animate-spin mt-4" aria-label="Loading" />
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
          borderRadius: '18px',
          fontSize: '14px',
        },
      }}
    />
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <GlassArtSprite />
      {/* Orchard Glass colour field behind every screen */}
      <div aria-hidden="true" className="fixed inset-0 -z-10" style={{ background: 'var(--background)' }}>
        <GlassBlobs />
      </div>
      <AuthProvider>
        <CurrencyProvider>
          <ThemedToaster />
          <AuthGate />
        </CurrencyProvider>
      </AuthProvider>
    </AppErrorBoundary>
  );
}
