/**
 * TrolleyBee web analytics via PostHog.
 *
 * Set VITE_POSTHOG_KEY in your .env file:
 *   VITE_POSTHOG_KEY=phc_your_project_key
 *
 * PostHog docs: https://posthog.com/docs/libraries/js
 *
 * NOTE: posthog-js must be installed: npm install posthog-js
 */

let posthog: any = null;

export async function initAnalytics(): Promise<void> {
  const key = import.meta.env.VITE_POSTHOG_KEY as string | undefined;
  if (!key || key === 'REPLACE_ME') {
    console.debug('[Analytics] PostHog key not set — events disabled');
    return;
  }
  try {
    // Dynamic import so posthog-js is only loaded if key is present
    const { default: ph } = await import('posthog-js');
    ph.init(key, {
      api_host: 'https://app.posthog.com',
      capture_pageview: false,   // We control pageviews manually
      autocapture: false,        // Explicit events only (GDPR-friendly)
      persistence: 'localStorage',
    });
    posthog = ph;
    console.debug('[Analytics] PostHog initialized');
  } catch (e) {
    console.warn('[Analytics] PostHog init failed:', e);
  }
}

export function identifyUser(userId: string, props?: { name?: string; email?: string; language?: string }): void {
  posthog?.identify(userId, props);
}

export function resetUser(): void {
  posthog?.reset();
}

export function track(event: string, properties?: Record<string, unknown>): void {
  posthog?.capture(event, properties);
}

// ── Pre-defined events ───────────────────────────────────────────────────

export const analytics = {
  signup:          (method: 'email' | 'google') => track('signup', { method }),
  login:           (method: 'email' | 'google') => track('login', { method }),
  logout:          () => track('logout'),
  familyCreated:   (id: string)  => track('family_created', { family_id: id }),
  familyJoined:    (id: string)  => track('family_joined',  { family_id: id }),
  listCreated:     (icon: string) => track('list_created', { icon }),
  itemAdded:       (method: 'typed' | 'voice' | 'scan') => track('item_added', { method }),
  itemToggled:     (purchased: boolean) => track('item_toggled', { purchased }),
  receiptScanned:  (itemCount: number)  => track('receipt_scanned', { item_count: itemCount }),
  aiRefreshed:     (feature: 'budget' | 'nutrition' | 'expiry') => track('ai_refreshed', { feature }),
  budgetSet:       (scope: 'list' | 'family') => track('budget_set', { scope }),
  themeToggled:    (theme: string) => track('theme_toggled', { theme }),
  languageSwitched:(lang: string)  => track('language_switched', { language: lang }),
};
