"use server";

import { createClient as createPlainClient } from "@supabase/supabase-js";
import { refresh } from "next/cache";
import { z } from "zod";
import { type ActionResult, NETWORK_FAIL, fail, ok, parseForm } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { backupCounts, parseBackup } from "@/lib/backup";
import { getSettings } from "@/lib/data";
import { todayJHB } from "@/lib/dates";
import { allowedEmails, isOwnerEmail, pinPepper, supabaseAnonKey, supabaseUrl } from "@/lib/env";
import { PIN_RE, pinToPassword } from "@/lib/pin";
import { buildSeedBackup } from "@/lib/seed-data";

export async function saveStartDay(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = parseForm(
    z.object({ cycle_start_day: z.coerce.number().int().min(1, "Pick a day from 1 to 28.").max(28, "Pick a day from 1 to 28.") }),
    fd,
  );
  if (!parsed.ok) return parsed.result;
  const { supabase } = await requireUser();
  const settings = await getSettings(supabase);
  const { error } = await supabase.from("settings").update({ cycle_start_day: parsed.data.cycle_start_day }).eq("id", settings.id);
  if (error) return fail(NETWORK_FAIL);
  refresh();
  return ok(`New cycles will start on day ${parsed.data.cycle_start_day}`);
}

export async function loadStartingData(): Promise<ActionResult> {
  const { supabase, user } = await requireUser();
  if (!isOwnerEmail(user.email)) return fail("The starting data is only for the main account.");
  const [recurring, cycles] = await Promise.all([
    supabase.from("recurring_items").select("id", { count: "exact", head: true }),
    supabase.from("cycles").select("id", { count: "exact", head: true }),
  ]);
  if (recurring.error || cycles.error) return fail(NETWORK_FAIL);
  if ((recurring.count ?? 0) > 0 || (cycles.count ?? 0) > 0) {
    return fail("You already have data, so the starting data wasn't loaded. Nothing was changed.");
  }
  const { error } = await supabase.rpc("import_all", { p: buildSeedBackup(todayJHB()) });
  if (error) return fail(`Couldn't load the starting data: ${error.message}`);
  refresh();
  return ok("Loaded your starting data: 3 cycles, 19 recurring items, 2 reserves, 5 to-dos");
}

export async function importBackup(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const json = fd.get("backup");
  if (typeof json !== "string" || json.length === 0) return fail("Choose a backup file first.");
  if (fd.get("confirm") !== "REPLACE") return fail("Type REPLACE to confirm.");
  const parsed = parseBackup(json);
  if (!parsed.ok) return fail(parsed.error);

  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("import_all", { p: parsed.backup });
  if (error) return fail(`Import failed and nothing was changed: ${error.message}`);
  refresh();
  const c = backupCounts(parsed.backup);
  return ok(`Restored ${c.cycles} cycles, ${c.transactions} spends, ${c.income} income entries`);
}

export async function changePin(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const pin = String(fd.get("pin") ?? "").trim();
  const again = String(fd.get("pin_again") ?? "").trim();
  if (!PIN_RE.test(pin)) return fail("Use 4 to 8 digits.");
  if (pin !== again) return fail("The two PINs don't match.");
  const { supabase, user } = await requireUser();
  const password = pinToPassword(pin, pinPepper());
  // The PIN alone picks the account at sign-in, so no two accounts may share one.
  const taken = await pinUsedByAnother(user.email ?? "", password);
  if (taken === null) return fail(NETWORK_FAIL);
  if (taken) return fail("Pick a different PIN.");
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return fail(NETWORK_FAIL);
  return ok("PIN changed. Use the new one next time you sign in.");
}

/**
 * Whether another account already signs in with this password (true/false),
 * or null if that couldn't be checked. Uses a throwaway client so the
 * check never touches the signed-in user's session cookie.
 */
async function pinUsedByAnother(myEmail: string, password: string): Promise<boolean | null> {
  const me = myEmail.trim().toLowerCase();
  for (const email of allowedEmails()) {
    if (email === me) continue;
    const probe = createPlainClient(supabaseUrl(), supabaseAnonKey(), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await probe.auth.signInWithPassword({ email, password });
    if (data.session) {
      await probe.auth.signOut({ scope: "local" });
      return true;
    }
    if (error && error.status !== 400) return null;
  }
  return false;
}

/** Owner only: set or reset a family member's PIN. */
export async function setFamilyPin(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const memberId = String(fd.get("member") ?? "");
  const pin = String(fd.get("pin") ?? "").trim();
  if (!PIN_RE.test(pin)) return fail("Use 4 to 8 digits.");
  const { supabase, user } = await requireUser();
  if (!isOwnerEmail(user.email)) return fail("Only the main account can set family PINs.");
  const { data: members, error: listError } = await supabase.rpc("family_list");
  if (listError) return fail(NETWORK_FAIL);
  const member = (members as { user_id: string; label: string; email: string }[] | null)?.find((m) => m.user_id === memberId);
  if (!member) return fail("That family account wasn't found.");
  const password = pinToPassword(pin, pinPepper());
  const taken = await pinUsedByAnother(member.email, password);
  if (taken === null) return fail(NETWORK_FAIL);
  if (taken) return fail("Another account already uses that PIN. Pick a different one.");
  const { error } = await supabase.rpc("set_family_pin", { p_user_id: memberId, p_password: password });
  if (error) return fail(NETWORK_FAIL);
  return ok(`${member.label}'s PIN is set.`);
}

/**
 * Wipes all of this person's money data in one transaction: cycles, spending,
 * income, allocations, recurring items, reserves, to-dos, wish list and plans.
 * Kept: sign-in and PIN, family accounts, this phone's notifications, the
 * cycle start day and notification choices. Can't be undone.
 */
export async function resetEverything(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  if (String(fd.get("confirm") ?? "").trim().toUpperCase() !== "RESET") return fail("Type RESET to confirm.");
  const { supabase, user } = await requireUser();
  const settings = await getSettings(supabase);
  const day = Number(fd.get("cycle_start_day") ?? settings.cycle_start_day);
  if (!Number.isInteger(day) || day < 1 || day > 28) return fail("Pick a start day from 1 to 28.");
  const prefs = await supabase.from("settings").select("notify_details, notify_bills, notify_log, notify_bank, notify_plans").maybeSingle();
  const { error } = await supabase.rpc("import_all", {
    p: { settings: { cycle_start_day: day, bank_balance_cents: null, bank_balance_on: null } },
  });
  if (error) return fail(`Reset failed and nothing was changed: ${error.message}`);
  // import_all recreated settings with defaults; put the notification choices back.
  if (prefs.data) await supabase.from("settings").update(prefs.data).eq("user_id", user.id);
  refresh();
  return ok("Everything was reset. Start fresh from Today.");
}
