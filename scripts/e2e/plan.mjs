// Run with the server's MONEY_DESK_FAKE_TODAY=2026-12-18.
// Plan my day: plans come out of the right envelope, ticking one logs it,
// unticking or Undo puts it back, and categories follow the note.
import { chromium } from "playwright";
import { execSync } from "node:child_process";
import { sign } from "./jwt.mjs";

const BASE = "http://localhost:3200";
const sql = (q) => execSync(`psql -h /var/tmp/mdpg -p 54329 -U postgres -q -d e2e -At -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
const now = Math.floor(Date.now() / 1000), sub = "22222222-2222-4222-8222-222222222222", email = "me@test";
const session = { access_token: sign({ sub, email, role: "authenticated", aud: "authenticated", exp: now + 3600, iat: now }), refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: now + 3600, user: { id: sub, aud: "authenticated", role: "authenticated", email } };
const C = "aaaaaaaa-0000-4000-8000-000000000001";
const G = "bbbbbbbb-0000-4000-8000-000000000001", T = "bbbbbbbb-0000-4000-8000-000000000002", P = "bbbbbbbb-0000-4000-8000-000000000003";

// December: three envelopes (R1 362 + R1 000 + R1 000), R250 already spent
// on two Ubers and two coffees, so R3 112 left over 5 days (18–22): R622.40 a day.
sql(`
truncate public.day_plans, public.allocations, public.transactions, public.cycle_items, public.cycles, public.recurring_items, public.income, public.reserves, public.todos, public.wishlist;
insert into public.settings (user_id) values ('${sub}') on conflict (user_id) do nothing;
insert into public.cycles (id, user_id, name, start_date, end_date, pocket_cents) values ('${C}', '${sub}', 'December 2026', '2026-11-23', '2026-12-22', 336200);
insert into public.cycle_items (id, user_id, cycle_id, name, kind, category, planned_cents, sort_order) values
  ('${G}', '${sub}', '${C}', 'Groceries', 'envelope', 'Living', 136200, 1),
  ('${T}', '${sub}', '${C}', 'Transport', 'envelope', 'Living', 100000, 2),
  ('${P}', '${sub}', '${C}', 'Personal', 'envelope', 'Living', 100000, 3);
insert into public.transactions (user_id, cycle_id, cycle_item_id, amount_cents, date, note) values
  ('${sub}', '${C}', '${T}', 8000, '2026-12-10', 'Uber'), ('${sub}', '${C}', '${T}', 9000, '2026-12-12', 'uber'),
  ('${sub}', '${C}', '${P}', 3500, '2026-12-11', 'Coffee'), ('${sub}', '${C}', '${P}', 4500, '2026-12-14', 'Coffee');
`);

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
await ctx.addCookies([{ name: "sb-127-auth-token", value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"), domain: "localhost", path: "/" }]);
const p = await ctx.newPage();
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.on("console", (m) => m.type() === "error" && !m.text().startsWith("Failed to load resource") && errors.push(m.text()));
const results = [];
const check = (n, c, d = "") => { results.push(!!c); console.log(`${c ? "PASS" : "FAIL"}  ${n}${d ? "  — " + d : ""}`); };
const text = async (loc = "main") => (await p.locator(loc).first().textContent()).replace(/\u00a0/g, " ").replace(/\s+/g, " ");
const toast = async (want) => {
  const t = p.locator(".toast").last();
  await t.waitFor({ timeout: 8000 });
  await p.waitForFunction((w) => [...document.querySelectorAll(".toast")].some((e) => e.textContent.replace(/\u00a0/g, " ").includes(w)), want, { timeout: 8000 }).catch(() => {});
  return (await t.textContent()).replace(/\u00a0/g, " ");
};
const settle = () => p.waitForLoadState("networkidle").catch(() => {});
const go = async (path) => { await p.goto(BASE + path); await p.locator("main h1").first().waitFor(); };
p.on("response", (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));

await go("/plan");
check("nav has Plan and Insights, Plan is current", (await p.locator("nav[aria-label=Main] a[aria-current=page]").textContent()).includes("Plan") && (await text("nav[aria-label=Main]")).includes("Insights"));
check("a week of days, today first", (await p.locator(".day-chip").count()) === 7 && (await p.locator(".day-chip").first().getAttribute("aria-current")) === "page");
let room = await text("[data-tour=plan-room]");
check("room for today is R622.40", room.includes("R0 of R622.40") && room.includes("0%"), room);
check("usual spends offered with typical amounts", (await text("[aria-label='Things you often spend on']")).includes("UberR85") && (await text("[aria-label='Things you often spend on']")).includes("CoffeeR40"), await text("[aria-label='Things you often spend on']"));

// 1. Typed: "Uber to Menlyn" goes to Transport by itself.
await p.fill("#plan-title", "Uber to Menlyn");
await p.fill("#plan-amount", "85");
check("Uber picks Transport by itself", (await p.inputValue("#plan-envelope")) === T);
check("category shows Auto: Transport", (await p.locator("#plan-category option:checked").textContent()) === "Auto: Transport");
await p.click("button:has-text('Add to plan')");
check("toast: planned from Transport", (await toast("Planned")).includes("Planned R85 from Transport"));
await settle();
await p.waitForFunction(() => document.querySelector("#plan-title").value === "");

// 2. A usual spend in one tap.
await p.click("[aria-label='Things you often spend on'] button:has-text('Coffee')");
check("Coffee chip fills R40 from Personal", (await p.inputValue("#plan-amount")) === "40" && (await p.inputValue("#plan-envelope")) === P && (await p.inputValue("#plan-title")) === "Coffee");
await p.click("button:has-text('Add to plan')");
await toast("Planned R40");
await settle();
await p.waitForFunction(() => document.querySelector("#plan-title").value === "");

// 3. A want with no envelope of its own comes out of Personal.
await p.fill("#plan-title", "Lunch at Nando's");
await p.fill("#plan-amount", "120");
check("Nando's is Eating out, from Personal", (await p.locator("#plan-category option:checked").textContent()) === "Auto: Eating out" && (await p.inputValue("#plan-envelope")) === P);
await p.click("button:has-text('Add to plan')");
await toast("Planned R120");
await settle();
await p.waitForFunction(() => document.querySelector("#plan-title").value === "", null, { timeout: 5000 }).catch(() => {});
check("form clears after adding", (await p.inputValue("#plan-title")) === "" && (await p.inputValue("#plan-amount")) === "");

room = await text("[data-tour=plan-room]");
check("R245 planned of R622.40 (39%)", room.includes("R245 of R622.40") && room.includes("39%") && room.includes("Room left: R377.40"), room);
let main = await text();
check("held: Transport R830 → R745, Personal R920 → R760", main.includes("Held for your plans") && main.includes("TransportR830 →then R745") && main.includes("PersonalR920 →then R760"), main.slice(main.indexOf("Held")));

// 4. Tick it off: logged for real, on today, from Transport.
await p.getByRole("checkbox", { name: /Uber to Menlyn/ }).click();
check("toast: logged with Undo", (await toast("Logged")).includes("Logged R85 for Uber to Menlyn"));
await settle();
let tx = sql(`select amount_cents, date, cycle_item_id, note, coalesce(category, '-') from public.transactions where note = 'Uber to Menlyn'`);
check("entry saved: R85, 18 Dec, Transport, auto category", tx === `8500|2026-12-18|${T}|Uber to Menlyn|-`, tx);
check("plan points at the entry", sql(`select count(*) from public.day_plans where title = 'Uber to Menlyn' and transaction_id is not null`) === "1");
check("tick shows done", (await p.getByRole("checkbox", { name: /Uber to Menlyn/ }).getAttribute("aria-checked")) === "true");
room = await text("[data-tour=plan-room]");
check("day total unchanged by logging a plan (R245)", room.includes("R245 of R622.40"), room);

// 5. Undo in the toast puts the plan back.
await p.getByRole("checkbox", { name: /Uber to Menlyn/ }).click();
await toast("Deleted");
await settle();
check("unticking deletes the entry and reopens the plan", sql(`select count(*) from public.transactions where note = 'Uber to Menlyn'`) === "0" && sql(`select count(*) from public.day_plans where title = 'Uber to Menlyn' and transaction_id is null`) === "1");
await p.getByRole("checkbox", { name: /Uber to Menlyn/ }).click();
await toast("Logged R85");
await p.locator(".toast-action").click();
await settle();
await p.waitForTimeout(500);
check("toast Undo reopens it too", sql(`select count(*) from public.day_plans where title = 'Uber to Menlyn' and transaction_id is null`) === "1");

// 6. Spent a different amount.
const coffee = p.locator("li.plan-item", { hasText: "Coffee" });
await coffee.locator("summary").click();
await coffee.getByLabel("Actually spent (R)").fill("38");
await coffee.getByRole("button", { name: "Log" }).click();
check("logged the real amount", (await toast("Logged")).includes("Logged R38 for Coffee"));
await settle();
await p.waitForFunction(() => document.querySelector("li.plan-item:nth-child(2)")?.textContent.includes("Logged"), null, { timeout: 5000 }).catch(() => {});
check("shows plan R40 crossed out, R38 logged", (await text("li.plan-item:has-text('Coffee')")).includes("Logged · from PersonalR40R38"), await text("li.plan-item:has-text('Coffee')"));

// 7. Skip lunch.
const lunch = p.locator("li.plan-item", { hasText: "Nando" });
await lunch.locator("summary").click();
await lunch.getByRole("button", { name: "Skip it" }).click();
check("skipped", (await toast("Skipped")).includes("Skipped Lunch at Nando's"));
await settle();
check("skipped plan isn't held any more", sql(`select skipped from public.day_plans where title like 'Lunch%'`) === "t");
main = await text();
check("only Transport is held now", main.includes("TransportR830 →then R745") && !main.includes("PersonalR920"), main.slice(main.indexOf("Held")));

// 8. Tomorrow: groceries from Groceries.
await p.locator(".day-chip").nth(1).click();
await p.waitForURL(/day=2026-12-19/);
check("tomorrow selected", (await p.locator(".day-chip").nth(1).getAttribute("aria-current")) === "page" && (await text("[data-tour=plan-room]")).includes("Tomorrow"));
await p.fill("#plan-title", "Checkers");
await p.fill("#plan-amount", "300");
check("Checkers picks Groceries", (await p.inputValue("#plan-envelope")) === G);
await p.click("button:has-text('Add to plan')");
await toast("Planned R300 from Groceries");
await settle();
check("saved for 19 Dec", sql(`select date from public.day_plans where title = 'Checkers'`) === "2026-12-19");
// Envelopes R3 112 − R38 coffee = R3 074; R85 still planned today → R2 989 over 4 days.
room = await text("[data-tour=plan-room]");
check("tomorrow's room counts today's plan first: R747.25", room.includes("R300 of R747.25"), room);
check("tomorrow has a dot in the strip", (await p.locator(".day-chip").nth(1).locator(".day-dot.invisible").count()) === 0);

// 9. A plan from earlier that wasn't ticked off.
sql(`insert into public.day_plans (user_id, cycle_id, cycle_item_id, date, title, amount_cents) values ('${sub}', '${C}', '${G}', '2026-12-16', 'Bread', 2500)`);
await go("/plan");
main = await text();
check("From earlier lists it", main.includes("From earlier") && main.includes("Bread"), main.slice(0, 400));
await p.getByRole("checkbox", { name: /Bread/ }).click();
await toast("Logged R25");
await settle();
check("logged on its own day (16 Dec)", sql(`select date from public.transactions where note = 'Bread'`) === "2026-12-16");

// 10. Today shows the plan and what's held.
await go("/");
const card = await text("[data-tour=today-plan]");
check("Today card: 1 planned, R85 to go, 1 done", card.includes("1 planned today") && card.includes("R85 to go") && card.includes("1 done"), card);
main = await text();
check("envelopes show planned amounts", main.includes("R85 planned") && main.includes("R300 planned"));

// 11. Categories on Log and History.
await go("/log");
await p.fill("#log-amount", "60");
await p.fill("#log-note", "Spotify top-up at Checkers");
check("Log suggests a category from the note", (await p.locator("#log-category option:checked").textContent()).startsWith("Auto: "));
await p.fill("#log-note", "Movies");
await p.selectOption("#log-category", "fun");
await p.click("main button[type=submit]");
await toast("Logged R60");
check("chosen category saved", sql(`select category from public.transactions where note = 'Movies'`) === "fun");
await go("/history");
main = await text();
check("History shows categories", main.includes("MoviesFun and subscriptions · from") && main.includes("BreadGroceries · from Groceries") && main.includes("uberTransport · from Transport"), main.slice(0, 400));

check("no console errors", errors.length === 0, errors.join(" | "));
await go("/plan");
await p.waitForTimeout(1200);
await p.screenshot({ path: "/var/tmp/e2e/plan.png", fullPage: true });
await b.close();
const pass = results.filter(Boolean).length;
console.log(`${pass}/${results.length} checks passed`);
process.exit(pass === results.length ? 0 : 1);
