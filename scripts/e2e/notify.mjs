// Run with the server's MONEY_DESK_FAKE_TODAY=2026-12-20 (a Sunday) and, for
// the server only: CRON_SECRET=e2e-cron-secret, NODE_TLS_REJECT_UNAUTHORIZED=0,
// and the VAPID keys printed by `node notify.mjs --keys` (NEXT_PUBLIC_VAPID_PUBLIC_KEY,
// VAPID_PRIVATE_KEY), saved in /var/tmp/e2e/vapid.json.
// A fake push service on https://localhost:9443 receives and decrypts what
// Money Desk sends, so the whole path is checked except the real Google/Apple hop.
import { chromium } from "playwright";
import { execSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import https from "node:https";
import { sign } from "./jwt.mjs";

const BASE = "http://localhost:3200", SECRET = "e2e-cron-secret";
const psql = (q) => execSync(`psql -h /var/tmp/mdpg -p 54329 -U postgres -q -d e2e -At -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
const now = Math.floor(Date.now() / 1000), sub = "22222222-2222-4222-8222-222222222222", email = "me@test";
const session = { access_token: sign({ sub, email, role: "authenticated", aud: "authenticated", exp: now + 3600, iat: now }), refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: now + 3600, user: { id: sub, aud: "authenticated", role: "authenticated", email } };
const vapid = JSON.parse(fs.readFileSync("/var/tmp/e2e/vapid.json", "utf8"));

// The "phone": a P-256 key pair and auth secret, as a browser would make.
const phone = crypto.createECDH("prime256v1"); phone.generateKeys();
const authSecret = crypto.randomBytes(16);
const b64u = (b) => Buffer.from(b).toString("base64url");
const keys = { p256dh: b64u(phone.getPublicKey()), auth: b64u(authSecret) };

/** RFC 8291 aes128gcm decryption, as the phone would do it. */
function decrypt(body) {
  const salt = body.subarray(0, 16), idlen = body[20], serverKey = body.subarray(21, 21 + idlen), ct = body.subarray(21 + idlen);
  const shared = phone.computeSecret(serverKey);
  const info = Buffer.concat([Buffer.from("WebPush: info\0"), phone.getPublicKey(), serverKey]);
  const ikm = Buffer.from(crypto.hkdfSync("sha256", shared, authSecret, info, 32));
  const cek = Buffer.from(crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: aes128gcm\0"), 16));
  const nonce = Buffer.from(crypto.hkdfSync("sha256", ikm, salt, Buffer.from("Content-Encoding: nonce\0"), 12));
  const d = crypto.createDecipheriv("aes-128-gcm", cek, nonce);
  d.setAuthTag(ct.subarray(ct.length - 16));
  const plain = Buffer.concat([d.update(ct.subarray(0, ct.length - 16)), d.final()]);
  return JSON.parse(plain.subarray(0, plain.lastIndexOf(2)).toString());
}

// The fake push service.
if (!fs.existsSync("/var/tmp/e2e/push.key")) {
  execSync(`openssl req -x509 -newkey rsa:2048 -nodes -keyout /var/tmp/e2e/push.key -out /var/tmp/e2e/push.crt -days 30 -subj /CN=localhost 2>/dev/null`);
}
const received = [];
const server = https.createServer({ key: fs.readFileSync("/var/tmp/e2e/push.key"), cert: fs.readFileSync("/var/tmp/e2e/push.crt") }, (req, res) => {
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    received.push({ path: req.url, headers: req.headers, body: Buffer.concat(chunks) });
    res.writeHead(req.url.includes("gone") ? 410 : 201).end();
  });
});
await new Promise((r) => server.listen(9443, r));
const ENDPOINT = "https://localhost:9443/push/phone";

// December 2026 on Sunday 20 Dec: Rent due today, Water overdue since 18 Dec,
// last entry 15 Dec, bank checked 12 Dec.
psql(`
truncate public.day_plans, public.allocations, public.transactions, public.cycle_items, public.cycles, public.recurring_items, public.income, public.reserves, public.todos, public.wishlist, public.push_subscriptions;
insert into public.cycles (id, user_id, name, start_date, end_date, pocket_cents)
  values ('aaaaaaaa-0000-4000-8000-000000000001', '${sub}', 'December 2026', '2026-11-23', '2026-12-22', 500000);
insert into public.cycle_items (user_id, cycle_id, name, kind, planned_cents, due_date, sort_order) values
  ('${sub}', 'aaaaaaaa-0000-4000-8000-000000000001', 'Rent', 'bill', 350000, '2026-12-20', 1),
  ('${sub}', 'aaaaaaaa-0000-4000-8000-000000000001', 'Water', 'bill', 100000, '2026-12-18', 2),
  ('${sub}', 'aaaaaaaa-0000-4000-8000-000000000001', 'Gym', 'bill', 25000, '2026-12-27', 3);
insert into public.transactions (user_id, cycle_id, amount_cents, date, kind, created_at)
  values ('${sub}', 'aaaaaaaa-0000-4000-8000-000000000001', 5000, '2026-12-15', 'spend', '2026-12-15 10:00+02');
insert into public.day_plans (user_id, cycle_id, date, title, amount_cents, skipped, sort_order) values
  ('${sub}', 'aaaaaaaa-0000-4000-8000-000000000001', '2026-12-20', 'Groceries', 45000, false, 1),
  ('${sub}', 'aaaaaaaa-0000-4000-8000-000000000001', '2026-12-20', 'Coffee', 4000, true, 2),
  ('${sub}', 'aaaaaaaa-0000-4000-8000-000000000001', '2026-12-18', 'Bread', 2500, false, 1),
  ('${sub}', 'aaaaaaaa-0000-4000-8000-000000000001', '2026-12-21', 'Haircut', 15000, false, 1);
insert into public.settings (user_id) values ('${sub}') on conflict (user_id) do nothing;
update public.settings set bank_balance_cents = 100000, bank_balance_on = '2026-12-12', notified_on = null, notify_details = false,
  notify_bills = true, notify_log = true, notify_bank = true, notify_plans = true;
insert into private.push_key (id, key_sha256) values (1, encode(sha256(convert_to('${SECRET}', 'UTF8')), 'hex'))
  on conflict (id) do update set key_sha256 = excluded.key_sha256;
`);

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 375, height: 800 } });
await ctx.grantPermissions(["notifications"], { origin: BASE });
await ctx.addCookies([{ name: "sb-127-auth-token", value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"), domain: "localhost", path: "/" }]);
// Stand in for the permission prompt and the push service registration (which needs Google's servers).
await ctx.addInitScript(([endpoint, keys]) => {
  let current = null, permission = "default";
  // Headless Chromium always says "denied"; act like a phone's permission prompt instead.
  Object.defineProperty(Notification, "permission", { get: () => permission });
  Notification.requestPermission = async () => (permission = "granted");
  const make = () => ({ endpoint, toJSON: () => ({ endpoint, expirationTime: null, keys }), unsubscribe: async () => { current = null; return true; } });
  PushManager.prototype.subscribe = async function () { current = make(); return current; };
  PushManager.prototype.getSubscription = async function () { return current; };
}, [ENDPOINT, keys]);
const p = await ctx.newPage();
const settle = () => p.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 15000 });
const results = [];
const check = (n, c, d = "") => { results.push(c); console.log(`${c ? "PASS" : "FAIL"}  ${n}${d ? "  — " + d : ""}`); };
const toast = (t) => p.getByRole("status").filter({ hasText: t }).first().waitFor({ timeout: 10000 }).then(() => true, () => false);
const card = () => p.locator("#notifications");
const cron = (auth = `Bearer ${SECRET}`) => fetch(`${BASE}/api/notify`, { headers: auth ? { authorization: auth } : {} });
const lastMessage = async (n) => { for (let i = 0; i < 50 && received.length < n; i++) await new Promise((r) => setTimeout(r, 100)); return received.length >= n ? decrypt(received[n - 1].body) : null; };

// 1. The service worker and the cron route are reachable without a session.
const sw = await fetch(`${BASE}/sw.js`);
check("service worker served to anyone, never cached", sw.status === 200 && (await sw.text()).includes("showNotification") && /no-cache/.test(sw.headers.get("cache-control")));
check("cron route refuses without the secret", (await cron(null)).status === 401 && (await cron("Bearer wrong")).status === 401);
const anon = fs.readFileSync("/var/tmp/e2e/anon.key", "utf8").trim();
const sneak = await fetch("http://127.0.0.1:54321/rest/v1/rpc/push_digest", { method: "POST", headers: { apikey: anon, authorization: `Bearer ${anon}`, "content-type": "application/json" }, body: JSON.stringify({ p_key: "guess", p_day: "2026-12-20" }) });
check("database refuses the digest without the key", sneak.status >= 400, String(sneak.status));
const peek = await fetch("http://127.0.0.1:54321/rest/v1/push_subscriptions?select=endpoint", { headers: { apikey: anon, authorization: `Bearer ${anon}` } });
check("anonymous can't read subscriptions", peek.status >= 400, String(peek.status));

// 2. Turn on from Settings.
await p.goto(BASE + "/settings"); await settle();
await card().getByRole("button", { name: "Turn on notifications" }).click();
check("turning on confirms", await toast("Notifications are on for this device"));
check("subscription stored for this person", psql(`select user_id || ' ' || endpoint from push_subscriptions`) === `${sub} ${ENDPOINT}`);
check("card says it's on", await card().getByText("On for this device").isVisible());

// 3. A test message arrives, encrypted for the phone, signed with our VAPID key.
await card().getByRole("button", { name: "Send a test" }).click();
check("test send confirms", await toast("Sent to 1 device"));
const test = await lastMessage(1);
check("test message decrypts on the phone", test?.body?.startsWith("Notifications work"), JSON.stringify(test));
check("signed with Money Desk's VAPID key", (received[0]?.headers.authorization ?? "").includes(`k=${vapid.publicKey}`));

// 4. The morning message: counts only by default.
let r = await (await cron()).json();
check("cron sends one message", r.people === 1 && r.sent === 1, JSON.stringify(r));
const daily = await lastMessage(2);
check("daily message lists what needs doing, without names or amounts",
  daily?.body === "1 bill overdue, 1 bill due today.\n1 thing planned today. 1 earlier plan to tick off or skip.\nNothing logged for 5 days. Take a minute to catch up.\nTime for your weekly bank check.", JSON.stringify(daily?.body));
check("tapping it opens Today", daily?.url === "/");
r = await (await cron()).json();
check("a second call the same day sends nothing", r.people === 0 && received.length === 2, JSON.stringify(r));

// 5. Details on: names and amounts.
await p.getByLabel("Show bill names and amounts").check();
await p.getByLabel("Nothing logged for 3 days").uncheck();
await card().getByRole("button", { name: "Save" }).click();
check("preferences save", await toast("Saved"));
check("stored", psql("select notify_details || ':' || notify_log from settings") === "true:false");
psql("update settings set notified_on = null");
await cron();
const detailed = await lastMessage(3);
check("details show bills and amounts", (detailed?.body ?? "").replace(/\s/g, " ").startsWith("Water R1 000 overdue since 18 Dec, Rent R3 500 due today."), JSON.stringify(detailed?.body));
check("switched-off nudge left out", !(detailed?.body ?? "").includes("Nothing logged"));
check("details name today's open plans only", (detailed?.body ?? "").replace(/\s/g, " ").includes("Planned today: Groceries R450. 1 earlier plan to tick off or skip."), JSON.stringify(detailed?.body));

// 5b. Plans switched off.
await p.getByLabel("Today's plans").uncheck();
await card().getByRole("button", { name: "Save" }).click();
check("plans switch saves", (await toast("Saved")) && psql("select notify_plans from settings") === "f");
psql("update settings set notified_on = null");
await cron();
const noPlans = await lastMessage(4);
check("plans left out when switched off", noPlans && !/plan/i.test(noPlans.body), JSON.stringify(noPlans?.body));

// 6. A device that no longer exists is forgotten.
psql(`insert into push_subscriptions (user_id, endpoint, p256dh, auth) values ('${sub}', 'https://localhost:9443/push/gone', '${keys.p256dh}', '${keys.auth}'); update settings set notified_on = null;`);
r = await (await cron()).json();
check("gone device removed", r.gone === 1 && psql("select count(*) from push_subscriptions where endpoint like '%gone'") === "0", JSON.stringify(r));

// 7. Turn off.
await card().getByRole("button", { name: "Turn off" }).click();
check("turning off confirms", await toast("Notifications are off for this device"));
check("subscription deleted", psql("select count(*) from push_subscriptions") === "0");
await p.screenshot({ path: "/var/tmp/e2e/notify-settings.png", fullPage: false });

await b.close();
server.close();
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
