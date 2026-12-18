// Run with the server's MONEY_DESK_FAKE_TODAY=2026-11-12 and an empty database.
// Welcome setup for a new account, Needs attention, tick-all, Undo, guide, nav.
import { chromium } from "playwright";
import { execSync } from "node:child_process";
import { sign } from "./jwt.mjs";

const BASE = "http://localhost:3200";
const sql = (q) => execSync(`psql -h /var/tmp/mdpg -p 54329 -U postgres -q -d e2e -Atc "${q}"`).toString().trim();
const now = Math.floor(Date.now() / 1000), sub = "22222222-2222-4222-8222-222222222222", email = "me@test";
const session = { access_token: sign({ sub, email, role: "authenticated", aud: "authenticated", exp: now + 3600, iat: now }), refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: now + 3600, user: { id: sub, aud: "authenticated", role: "authenticated", email } };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 375, height: 800 } });
await ctx.addCookies([{ name: "sb-127-auth-token", value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"), domain: "localhost", path: "/" }]);
const p = await ctx.newPage();
const settle = () => p.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 15000 });
const results = [];
const check = (n, c, d = "") => { results.push(c); console.log(`${c ? "PASS" : "FAIL"}  ${n}${d ? "  — " + d : ""}`); };
const toast = (t) => p.getByRole("status").filter({ hasText: t }).first().waitFor({ timeout: 10000 }).then(() => true, () => false);
const seen = (t, root = p.locator("main")) => root.filter({ hasText: t }).first().waitFor({ timeout: 8000 }).then(() => true, () => false);
const attention = () => p.locator("section[aria-labelledby=attention-title]");
const shot = (n) => p.screenshot({ path: `/var/tmp/e2e/friendly-${n}.png`, fullPage: true });

// 1. A brand-new account gets a welcome, not a dead end.
await p.goto(BASE + "/"); await settle();
check("empty account shows the welcome", await seen("Welcome to Money Desk"));
check("welcome links to the guide", (await p.getByRole("link", { name: "How it works" }).count()) === 1);
await shot("welcome");
await p.locator("#st-amount-0").fill("3500");
await p.getByLabel("Rent due day").fill("1");
await p.locator("#st-amount-1").fill("1500");
await p.locator("#st-name-2").fill("Taxi");
await p.locator("#st-amount-2").fill("600");
await p.getByRole("button", { name: "Add these and start" }).click();
check("adding the basics confirms", await toast("Added 3 items"));
await settle();
check("the cycle started by itself", await seen("November 2026"));
check("three recurring items, renamed one kept", sql("select string_agg(name || ':' || kind, ',' order by sort_order) from recurring_items") === "Rent:bill,Groceries:envelope,Taxi:envelope");
check("first steps shown until something is logged", await seen("Add your money"));

// 2. Needs attention: Rent was due 1 Nov and isn't ticked.
check("overdue rent is flagged", await seen("Rent was due 1 Nov", attention()));
await attention().getByRole("button", { name: "Mark paid" }).click();
check("ticking from the list confirms", await toast("Ticked off"));
check("ticked, dated the day it was due", sql("select paid || ':' || paid_on from cycle_items where name = 'Rent'") === "true:2026-11-01");

// 3. Log from the bar's Log button, then undo from the message.
await p.locator("nav[aria-label=Main]").getByRole("link", { name: "Log" }).click();
await p.waitForURL(/\/log$/); await settle();
check("Log page opens with the amount ready", await p.evaluate(() => document.activeElement?.id === "log-amount"));
await p.locator("#log-amount").fill("150");
await p.getByRole("button", { name: "Log spending" }).click();
check("logging offers Undo", await toast("Logged R150 to Groceries"));
await p.getByRole("status").getByRole("button", { name: "Undo" }).click();
check("undo confirms", await toast("Undone"));
check("the entry is gone", sql("select count(*) from transactions") === "0");

// 4. The owner's real data: several things need attention at once.
sql("truncate public.day_plans, public.allocations, public.transactions, public.cycle_items, public.cycles, public.recurring_items, public.income, public.reserves, public.todos, public.settings, public.wishlist");
await p.goto(BASE + "/settings"); await settle();
await p.getByRole("button", { name: "Load my starting data" }).click();
check("starting data loads", await toast("Loaded your starting data"));
await p.goto(BASE + "/"); await settle();
const text = (await attention().textContent()).replace(/\s+/g, " ");
check("several overdue bills grouped", /\d+ bills were due before today/.test(text), text.slice(0, 160));
check("ended October asks to be closed", text.includes("October has ended"));
check("quiet cycle suggests a catch-up", text.includes("Nothing logged this cycle yet"));
await shot("attention");
const overdueBefore = Number(sql("select count(*) from cycle_items i join cycles c on c.id = i.cycle_id where c.name = 'November 2026' and i.kind <> 'envelope' and not i.paid and i.due_date < '2026-11-12'"));
await attention().getByRole("button", { name: /^Mark all \d+ paid$/ }).click();
check("mark all paid confirms", await toast(`Ticked off ${overdueBefore} bills`), `${overdueBefore} overdue`);
check("no overdue bills left", sql("select count(*) from cycle_items i join cycles c on c.id = i.cycle_id where c.name = 'November 2026' and i.kind <> 'envelope' and not i.paid and i.due_date < '2026-11-12'") === "0");
await attention().getByRole("link", { name: "October has ended" }).click();
await p.waitForURL(/\/cycles\//); await settle();
check("close-previous link opens October", (await p.textContent("main")).includes("October 2026"));

// 5. Guide and navigation.
await p.goto(BASE + "/"); await settle();
await p.getByRole("link", { name: "How Money Desk works" }).click();
await p.waitForURL(/\/guide/); await settle();
const guide = await p.textContent("main");
check("guide opens from Today as a walk-through", guide.includes("Step 1 of 7") && guide.includes("Questions"));
await p.getByRole("button", { name: "Next" }).click();
check("guide steps forward", (await p.textContent("main")).includes("Give every rand a job"));
await shot("guide");
const nav = await p.locator("nav[aria-label=Main]").textContent();
check("bottom bar has Plan and Insights, not Recurring", nav.includes("Plan") && nav.includes("Insights") && !nav.includes("Recurring"));
await p.goto(BASE + "/more"); await settle();
check("More lists the guide, Recurring, History and Income", (await seen("Guide")) && (await seen("Recurring")) && (await seen("History")) && (await seen("Income")));

// 6. Light/dark switch: flips, remembers, and Settings can go back to the phone's setting.
await p.goto(BASE + "/"); await settle();
await p.getByRole("button", { name: "Switch to dark mode" }).click();
await p.waitForTimeout(900);
check("theme switch turns dark", (await p.evaluate(() => document.documentElement.dataset.theme)) === "dark");
await p.reload(); await settle();
check("dark is remembered after reload", (await p.evaluate(() => document.documentElement.dataset.theme)) === "dark" && (await p.getByRole("button", { name: "Switch to light mode" }).count()) === 1);
await p.goto(BASE + "/settings"); await settle();
await p.getByRole("button", { name: "Match phone" }).click();
await p.waitForTimeout(900);
check("Match phone clears the choice", (await p.evaluate(() => document.documentElement.dataset.theme ?? null)) === null && (await p.evaluate(() => localStorage.getItem("theme"))) === null);

await b.close();
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
