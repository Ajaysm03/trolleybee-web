import { createBrowserRouter, Navigate } from 'react-router';
import { lazy, Suspense } from 'react';
import { AuthGuard, ProtectedRoute, FamilySetupLayout } from './components/auth/RouteGuards';
import { AppLayout } from './components/layout/AppLayout';
import { TabLayout } from './components/layout/TabLayout';

// Lazy-loaded tab pages (each becomes its own JS chunk)
const LoginPage        = lazy(() => import('./components/auth/LoginPage').then(m => ({ default: m.LoginPage })));
const SignUpPage        = lazy(() => import('./components/auth/SignUpPage').then(m => ({ default: m.SignUpPage })));
const ForgotPasswordPage = lazy(() => import('./components/auth/ForgotPasswordPage').then(m => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import('./components/auth/ResetPasswordPage').then(m => ({ default: m.ResetPasswordPage })));
const JoinInvitePage   = lazy(() => import('./components/family/JoinInvitePage').then(m => ({ default: m.JoinInvitePage })));
const ListsHome        = lazy(() => import('./components/lists/ListsHome').then(m => ({ default: m.ListsHome })));
const ListDetailPage   = lazy(() => import('./pages/ListDetailPage').then(m => ({ default: m.ListDetailPage })));
const AnalyticsPage    = lazy(() => import('./components/analytics/AnalyticsPage').then(m => ({ default: m.AnalyticsPage })));
const ReceiptScanner   = lazy(() => import('./components/receipt/ReceiptScanner').then(m => ({ default: m.ReceiptScanner })));
const AiHubPage        = lazy(() => import('./components/ai/AiHubPage').then(m => ({ default: m.AiHubPage })));
const SettingsPage     = lazy(() => import('./components/settings/SettingsPage').then(m => ({ default: m.SettingsPage })));
const ActivityFeedPage = lazy(() => import('./components/activity/ActivityFeedPage').then(m => ({ default: m.ActivityFeedPage })));

const PageLoader = () => (
  <div className="flex items-center justify-center h-full min-h-[200px]">
    <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
  </div>
);

const withSuspense = (Comp: React.ComponentType) => () => (
  <Suspense fallback={<PageLoader />}><Comp /></Suspense>
);

export const router = createBrowserRouter([
  // ===== Public auth routes (redirect away if already authenticated) =====
  {
    Component: AuthGuard,
    children: [
      { path: '/login', Component: withSuspense(LoginPage) },
      { path: '/signup', Component: withSuspense(SignUpPage) },
      { path: '/forgot-password', Component: withSuspense(ForgotPasswordPage) },
    ],
  },

  // ===== Always reachable (signed in or not) =====
  // Opened from the password-reset email.
  { path: '/reset-password', Component: withSuspense(ResetPasswordPage) },
  // Invite links / QR codes: /join?code=ABC123
  { path: '/join', Component: withSuspense(JoinInvitePage) },

  // ===== Family setup (auth required, no family group yet) =====
  { path: '/family-setup', Component: FamilySetupLayout },

  // ===== Main authenticated app (auth + family group required) =====
  {
    path: '/',
    Component: ProtectedRoute,
    children: [
      {
        Component: AppLayout,
        children: [
          {
            // Tabbed pages with header + bottom nav
            Component: TabLayout,
            children: [
              { index: true, element: <Navigate to="/lists" replace /> },
              { path: 'lists', Component: withSuspense(ListsHome) },
              { path: 'analytics', Component: withSuspense(AnalyticsPage) },
              { path: 'receipt', Component: withSuspense(ReceiptScanner) },
              { path: 'ai', Component: withSuspense(AiHubPage) },
              { path: 'activity', Component: withSuspense(ActivityFeedPage) },
              { path: 'settings', Component: withSuspense(SettingsPage) },
            ],
          },
          // Full-screen list detail (no bottom nav)
          { path: 'lists/:listId', Component: withSuspense(ListDetailPage) },
          // Catch-all within authenticated app
          { path: '*', element: <Navigate to="/lists" replace /> },
        ],
      },
    ],
  },
]);
