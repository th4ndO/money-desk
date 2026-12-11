# Money Desk

Personal pay-cycle budget: Next.js (App Router) + Supabase + Vercel.
Single user. Amounts are integer cents; dates are Africa/Johannesburg.

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in the three values
npm run dev                  # http://localhost:3000
```

Checks:

```bash
npm test            # unit tests (money, dates, cycles, seed totals)
npm run typecheck
npm run lint
npm run build
npm run check:anon  # proves the anon key alone reads nothing from any table
```

The database tests live in `supabase/tests/rls.sql`. Paste the file into the
Supabase SQL editor and run it: it prints `RLS OK` and rolls itself back.

## Database

Migrations are in `supabase/migrations`, applied in filename order.

## Sign-in

A PIN (changeable in Settings), with an email link as fallback, for `ALLOWED_EMAIL(S)` plus the family
accounts in `FAMILY_EMAILS` (`src/lib/env.ts`). There is no username: each account has its own PIN and the
PIN picks the account, so no two may share one. Family accounts are PIN-only; the owner (first allowed
email) sets or resets their PINs in Settings. Five wrong PINs lock PIN sign-in for 15 minutes, for everyone. Three layers:

1. Supabase Auth has public sign-ups turned off; the one user is invited.
2. `src/proxy.ts` and `/auth/confirm` sign out any session whose email isn't an allowed account.
3. Row Level Security limits every row to `auth.uid() = user_id`; the `anon` role has no table access.

## Using it

- **Start a new cycle:** on Today, when no cycle covers today, tap "Start [Month] cycle". Or on Cycles,
  "Start [Month] cycle" adds the one after the latest. Amounts and due dates come from Recurring.
- **Back up:** Settings → "Download full backup (JSON)". Restore it in Settings (replaces everything).
- **First run:** Settings → "Load my starting data" (only while the account is empty).

## Deploy

Live at https://thendo-money-desk.vercel.app. Every push to `main` deploys on Vercel. Set the three
variables from `.env.example` in Vercel (Production and Preview). In Supabase → Authentication →
URL configuration, the Site URL and redirect URLs must include the Vercel address. Details of the
current setup are in `docs/STATUS.md`.
