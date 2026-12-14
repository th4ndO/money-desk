/**
 * Environment variables, read lazily so `next build` doesn't need them and a
 * missing one fails with a message saying which. NEXT_PUBLIC_* values must
 * be referenced literally for Next.js to inline them into the browser bundle.
 */

function required(name: string, value: string | undefined): string {
  if (!value) throw new Error(`Missing environment variable ${name}. See .env.example.`);
  return value;
}

export function supabaseUrl(): string {
  return required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL);
}

export function supabaseAnonKey(): string {
  return required("NEXT_PUBLIC_SUPABASE_ANON_KEY", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

/**
 * Server only. The email addresses allowed to sign in, one account each,
 * from ALLOWED_EMAILS (comma-separated) or the older single ALLOWED_EMAIL.
 * The first one is the owner's.
 */
export function allowedEmails(): string[] {
  const raw = process.env.ALLOWED_EMAILS || process.env.ALLOWED_EMAIL;
  const list = parseEmailList(`${required("ALLOWED_EMAILS", raw)},${FAMILY_EMAILS.join(",")}`);
  if (list.length === 0) throw new Error("ALLOWED_EMAILS has no email addresses in it.");
  return list;
}

/**
 * Family accounts (see supabase/migrations/*_family_accounts.sql). They sign
 * in by PIN only, so these addresses are placeholders that never get mail;
 * the owner resets a forgotten PIN in Settings.
 */
export const FAMILY_EMAILS = ["brother@example.com", "sister@example.com"];

export function parseEmailList(raw: string): string[] {
  const seen = new Set<string>();
  for (const part of raw.split(",")) {
    const email = part.trim().toLowerCase();
    if (email) seen.add(email);
  }
  return [...seen];
}

export function isAllowedEmail(email: string | null | undefined): boolean {
  return !!email && allowedEmails().includes(email.trim().toLowerCase());
}

/** The first allowed email: the account the starting data belongs to. */
export function isOwnerEmail(email: string | null | undefined): boolean {
  return !!email && email.trim().toLowerCase() === allowedEmails()[0];
}

/** Server only. Secret mixed into the PIN; see lib/pin.ts. */
export function pinPepper(): string {
  return required("PIN_PEPPER", process.env.PIN_PEPPER);
}

/** Web Push. Notifications are simply unavailable until these are set. */
export function vapidPublicKey(): string | null {
  return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || null;
}

export function vapidPrivateKey(): string | null {
  return process.env.VAPID_PRIVATE_KEY || null;
}

/** Shared by Vercel Cron (sent as a Bearer token) and push_digest in the database. */
export function cronSecret(): string | null {
  return process.env.CRON_SECRET || null;
}
