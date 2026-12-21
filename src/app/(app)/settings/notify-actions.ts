"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { type ActionResult, NETWORK_FAIL, fail, ok, parseForm, zCheckbox } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { pushConfigured, sendPush } from "@/lib/push";

const subscriptionSchema = z.object({
  endpoint: z.url().startsWith("https://").max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

/** This device should get notifications for the signed-in person. */
export async function savePushSubscription(input: unknown): Promise<ActionResult> {
  const parsed = subscriptionSchema.safeParse(input);
  if (!parsed.success) return fail("This browser gave an address Money Desk can't use.");
  const { supabase } = await requireUser();
  const { endpoint, keys } = parsed.data;
  const { error } = await supabase.rpc("push_claim", { p_endpoint: endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth });
  if (error) return fail(NETWORK_FAIL);
  refresh();
  return ok("Notifications are on for this device");
}

export async function removePushSubscription(endpoint: string): Promise<ActionResult> {
  const parsed = z.string().max(1000).safeParse(endpoint);
  if (!parsed.success) return fail("Something went wrong: refresh the page and try again.");
  const { supabase } = await requireUser();
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", parsed.data);
  if (error) return fail(NETWORK_FAIL);
  refresh();
  return ok("Notifications are off for this device");
}

/** A test message to every device of the signed-in person. */
export async function sendTestPush(): Promise<ActionResult> {
  if (!pushConfigured()) return fail("Notifications aren't set up on the server yet.");
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("push_subscriptions").select("endpoint, p256dh, auth");
  if (error) return fail(NETWORK_FAIL);
  if (!data?.length) return fail("Turn notifications on for this device first.");
  const r = await sendPush(data, {
    title: "Money Desk",
    body: "Notifications work. You'll get a short note in the morning when something needs you.",
    url: "/settings#notifications",
    tag: "money-desk-test",
  });
  if (r.gone.length) await supabase.from("push_subscriptions").delete().in("endpoint", r.gone);
  return r.sent > 0 ? ok(`Sent to ${r.sent} ${r.sent === 1 ? "device" : "devices"}`) : fail("Couldn't reach your device. Turn notifications off and on again.");
}

const prefsSchema = z.object({ details: zCheckbox, bills: zCheckbox, plans: zCheckbox, log: zCheckbox, bank: zCheckbox });

export async function saveNotifyPrefs(_prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  const parsed = parseForm(prefsSchema, fd);
  if (!parsed.ok) return parsed.result;
  const { supabase } = await requireUser();
  const settings = await getSettings(supabase);
  const p = parsed.data;
  const { error } = await supabase
    .from("settings")
    .update({ notify_details: p.details, notify_bills: p.bills, notify_plans: p.plans, notify_log: p.log, notify_bank: p.bank })
    .eq("id", settings.id);
  if (error) return fail(NETWORK_FAIL);
  refresh();
  return ok("Saved");
}
