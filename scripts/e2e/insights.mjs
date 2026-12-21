// Run with the server's MONEY_DESK_FAKE_TODAY=2026-12-18.
// Insights: 50/30/20 from the last full cycle, ranked tips, charts with
// tooltips and tables.
import { chromium } from "playwright";
import { execSync } from "node:child_process";
import { sign } from "./jwt.mjs";

const BASE = "http://localhost:3200";
const sql = (q) => execSync(`psql -h /var/tmp/mdpg -p 54329 -U postgres -q -d e2e -At -v ON_ERROR_STOP=1`, { input: q }).toString().trim();
const now = Math.floor(Date.now() / 1000), sub = "22222222-2222-4222-8222-222222222222", email = "me@test";
const session = { access_token: sign({ sub, email, role: "authenticated", aud: "authenticated", exp: now + 3600, iat: now }), refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: now + 3600, user: { id: sub, aud: "authenticated", role: "authenticated", email } };
const O = "cccccccc-0000-4000-8000-000000000001", N = "cccccccc-0000-4000-8000-000000000002", D = "cccccccc-0000-4000-8000-000000000003";
const OG = "dddddddd-0000-4000-8000-000000000001", NG = "dddddddd-0000-4000-8000-000000000002", NP = "dddddddd-0000-4000-8000-000000000003", NT = "dddddddd-0000-4000-8000-000000000004";

// November: needs R4 885 (debt R1 585, water R1 000, groceries R1 500,
// transport R800), wants R1 079 (gym R250, Netflix R229, Nando's R300,
// personal R300), business R412, saved R1 000. Lived on R6 964:
// 70% / 15% / 14%. Groceries ran over in October and November.
const paid = (c, name, kind, cents, cat) => `('${sub}', '${c}', '${name}', '${kind}', '${cat}', ${cents}, true, '2026-11-01', ${cents})`;
sql(`
truncate public.day_plans, public.allocations, public.transactions, public.cycle_items, public.cycles, public.recurring_items, public.income, public.reserves, public.todos, public.wishlist;
insert into public.settings (user_id) values ('${sub}') on conflict (user_id) do nothing;
insert into public.cycles (id, user_id, name, start_date, end_date, pocket_cents, closed_at) values
  ('${O}', '${sub}', 'October 2026', '2026-09-23', '2026-10-22', 300000, now()),
  ('${N}', '${sub}', 'November 2026', '2026-10-23', '2026-11-22', 800000, null),
  ('${D}', '${sub}', 'December 2026', '2026-11-23', '2026-12-22', 0, null);
insert into public.cycle_items (id, user_id, cycle_id, name, kind, category, planned_cents) values
  ('${OG}', '${sub}', '${O}', 'Groceries', 'envelope', 'Living', 136200),
  ('${NG}', '${sub}', '${N}', 'Groceries', 'envelope', 'Living', 136200),
  ('${NP}', '${sub}', '${N}', 'Personal', 'envelope', 'Living', 100000),
  ('${NT}', '${sub}', '${N}', 'Transport', 'envelope', 'Living', 100000);
insert into public.cycle_items (user_id, cycle_id, name, kind, category, planned_cents, paid, paid_on, actual_cents) values
  ('${sub}', '${O}', 'Savings', 'saving', 'Savings', 50000, true, '2026-10-01', 50000),
  ${paid(N, "Debt review", "bill", 158500, "Debt")}, ${paid(N, "Water", "bill", 100000, "Home")},
  ${paid(N, "Gym", "bill", 25000, "Health")}, ${paid(N, "Netflix", "bill", 22900, "Subscriptions")},
  ${paid(N, "Supabase", "bill", 41200, "Work tools")}, ${paid(N, "Savings", "saving", 100000, "Savings")};
insert into public.transactions (user_id, cycle_id, cycle_item_id, amount_cents, date, note) values
  ('${sub}', '${O}', '${OG}', 140000, '2026-10-01', 'Checkers'),
  ('${sub}', '${N}', '${NG}', 150000, '2026-11-01', null),
  ('${sub}', '${N}', '${NP}', 30000, '2026-11-02', 'Nando''s'),
  ('${sub}', '${N}', '${NP}', 30000, '2026-11-03', null),
  ('${sub}', '${N}', '${NT}', 80000, '2026-11-04', 'Uber');
insert into public.income (user_id, amount_cents, date, source) values ('${sub}', 900000, '2026-10-25', 'Client');
insert into public.reserves (id, user_id, name, balance_cents, spendable) values ('eeeeeeee-0000-4000-8000-000000000001', '${sub}', 'FNB Flexi Fixed Deposit', 308500, true);
insert into public.allocations (user_id, reserve_id, amount_cents, date) values ('${sub}', 'eeeeeeee-0000-4000-8000-000000000001', 20000, '2026-11-30');
insert into public.recurring_items (user_id, name, kind, amount_cents, due_day, category) values
  ('${sub}', 'Debt review', 'bill', 158500, 1, 'Debt'), ('${sub}', 'Water', 'bill', 100000, 1, 'Home');
insert into public.recurring_items (user_id, name, kind, amount_cents, category) values
  ('${sub}', 'Groceries', 'envelope', 136200, 'Living'), ('${sub}', 'Transport', 'envelope', 100000, 'Living');
`);

const b = await chromium.launch();
const results = [];
const check = (n, c, d = "") => { results.push(!!c); console.log(`${c ? "PASS" : "FAIL"}  ${n}${d ? "  — " + d : ""}`); };

for (const scheme of ["light", "dark"]) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, colorScheme: scheme });
  await ctx.addCookies([{ name: "sb-127-auth-token", value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"), domain: "localhost", path: "/" }]);
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => m.type() === "error" && !m.text().startsWith("Failed to load resource") && errors.push(m.text()));
  p.on("response", (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
  const text = async (loc = "main") => (await p.locator(loc).first().textContent()).replace(/\u00a0/g, " ").replace(/\s+/g, " ");
  await p.goto(BASE + "/insights");
  await p.locator("main h1").waitFor();

  if (scheme === "light") {
    check("defaults to the last full cycle (December has no spending yet)", (await p.locator(".chips a[aria-current=page]").textContent()).includes("Nov"));
    const guide = await text("[data-tour=insights-guide]");
    check("lived on R6 964, business R412 left out", guide.includes("R6 964 lived on") && guide.includes("R412 business costs"), guide);
    check("70% needs, 15% wants, 14% savings", guide.includes("Needs70%") && guide.includes("Wants15%") && guide.includes("Savings14%"), guide);
    check("savings under 20% is flagged", (await p.locator(".guide-labels li").nth(2).locator(".text-warn").count()) === 1);

    const titles = await p.locator("[data-tour=insights-improve] li .font-semibold").allTextContents();
    const tt = titles.map((t) => t.replace(/\u00a0/g, " "));
    check("four tips, biggest first", JSON.stringify(tt) === JSON.stringify([
      "Emergency fund: 0.6 of 6 months", "Groceries ran over 2 of 2 cycles", "Debt repayments are 18% of income", "Save R393 more a cycle",
    ]), JSON.stringify(tt));
    const debtWhy = p.locator("[data-tour=insights-improve] li").nth(2).locator("details");
    check("sources wait behind Why?", !(await debtWhy.getByText("20/10 rule (Experian, Chase)").isVisible()));
    await debtWhy.getByText("Why?").click();
    check("tapping Why? names the source and stays on the page", (await debtWhy.getByText("20/10 rule (Experian, Chase)").isVisible()) && p.url().includes("/insights"));

    const where = await text("#where");
    check("where it went: debt first, gym is a want", where.includes("R6 376 on bills and spending") && where.indexOf("Debt") < where.indexOf("Groceries") && where.includes("Gym and spor"), where.slice(0, 300));
    const firstBar = p.locator(".cat-bar").first();
    await firstBar.hover();
    check("bar tooltip gives share and group", (await text(".cat-bar .chart-tip")).includes("25% of spending · Needs"), await text(".cat-bar .chart-tip"));
    await p.locator("#where summary").click();
    check("table view lists every category", (await p.locator("#where table tbody tr").count()) === 9);

    check("three cycles of columns, December so far", (await p.locator(".cols-bars > li").count()) === 3 && (await text(".cols-labels")).includes("Decso far"));
    await p.locator(".cols-bars > li").nth(1).hover();
    check("column tooltip shows November's total", (await text(".chart-tip-col")).includes("November 2026R6 376"), await text(".chart-tip-col"));

    const svg = p.locator(".growth svg");
    const box = await svg.boundingBox();
    await p.mouse.move(box.x + box.width - 4, box.y + box.height / 2);
    check("growth tooltip: R1 700 in total by December", (await text(".growth .chart-tip")).includes("December 2026: R1 700 in total") && (await text(".growth .chart-tip")).includes("+R200 this cycle"), await text(".growth .chart-tip"));
    check("reserves total shown", (await text("[aria-labelledby=growth-title]")).includes("In reserves now: R3 085"));

    await p.locator(".chips a", { hasText: "Dec" }).click();
    await p.waitForURL(/cycle=/);
    await p.locator("main h1").waitFor();
    check("December so far has nothing yet", (await text("[data-tour=insights-guide]")).includes("December 2026 so far") && (await text("#where")).includes("No spending yet"));
  }
  await p.goto(BASE + "/insights");
  await p.locator("main h1").waitFor();
  await p.waitForTimeout(1600);
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  check(`${scheme}: no sideways scroll`, !overflow);
  check(`${scheme}: no errors`, errors.length === 0, errors.join(" | "));
  await p.screenshot({ path: `/var/tmp/e2e/insights-${scheme}.png`, fullPage: true });
  await ctx.close();
}

await b.close();
const pass = results.filter(Boolean).length;
console.log(`${pass}/${results.length} checks passed`);
process.exit(pass === results.length ? 0 : 1);
