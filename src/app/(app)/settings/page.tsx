import { signOut } from "@/app/actions";
import { DownloadLink } from "@/components/DownloadLink";
import { PageHeader } from "@/components/PageHeader";
import { requireUser } from "@/lib/auth";
import { BACKUP_TABLES } from "@/lib/backup";
import { getSettings } from "@/lib/data";
import { isOwnerEmail, vapidPublicKey } from "@/lib/env";
import type { NotifyPrefs } from "@/lib/notify";
import { NotificationsCard } from "./NotificationsCard";
import { ThemePicker } from "@/components/ThemeToggle";
import { ChangePinForm, FamilyPinForm, ImportForm, LoadStartingData, ResetForm, StartDayForm } from "./forms";

export const metadata = { title: "Settings" };

const CSV_LABELS: Record<string, string> = {
  recurring_items: "Recurring items",
  cycles: "Cycles",
  cycle_items: "Cycle items",
  transactions: "Spending",
  income: "Income",
  reserves: "Reserves",
  todos: "To-dos",
  allocations: "Allocations",
  wishlist: "Wish list",
  day_plans: "Day plans",
};

export default async function SettingsPage() {
  const { supabase, user } = await requireUser();
  const [settings, recurring, cycles, family] = await Promise.all([
    getSettings(supabase),
    supabase.from("recurring_items").select("id", { count: "exact", head: true }),
    supabase.from("cycles").select("id", { count: "exact", head: true }),
    supabase.rpc("family_list"),
  ]);
  // Read on its own so the page still works before the notifications migration.
  const notify = await supabase.from("settings").select("notify_details, notify_bills, notify_log, notify_bank").maybeSingle();
  // And again for the day-plans switch, which came later.
  const plansPref = await supabase.from("settings").select("notify_plans").maybeSingle();
  const prefs: NotifyPrefs | null =
    notify.error || !notify.data
      ? null
      : {
          details: notify.data.notify_details,
          bills: notify.data.notify_bills,
          log: notify.data.notify_log,
          bank: notify.data.notify_bank,
          plans: plansPref.error || !plansPref.data ? undefined : plansPref.data.notify_plans,
        };
  const members = (family.data ?? []) as { user_id: string; label: string }[];
  // The starting data is the owner's own budget, so only their account is offered it.
  const empty = isOwnerEmail(user.email) && (recurring.count ?? 0) === 0 && (cycles.count ?? 0) === 0;

  return (
    <div className="space-y-8">
      <PageHeader title="Settings" subtitle={<>Signed in as <span className="break-all">{user.email}</span></>} />

      {empty && (
        <section className="card space-y-3" aria-labelledby="start-title">
          <h2 id="start-title" className="font-semibold">Starting data</h2>
          <LoadStartingData />
        </section>
      )}

      <section className="card space-y-3" aria-labelledby="look-title">
        <h2 id="look-title" className="font-semibold">Appearance</h2>
        <ThemePicker />
      </section>

      <NotificationsCard publicKey={vapidPublicKey()} prefs={prefs} />

      <section className="card space-y-3" aria-labelledby="cycle-title">
        <h2 id="cycle-title" className="font-semibold">Cycles</h2>
        <StartDayForm day={settings.cycle_start_day} />
      </section>

      <section className="card space-y-3" aria-labelledby="export-title">
        <h2 id="export-title" className="font-semibold">Back up</h2>
        <DownloadLink href="/export/json" className="btn btn-primary">Download full backup (JSON)</DownloadLink>
        <details>
          <summary className="text-sm text-muted hover:text-text">Spreadsheet files (CSV)</summary>
          <ul className="link-list mt-2">
            {BACKUP_TABLES.map((t) => (
              <li key={t}><DownloadLink href={`/export/csv/${t}`} className="link">{CSV_LABELS[t]}</DownloadLink></li>
            ))}
          </ul>
        </details>
      </section>

      <section className="card space-y-3" aria-labelledby="import-title">
        <h2 id="import-title" className="font-semibold">Restore from a backup</h2>
        <ImportForm />
      </section>

      <section className="card space-y-3" aria-labelledby="pin-title">
        <h2 id="pin-title" className="font-semibold">PIN</h2>
        <ChangePinForm />
      </section>

      {members.length > 0 && (
        <section className="card space-y-3" aria-labelledby="family-title">
          <h2 id="family-title" className="font-semibold">Family accounts</h2>
          <p className="text-sm text-muted">
            Each person sees only their own. Reset a forgotten PIN here.
          </p>
          {members.map((m) => (
            <FamilyPinForm key={m.user_id} id={m.user_id} label={m.label} />
          ))}
        </section>
      )}

      <section className="card space-y-3 border-bad" aria-labelledby="reset-title">
        <h2 id="reset-title" className="font-semibold text-bad">Start over</h2>
        <ResetForm day={settings.cycle_start_day} />
      </section>

      <form action={signOut}>
        <button type="submit" className="btn btn-secondary">Sign out</button>
      </form>
    </div>
  );
}
