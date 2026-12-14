import { createClient } from "@supabase/supabase-js";
import { todayJHB } from "@/lib/dates";
import { cronSecret, supabaseAnonKey, supabaseUrl } from "@/lib/env";
import { type DigestFacts, type NotifyPrefs, composeDigest } from "@/lib/notify";
import { type PushTarget, pushConfigured, sendPush } from "@/lib/push";

export const dynamic = "force-dynamic";

/**
 * The daily notification, called by Vercel Cron (vercel.json). Vercel sends
 * CRON_SECRET as a Bearer token; the same secret unlocks push_digest in the
 * database, which hands over only what the messages need. No session and no
 * service-role key are involved. Responds with counts only.
 */
export async function GET(request: Request) {
  const secret = cronSecret();
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!pushConfigured()) return Response.json({ error: "Push isn't set up" }, { status: 503 });

  const db = createClient(supabaseUrl(), supabaseAnonKey(), { auth: { persistSession: false } });
  const today = todayJHB();
  const { data, error } = await db.rpc("push_digest", { p_key: secret, p_day: today });
  if (error) return Response.json({ error: "Database refused" }, { status: 502 });

  let people = 0, sent = 0, gone = 0;
  for (const row of (data ?? []) as { prefs: NotifyPrefs; subs: PushTarget[] | null; facts: DigestFacts }[]) {
    const message = composeDigest(row.facts, row.prefs, today);
    if (!message || !row.subs?.length) continue;
    people++;
    const r = await sendPush(row.subs, message);
    sent += r.sent;
    for (const endpoint of r.gone) {
      await db.rpc("push_forget", { p_key: secret, p_endpoint: endpoint });
      gone++;
    }
  }
  return Response.json({ people, sent, gone });
}
