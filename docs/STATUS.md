# Status

## Live

- Site: https://thendo-money-desk.vercel.app (Vercel project `money-desk`, Hobby plan,
  deploys automatically from `main`). This project was previously `house-sookoo-data-tracker`.
- Database: Supabase project `money-desk` (`whvmbftpbrqkygnltvvz`, eu-west-2), reused from the
  empty `network-growth` project. All migrations in `supabase/migrations` applied; RLS test passes.
- Sign-in: PIN (4–8 digits). The Supabase password is HMAC(PIN_PEPPER, PIN), so the PIN can't be
  guessed against Supabase directly; the form allows 5 wrong tries per 15 minutes and 20 per day
  (`pin_lock`). Fallback: email link/code. Public sign-ups off. Owner (ALLOWED_EMAIL) plus two
  PIN-only family accounts (Brother, Sister; placeholder @example.com emails, `public.family_members`),
  added 2026-12-11; the owner sets their PINs in Settings → Family accounts.
  Site URL and redirect allow-list: the Vercel URL and `http://localhost:3000`.
- Vercel env (Production, Preview, Development): `NEXT_PUBLIC_SUPABASE_URL`,
  `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `ALLOWED_EMAIL`, `PIN_PEPPER` (sensitive). No service-role key anywhere.

## Verified in production

- Signed-out requests to every page and to `/export/json` redirect to `/login`.
- A forged session cookie is rejected.
- The anon key alone gets HTTP 401 from every table (`npm run check:anon`).
- `robots.txt` disallows everything; pages send `noindex` (meta and `X-Robots-Tag`).

## Notes

- Supabase's built-in email sender allows only a few sign-in emails per hour. If you hit the
  limit, wait an hour or add your own SMTP in Supabase → Authentication → Emails.
- Applying a future migration: paste the new file into Supabase → SQL editor, or ask Claude.
- The database is kept awake by a daily Vercel Cron call to `/api/keep-alive` (`vercel.json`),
  which makes one anonymous query that RLS refuses. It stops free-plan idle pausing only; a
  project paused by Supabase for billing reasons has to be restored from the Supabase dashboard.

## Check against bank (Today)

Enter what the banking app shows. Money Desk expects: this cycle's pocket left (unpaid bills,
unspent envelopes) + Ready to allocate + allocations to later cycles + reserves + last cycle's
leftover if not carried over. The difference can be recorded as income ("Unrecorded money (bank
check)") into Ready to allocate or a per-cycle "Free money" envelope, or, if the bank has less,
logged as unplanned spending. The gap is recomputed on the server and only acted on for a
balance entered today. Browser test: `scripts/e2e/bank-check.mjs` (20 checks).

## Friendlier everyday use (Dec 2026)

- In-app guide at `/guide` (Today header, More, welcome screen).
- Today: "Needs attention" (overdue bills with Mark all paid, bills due in 3 days, envelopes over or
  nearly empty, last cycle ended but open, nothing logged for 7+ days → bank check); first-steps
  note until anything is logged; Undo on the message after logging an entry.
- New, empty accounts get a welcome: start day + "Add the basics" (common bills and envelopes),
  after which the cycle starts by itself.
- Bottom bar: Today, Cycles, Income, History, More (Recurring moved under More).
- Browser tests: `scripts/e2e/friendly.mjs` (23 checks, fake today 2026-11-12).

## Save & spend (Dec 2026)

- `/split` (More, Today card, Income, guide): type an amount that's in the account now or just
  received. It shows: keep for needs (unpaid bills + everyday envelopes left; for received money,
  the cycle's unfunded plan), save (50% of what's free while reserves cover under one month of
  essentials, then 40%, the 20:30 savings-to-wants ratio of 50/30/20; goal 6 months), and the rest to
  spend, per day. Optional 18% tax set-aside for freelance income (SARS lowest bracket).
- Received money can be recorded and allocated in one step (plan → pocket, savings → chosen
  reserve, personal → Personal envelope, tax → a reserve named "Tax" if there is one).
- Logic: `src/lib/split.ts` (unit tested). Browser tests: `scripts/e2e/split.mjs` (21 checks,
  fake today 2026-12-12).

## Notifications (Dec 2026)

- Web Push, free (no third-party service). Settings → Notifications: turn on per device, send a test,
  choose what to hear about. Default lock-screen text has counts only, no bill names or amounts.
- Daily Vercel Cron `/api/notify` ("11 5 * * *" UTC, about 07:00–08:00 SAST on Hobby): bills overdue,
  due today or tomorrow; nothing logged for 3 days; Sunday bank check if it's a week old; new cycle
  start; an ended cycle left open (Sundays and a new cycle's first days). One message per person per day.
- No service-role key: the cron sends `CRON_SECRET` to `push_digest()`, which checks its SHA-256 hash
  in `private.push_key` and returns only what the messages need. Dead devices (404/410) are removed.
- Needs, on Vercel: `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET`; in the database:
  migration `20261214090000_push_notifications.sql` and the secret's hash in `private.push_key`.
- iPhone: works only from the Home Screen app (iOS 16.4+).
- Logic: `src/lib/notify.ts` (unit tested). Browser tests: `scripts/e2e/notify.mjs` (21 checks, a fake
  push service that decrypts the messages; fake today 2026-12-20).

## Phone ergonomics (Dec 2026)

- Bottom bar: Today · History · **+ Log** (raised, centre, thumb reach) · Income · More, with icons.
  Cycles and Allocate moved to More; tap the month's name on Today for its cycle page.
- `/log`: the log form with the amount focused, what's left per envelope, and the last five entries.
  Old `/#log` home-screen shortcuts forward there; the manifest shortcut is now `/log`.
- Today: no log form, no second bill list or totals (both on the cycle page, linked at the bottom).
- Every tap target is at least 44px (buttons, ticks via a larger hit area, expandable rows, checkbox
  lines, link lists, back links). Audited at 375px and 320px wide: no small targets, no inputs under
  16px (no iPhone zoom), no sideways scroll, nothing hidden behind the bar.

## Where to put savings (Dec 2026)

- `src/lib/where-to-save.ts` ranks where savings should go from months of essentials saved (Reserves ÷ a
  normal month from Recurring) and whether a debt bill exists: under 1 month → emergency fund only;
  1–6 months → emergency fund, then extra on debt; 6+ → debt, TFSA, RA. Tax money always last.
- Shown on Reserves and on Save & spend when there's something to save. SA limits live in `SA` and need
  updating each Budget (2026/27: TFSA R46 000/yr, R500 000 lifetime; RA 27.5% capped at R430 000;
  repo 7.25%, prime 10.75% after 19 Nov 2026).
- Emergency fund and savings are separate. The emergency fund is the spendable pots (all pots if none
  is marked); the rest are long-term savings. Months covered count the emergency fund only. Of what's
  saved, the emergency fund gets two-thirds under one month, half up to 6 months, none after
  (`EMERGENCY_SHARE_*` in split.ts); the rest is long-term. Save & spend shows them as separate rows,
  "Record it this way" asks for a pot for each, and each place under "Where to put savings" shows its
  amount and names your own pot (Flexi as emergency fund, a "Tax Free"/TFSA pot for the TFSA). The TFSA
  is always listed; debt from one month covered; RA once the fund is full.
- Save & spend uses a usual month from Recurring for "months saved" (it used what was left of the
  cycle, which showed 9.7 months instead of 0.8 near the end of December). In the last 7 days of a
  cycle it also keeps the next cycle's essentials (`NEXT_CYCLE_WITHIN`) and spreads spending to the end
  of it; "Record it this way" funds the next cycle if it exists, else leaves that part in Ready to
  allocate. Tested by `scripts/e2e/near-end.mjs` (fake date 2026-12-17).

## Look and feel (Dec 2026)

- Light/dark switch (moon/sun button on Today and More; Light / Dark / Match phone in Settings). The new
  theme grows out of the button as a circle (View Transitions). Saved in the browser and applied before
  first paint. Income, History and the cycle page use the hero card and grouped lists.
- Motion: drifting hero gradient with a light sweep, rings that fill, tiles and shortcuts that pop in,
  list rows that slide in, a burst when a bill is ticked, shine on primary buttons, a breathing Log
  button. All off under Reduce Motion.

- Redesign (17 Dec): Bricolage Grotesque display font for titles and big numbers. Today has a greeting,
  a hero card with Safe per day / Bills paid / Still due inside it, four shortcut buttons (Allocate,
  Save & spend, Bank check, Full plan), and grouped list cards. Envelopes show a ring for the share
  left. More is a grid of tiles.

- Green theme: emerald → teal gradient for the big moments: the "Left in pocket" card on Today (with a
  spent bar and a count-up number), the Log button, primary buttons, ticks. Frosted bottom bar.
  Green and teal icon tiles on More. Phone status bar and app colours match.
- Minimal copy: no page subtitles, no hint lines on More, no footnotes. Attention items show a title
  and, at most, an amount. Save & spend's reasoning sits behind "How it works". The guide is a
  third of its old length. Envelope bars turn amber at 80% used, red when over.
- Motion: sections ease in, bars grow, ticks pop, messages slide up, buttons press in. All of it is
  switched off by the phone's Reduce Motion setting.
- iPhone fix: date fields were wider and taller than other fields and stuck out of their cards.
  Every field now has the same height, and grid columns shrink instead of overflowing. The audit
  script now checks that no control sticks out of its card.

## Plan, categories, insights, guide (18 Dec 2026)

- Migration `20261218090000_categories_and_day_plans.sql`: `transactions.category`,
  `day_plans` (RLS own rows), `complete_day_plan(id, amount, today)`, and
  `import_all` covering both. Backups and CSV export include them.
- **Next month early:** Allocate shows next month's chip before it starts;
  "Set up" creates it unfunded. Cycles that start by themselves now take their
  plan from Ready to allocate (no longer assumed funded, which double counted).
- **Categories** follow Stats SA's CPI groups (COICOP 2018). Left on Auto,
  a category is worked out from the note and envelope when read. Gym is
  "Gym and sport", a want (COICOP 09.4).
- **Plan (nav):** a week strip; plans are held from the envelope that fits
  their category; ticking logs a real entry (on the plan's day if late,
  today if early); unticking or Undo reopens it. Room for a day = envelope
  money (less earlier plans) ÷ days left.
- **Insights (nav):** 50/30/20 bar (business left out), where it went by
  category, spending per cycle, money put away; at most four tips (savings
  under 20%, wants over 30%, debt over 10% of income (20/10 rule), emergency
  fund under 6 months, envelopes over in 2+ recent cycles, unplanned > 10%,
  subscriptions). Judges the last full cycle until the current one is half done.
- **Guide:** seven steps with small demos; "Show me" spotlights the real page
  (`?tour=key` → `[data-tour=key]`).
- Nav is now Today · Plan · Log · Insights · More (History and Income in More;
  Income also on Today's shortcuts).
- Tests: 218 unit; e2e walkthrough 83, bank-check 20, friendly 27, auto-cycle 14,
  split 24, notify 21, near-end 10, plan 37, insights 18, guide 13; crawl 26 pages × 4 views clean.
