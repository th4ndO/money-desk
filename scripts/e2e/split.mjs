// Run with the server's MONEY_DESK_FAKE_TODAY=2026-12-12.
// Save & spend: splitting money in the account, and recording money just received.
import { chromium } from "playwright";
import { execSync } from "node:child_process";
import { sign } from "./jwt.mjs";

const BASE = "http://localhost:3200";
const psql = (q) => execSync(`psql -h /var/tmp/mdpg -p 54329 -U postgres -q -d e2e -At -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
const sql = psql;
const now = Math.floor(Date.now() / 1000), sub = "22222222-2222-4222-8222-222222222222", email = "me@test";
const session = { access_token: sign({ sub, email, role: "authenticated", aud: "authenticated", exp: now + 3600, iat: now }), refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: now + 3600, user: { id: sub, aud: "authenticated", role: "authenticated", email } };

// December 2026, fully funded (R7 500): Rent paid, Internet and Savings still due,
// R300 spent on groceries. R2 000 saved in reserves, less than a month of essentials.
psql(`
truncate public.day_plans, public.allocations, public.transactions, public.cycle_items, public.cycles, public.recurring_items, public.income, public.reserves, public.todos, public.wishlist;
insert into public.cycles (id, user_id, name, start_date, end_date, pocket_cents)
  values ('aaaaaaaa-0000-4000-8000-000000000001', '${sub}', 'December 2026', '2026-11-23', '2026-12-22', 750000);
insert into public.cycle_items (user_id, cycle_id, name, kind, planned_cents, due_date, paid, paid_on, actual_cents, sort_order) values
  ('${sub}', 'aaaaaaaa-0000-4000-8000-000000000001', 'Rent', 'bill', 300000, '2026-12-01', true, '2026-12-01', 300000, 1),
  ('${sub}', 'aaaaaaaa-0000-4000-8000-000000000001', 'Internet', 'bill', 50000, '2026-12-15', false, null, null, 2),
  ('${sub}', 'aaaaaaaa-0000-4000-8000-000000000001', 'Savings', 'saving', 50000, '2026-12-20', false, null, null, 3);
insert into public.cycle_items (id, user_id, cycle_id, name, kind, planned_cents, sort_order) values
  ('bbbbbbbb-0000-4000-8000-000000000001', '${sub}', 'aaaaaaaa-0000-4000-8000-000000000001', 'Groceries', 'envelope', 150000, 4),
  ('bbbbbbbb-0000-4000-8000-000000000002', '${sub}', 'aaaaaaaa-0000-4000-8000-000000000001', 'Transport', 'envelope', 100000, 5),
  ('bbbbbbbb-0000-4000-8000-000000000003', '${sub}', 'aaaaaaaa-0000-4000-8000-000000000001', 'Personal', 'envelope', 100000, 6);
insert into public.transactions (user_id, cycle_id, cycle_item_id, amount_cents, date, kind)
  values ('${sub}', 'aaaaaaaa-0000-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001', 30000, '2026-12-05', 'spend');
insert into public.income (user_id, amount_cents, date, source) values ('${sub}', 750000, '2026-11-23', 'Client');
insert into public.allocations (user_id, cycle_id, amount_cents, date) values ('${sub}', 'aaaaaaaa-0000-4000-8000-000000000001', 750000, '2026-11-23');
insert into public.reserves (id, user_id, name, balance_cents) values ('cccccccc-0000-4000-8000-000000000001', '${sub}', 'Savings', 200000);
insert into public.settings (user_id) values ('${sub}') on conflict (user_id) do nothing;
update public.settings set bank_balance_cents = 470000, bank_balance_on = '2026-12-12';
`);

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 375, height: 800 } });
await ctx.addCookies([{ name: "sb-127-auth-token", value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"), domain: "localhost", path: "/" }]);
const p = await ctx.newPage();
const settle = () => p.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 15000 });
const results = [];
const check = (n, c, d = "") => { results.push(c); console.log(`${c ? "PASS" : "FAIL"}  ${n}${d ? "  — " + d : ""}`); };
const toast = (t) => p.getByRole("status").filter({ hasText: t }).first().waitFor({ timeout: 10000 }).then(() => true, () => false);
const row = async (id) => (await p.getByTestId(id).textContent()).replace(/\s+/g, " ");
const shot = (n) => p.screenshot({ path: `/var/tmp/e2e/split-${n}.png`, fullPage: true });

// 1. Today links to it with the saved bank balance.
await p.goto(BASE + "/"); await settle();
const link = p.getByRole("link", { name: /Save & spend/ });
check("Today offers Save & spend with the balance", (await link.textContent()).replace(/\s+/g, " ").includes("R4 700"));
await link.click();
await p.waitForURL(/\/split\?/); await settle();

// 2. R4 700 in the account: needs R3 200 (R1 000 due + R2 200 in everyday envelopes),
//    R1 500 free, halved because savings are under a month of essentials (R6 000).
//    Of the R750 saved, two-thirds (R500) goes to the emergency fund, R250 to long-term savings.
const needs = await row("split-needs"), save = await row("split-save"), personal = await row("split-personal"), fund = await row("split-emergency");
check("needs: bills due plus everyday envelopes", needs.includes("R3 200") && needs.includes("R1 000") && needs.includes("R2 200"), needs);
check("emergency fund: two-thirds of the R750 saved", fund.includes("R500") && fund.includes("less than one month"), fund);
check("save: the other third, long term", save.includes("R250") && save.includes("Long-term"), save);
check("personal: the rest, per day for 11 days", personal.includes("R750") && personal.includes("R68.18") && personal.includes("11 days"), personal);
check("personal: warns the envelope holds more", personal.includes("R1 000"), personal);
check("have mode suggests moving savings", (await p.textContent("main")).replace(/\u00a0/g, " ").includes("move R500 to Savings and R250 to a long-term savings account"));
check("nothing written for money already held", sql("select count(*) from income") === "1");
const where = await p.locator("section[aria-labelledby=where-title]").textContent().catch(() => "");
check("recommends an emergency fund first, long-term savings second", where.includes("1. Emergency fund") && where.includes("2. Tax-free savings account") && where.includes("R500") && where.includes("R250"), where);
await p.goto(BASE + "/reserves"); await settle();
check("Reserves shows where to put savings", (await p.textContent("main")).includes("Where to put savings"));
await p.goBack(); await settle();
await shot("have");

// 3. A shortfall: R2 000 doesn't cover R3 200 of needs.
await p.locator("#amount").fill("2000");
await p.getByRole("button", { name: "Work it out" }).click();
await p.waitForURL(/amount=2000/); await settle();
check("shortfall is explained", await p.locator("main").filter({ hasText: "R1 200 short" }).waitFor({ timeout: 8000 }).then(() => true, () => false));

// 4. R2 000 just received with tax: R360 tax, plan already funded, R820 save, R820 personal.
await p.getByRole("radio", { name: "Just received" }).check();
await p.getByLabel(/Set aside 18% for tax/).check();
await p.getByRole("button", { name: "Work it out" }).click();
await p.waitForURL(/mode=received/); await settle();
await p.getByText("already fully funded").waitFor({ timeout: 8000 });
check("received: plan already funded", (await row("split-needs")).includes("already fully funded"));
check("received: R820 saved, split R546.67 / R273.33", (await row("split-emergency")).includes("R546.67") && (await row("split-save")).includes("R273.33"));
check("received: R820 to spend", (await row("split-personal")).includes("R820"));
check("tax row shown", (await p.textContent("main")).includes("R360"));
await shot("received");
await p.getByLabel("Where did it come from?").fill("Invoice PP-INV-0009");
await p.getByRole("button", { name: "Record and split it" }).click();
check("apply confirms and names what's left", await toast("R360 is waiting in Ready to allocate"));
check("income recorded", sql("select amount_cents || ':' || source from income where source like 'Invoice%'") === "200000:Invoice PP-INV-0009");
check("savings went to the reserve", sql("select balance_cents from reserves") === "282000");
check("personal went to the Personal envelope", sql("select planned_cents from cycle_items where name = 'Personal'") === "182000");
check("tax left in Ready to allocate", sql("select (select sum(amount_cents) from income) - (select sum(amount_cents) from allocations)") === "36000");

// 5. A cycle short of its plan: received money funds the gap first.
sql("update cycles set pocket_cents = pocket_cents - 100000");
await p.goto(BASE + "/split?mode=received&amount=3000"); await settle();
const gap = await row("split-needs");
check("received: unfunded plan comes first", gap.includes("R1 000") && gap.includes("short"), gap);

// 6. Found from More, Income and the guide.
await p.goto(BASE + "/more"); await settle();
check("More lists Save & spend", (await p.getByRole("link", { name: /Save & spend/ }).count()) === 1);
await p.goto(BASE + "/income"); await settle();
check("Income links to it", (await p.getByRole("link", { name: "Save & spend" }).count()) === 1);
await p.goto(BASE + "/guide"); await settle();
await p.getByRole("button", { name: /Step 5/ }).click();
check("guide explains it", (await p.textContent("main")).includes("When a client pays") && (await p.getByRole("link", { name: "Show me Save & spend" }).count()) === 1);

await b.close();
const passed = results.filter(Boolean).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
