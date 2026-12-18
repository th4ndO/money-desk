// Run with the server's MONEY_DESK_FAKE_TODAY=2026-12-17.
// Save & spend in the last days of a cycle: the next cycle's essentials are
// kept, savings months come from a usual month, and each savings place says
// how much goes there.
import { chromium } from "playwright";
import { execSync } from "node:child_process";
import { sign } from "./jwt.mjs";

const BASE = "http://localhost:3200";
const sql = (q) => execSync(`psql -h /var/tmp/mdpg -p 54329 -U postgres -q -d e2e -At -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
const now = Math.floor(Date.now() / 1000), sub = "22222222-2222-4222-8222-222222222222", email = "me@test";
const session = { access_token: sign({ sub, email, role: "authenticated", aud: "authenticated", exp: now + 3600, iat: now }), refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: now + 3600, user: { id: sub, aud: "authenticated", role: "authenticated", email } };

// December 2026 has only Wi-Fi (R679) left to pay. A usual month's essentials
// are R8 245 (bills R5 383 + Groceries, Transport, Profound Productions).
// R6 556.28 saved; only the Flexi deposit (R3 085) is the emergency fund.
const bill = (name, cents, cat) => `('${sub}', '${name}', 'bill', ${cents}, 1, '${cat}')`;
sql(`
truncate public.day_plans, public.allocations, public.transactions, public.cycle_items, public.cycles, public.recurring_items, public.income, public.reserves, public.todos, public.wishlist;
insert into public.recurring_items (user_id, name, kind, amount_cents, due_day, category) values
  ${bill("Debt review", 158500, "Debt")}, ${bill("Liberty life cover", 50000, "Insurance")}, ${bill("Netflix", 22900, "Subscriptions")},
  ${bill("Supabase", 41200, "Work tools")}, ${bill("Canva", 11000, "Work tools")}, ${bill("Gym", 25000, "Health")},
  ${bill("Claude", 38000, "Work tools")}, ${bill("Rain Wi-Fi", 67900, "Home")}, ${bill("Apple iCloud", 20000, "Subscriptions")},
  ${bill("Spotify Student", 3800, "Subscriptions")}, ${bill("Water", 100000, "Home")};
insert into public.recurring_items (user_id, name, kind, amount_cents, category) values
  ('${sub}', 'Groceries', 'envelope', 136200, 'Living'), ('${sub}', 'Transport', 'envelope', 100000, 'Living'),
  ('${sub}', 'Personal', 'envelope', 100000, 'Living'),
  ('${sub}', 'Profound Productions', 'envelope', 50000, 'Business');
insert into public.recurring_items (user_id, name, kind, amount_cents, due_day, category) values ('${sub}', 'Savings', 'saving', 100000, 23, 'Savings');
insert into public.cycles (id, user_id, name, start_date, end_date, pocket_cents)
  values ('aaaaaaaa-0000-4000-8000-000000000001', '${sub}', 'December 2026', '2026-11-23', '2026-12-22', 0);
insert into public.cycle_items (user_id, cycle_id, name, kind, planned_cents, due_date, sort_order)
  values ('${sub}', 'aaaaaaaa-0000-4000-8000-000000000001', 'Rain Wi-Fi', 'bill', 67900, null, 1);
insert into public.reserves (user_id, name, balance_cents, spendable, sort_order) values
  ('${sub}', 'FNB Flexi Fixed Deposit', 308500, true, 0),
  ('${sub}', 'FNB Tax Free Cash Deposit', 292300, false, 1),
  ('${sub}', 'STANLIB Unit Trust', 54828, false, 2);
insert into public.settings (user_id) values ('${sub}') on conflict (user_id) do nothing;
`);

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
await ctx.addCookies([{ name: "sb-127-auth-token", value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"), domain: "localhost", path: "/" }]);
const p = await ctx.newPage();
const results = [];
const check = (n, c, d = "") => { results.push(c); console.log(`${c ? "PASS" : "FAIL"}  ${n}${d ? "  — " + d : ""}`); };
const row = async (id) => (await p.getByTestId(id).textContent()).replace(/\s+/g, " ");

await p.goto(BASE + "/split?mode=have&amount=29000");
const needs = await row("split-needs"), save = await row("split-save"), personal = await row("split-personal"), fund = await row("split-emergency");
// Needs: R679 now + R8 245 for January = R8 924. Free R20 076, halved while under a month.
check("keeps January's essentials", needs.includes("R8 924") && needs.includes("January 2027") && needs.includes("R8 245"), needs);
// R10 038 saved: two-thirds to the emergency fund, a third to long-term savings.
check("emergency fund gets R6 692 into the Flexi deposit", fund.includes("R6 692") && fund.includes("FNB Flexi Fixed Deposit") && fund.includes("less than one month"), fund);
check("savings get R3 346 into the tax-free account", save.includes("R3 346") && save.includes("FNB Tax Free Cash Deposit") && !save.includes("Goal reached"), save);
// 6 days of December (17–22) + 31 of January.
check("spending is spread to the end of January", personal.includes("R10 038") && personal.includes("R271.29") && personal.includes("37 days") && personal.includes("end of January 2027"), personal);

const where = (await p.getByRole("region", { name: "Where to put savings" }).textContent()).replace(/\s+/g, " ");
check("months count the emergency fund only (R3 085 ÷ R8 245)", where.includes("0.4 months covered"), where);
check("emergency fund first with R6 692, in the Flexi deposit", where.includes("1. Emergency fund") && where.includes("R6 692") && where.includes("Your FNB Flexi Fixed Deposit"), where);
check("tax-free savings second with R3 346, in the tax-free account", where.includes("2. Tax-free savings account") && where.includes("R3 346") && where.includes("Your FNB Tax Free Cash Deposit"), where);
check("debt waits until the fund is full", !where.includes("Pay debt off sooner"), where);
check("says where to move each part", (await p.textContent("main")).replace(/\u00a0/g, " ").includes("move R6 692 to FNB Flexi Fixed Deposit and R3 346 to FNB Tax Free Cash Deposit"));
await p.screenshot({ path: "/var/tmp/e2e/near-end.png", fullPage: true });

await p.goto(BASE + "/reserves");
const hero = (await p.locator("section.hero").textContent()).replace(/\s+/g, " ");
check("Reserves separates emergency fund and savings", hero.includes("EmergencyR3 085") && hero.includes("SavingsR3 471.28") && hero.includes("0.4 mo"), hero);

await b.close();
const pass = results.filter(Boolean).length;
console.log(`${pass}/${results.length} checks passed`);
process.exit(pass === results.length ? 0 : 1);
