/**
 * Sign-in for TrolleyBee, powered by Better Auth.
 *
 * - Email + password sign-up / sign-in
 * - Google sign-in (only switched on when GOOGLE_CLIENT_ID/SECRET are set)
 * - Password reset by email (sent through Resend when RESEND_API_KEY is set;
 *   otherwise the reset link is printed in the server log, which is handy locally)
 *
 * Better Auth stores users, sessions and linked accounts in its own tables in
 * the same Neon database. Sessions are kept in an http-only cookie, so the
 * browser never handles tokens directly.
 */
import { betterAuth } from 'better-auth';
import { getPool, query } from './db.js';

const googleConfigured = !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

async function sendEmail(to: string, subject: string, html: string, fallbackLog: string) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn(`[auth] RESEND_API_KEY not set — email to ${to} not sent. ${fallbackLog}`);
    return;
  }
  const { Resend } = await import('resend');
  const resend = new Resend(apiKey);
  const from = process.env.EMAIL_FROM || 'TrolleyBee <onboarding@resend.dev>';
  const { error } = await resend.emails.send({ from, to, subject, html });
  if (error) {
    console.error('[auth] Resend error:', error);
    throw new Error('Could not send email. Please try again later.');
  }
}

/** Every signed-in user gets a profiles row for app settings. Safe to call repeatedly. */
export async function ensureProfile(userId: string) {
  await query(
    `INSERT INTO profiles (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
    [userId],
  );
}

export const auth = betterAuth({
  appName: 'TrolleyBee',
  database: getPool(),
  basePath: '/api/auth',
  // Works on localhost, on every Vercel preview URL and on your production domain.
  baseURL: {
    allowedHosts: [
      'localhost:5173',
      '127.0.0.1:5173',
      '*.vercel.app',
      ...(process.env.APP_DOMAIN ? [process.env.APP_DOMAIN] : []),
    ],
    fallback: process.env.BETTER_AUTH_URL || 'http://localhost:5173',
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    autoSignIn: true,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      await sendEmail(
        user.email,
        'Reset your TrolleyBee password',
        `<p>Hi ${escapeHtml(user.name || '')},</p>
         <p>Someone asked to reset the password for your TrolleyBee account.
         If that was you, click the link below to choose a new password.
         The link expires in 1 hour.</p>
         <p><a href="${url}">Reset my password</a></p>
         <p>If you didn't ask for this, you can ignore this email.</p>`,
        `Reset link: ${url}`,
      );
    },
  },
  socialProviders: googleConfigured
    ? {
        google: {
          clientId: process.env.GOOGLE_CLIENT_ID!,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
          prompt: 'select_account',
        },
      }
    : undefined,
  account: {
    // Let someone who signed up with email later "Continue with Google" using the same address.
    accountLinking: { enabled: true, trustedProviders: ['google'] },
  },
  databaseHooks: {
    user: {
      create: {
        after: async (user) => {
          await ensureProfile(user.id);
        },
      },
    },
  },
});

export const isGoogleConfigured = googleConfigured;

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!));
}
