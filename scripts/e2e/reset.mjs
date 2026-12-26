// Run last, with the server's MONEY_DESK_FAKE_TODAY=2026-12-18, on insights.mjs's data.
// Start over: wipes every money table for this person only, sets the start day,
// keeps notification choices and the phone's subscription, and needs RESET typed.
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";
import { sign } from "./jwt.mjs";

const BASE = "http://localhost:3200";
const sql = (q) => execFileSync("psql", ["-h", "/var/tmp/mdpg", "-p", "54329", "-U", "postgres", "-d", "e2e", "-tAc", q]).toString().trim();
const now = Math.floor(Date.now() / 1000), sub = "22222222-2222-4222-8222-222222222222", email = "me@test";
const other = "33333333-3333-4333-8333-333333333333";
const session = { access_token: sign({ sub, email, role: "authenticated", aud: "authenticated", exp: now + 3600, iat: now }), refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: now + 3600, user: { id: sub, aud: "authenticated", role: "authenticated", email } };
const results = [];
const check = (n, c, d = "") => { results.push(!!c); console.log(`${c ? "PASS" : "FAIL"}  ${n}${d ? "  — " + d : ""}`); };
const TABLES = ["cycles", "cycle_items", "transactions", "income", "allocations", "recurring_items", "reserves", "todos", "wishlist", "day_plans"];
const mine = () => TABLES.map((t) => `${t}=${sql(`select count(*) from public.${t} where user_id = '${sub}'`)}`).join(" ");

// Someone else's row that must survive, a subscription, choices, and a to-do and plan to wipe.
sql(`insert into auth.users (id, email) values ('${other}', 'other@test') on conflict do nothing`);
sql(`delete from public.todos where user_id = '${other}'; insert into public.todos (user_id, text) values ('${other}', 'Not mine')`);
sql(`insert into public.todos (user_id, text) values ('${sub}', 'Mine')`);
sql(`delete from public.push_subscriptions; insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values ('${sub}', 'https://push.example/keep', 'k', 'a')`);
sql(`update public.settings set cycle_start_day = 23, notify_details = true, notify_log = false, bank_balance_cents = 100000, bank_balance_on = '2026-12-12' where user_id = '${sub}'`);
check("there is data to reset", sql(`select count(*) from public.transactions where user_id = '${sub}'`) !== "0", mine());

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 375, height: 800 } });
await ctx.addCookies([{ name: "sb-127-auth-token", value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"), domain: "localhost", path: "/" }]);
const p = await ctx.newPage();
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
await p.goto(BASE + "/settings");
await p.locator("main h1").waitFor();
const card = p.locator("section[aria-labelledby=reset-title]");
const button = card.getByRole("button", { name: "Reset everything" });
check("Start over offers a backup download first", (await card.getByRole("link", { name: "Download a backup" }).getAttribute("href")) === "/export/json");
check("button stays off until RESET is typed", await button.isDisabled());
await card.getByLabel("Type RESET").fill("reset it");
check("anything else keeps it off", await button.isDisabled());
check("start day offered as it is (23)", (await card.getByLabel("New cycles start on day (1–28)").inputValue()) === "23");
await card.getByLabel("New cycles start on day (1–28)").fill("1");
await card.getByLabel("Type RESET").fill("RESET");
check("RESET turns it on", await button.isEnabled());
await button.click();
const toasted = await p.getByRole("status").filter({ hasText: "Everything was reset" }).first().waitFor({ timeout: 10000 }).then(() => true, () => false);
check("reset confirms", toasted);
check("every money table is empty for me", TABLES.every((t) => sql(`select count(*) from public.${t} where user_id = '${sub}'`) === "0"), mine());
check("someone else's data is untouched", sql(`select count(*) from public.todos where user_id = '${other}'`) === "1");
check("cycle start day now the 1st", sql(`select cycle_start_day from public.settings where user_id = '${sub}'`) === "1");
check("notification choices kept", sql(`select notify_details || ':' || notify_log from public.settings where user_id = '${sub}'`) === "true:false");
check("bank check cleared", sql(`select coalesce(bank_balance_cents::text, 'none') from public.settings where user_id = '${sub}'`) === "none");
check("phone stays subscribed", sql(`select count(*) from public.push_subscriptions where user_id = '${sub}'`) === "1");
await p.goto(BASE + "/");
await p.locator("main h1").waitFor();
check("Today starts fresh with setup", !(await p.textContent("main")).includes("Left in pocket"), (await p.locator("main h1").textContent()));
check("no page errors", errors.length === 0, errors.join(" | "));
sql(`delete from public.todos where user_id = '${other}'`);
await b.close();
const passed = results.filter(Boolean).length;
console.log(`${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
