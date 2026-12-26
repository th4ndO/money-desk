// Run with MONEY_DESK_FAKE_TODAY=2026-12-26 on an empty database.
// A fresh start with cycles on the 1st, six days before month end: the app
// starts January rather than asking for December's bills in six days, and
// spending until then is dated 1 Jan.
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";
import { sign } from "./jwt.mjs";

const BASE = "http://localhost:3200";
const sql = (q) => execFileSync("psql", ["-h", "/var/tmp/mdpg", "-p", "54329", "-U", "postgres", "-d", "e2e", "-tAc", q]).toString().trim();
const now = Math.floor(Date.now() / 1000), sub = "22222222-2222-4222-8222-222222222222", email = "me@test";
const session = { access_token: sign({ sub, email, role: "authenticated", aud: "authenticated", exp: now + 3600, iat: now }), refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: now + 3600, user: { id: sub, aud: "authenticated", role: "authenticated", email } };
const results = [];
const check = (n, c, d = "") => { results.push(!!c); console.log(`${c ? "PASS" : "FAIL"}  ${n}${d ? "  — " + d : ""}`); };

sql(`insert into public.settings (user_id, cycle_start_day) values ('${sub}', 1)`);
sql(`insert into public.recurring_items (user_id, name, kind, amount_cents, due_day, category) values ('${sub}', 'Rent', 'bill', 450000, 1, null), ('${sub}', 'Food', 'envelope', 200000, null, null)`);

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 375, height: 800 } });
await ctx.addCookies([{ name: "sb-127-auth-token", value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"), domain: "localhost", path: "/" }]);
const p = await ctx.newPage();
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));

await p.goto(BASE + "/");
await p.locator("main h1").waitFor();
const cycles = () => sql(`select string_agg(name || ' ' || start_date || '..' || end_date, ', ' order by start_date) from public.cycles where user_id = '${sub}'`);
check("January started, not December", cycles() === "January 2027 2027-01-01..2027-01-31", cycles());
const main = await p.textContent("main");
check("Today works in January", main.includes("January 2027"), main.slice(0, 200));
check("Today says when it starts", main.includes("January 2027 starts 1 Jan"), main.slice(0, 300));
check("Today plans the month", main.includes("R6\u00a0500"));

await p.goto(BASE + "/");
await p.locator("main h1").waitFor();
check("reloading adds no cycle", sql(`select count(*) from public.cycles where user_id = '${sub}'`) === "1");

await p.goto(BASE + "/log");
await p.locator("main h1").waitFor();
check("Log opens January", (await p.textContent("main")).includes("January 2027"));
await p.getByLabel("Amount").first().fill("120");
await p.getByRole("button", { name: /^Log/ }).first().click();
await p.getByRole("status").first().waitFor({ timeout: 10000 }).catch(() => {});
await p.waitForTimeout(500);
check("spending before the 1st is dated 1 Jan", sql(`select string_agg(date::text, ',') from public.transactions where user_id = '${sub}'`) === "2027-01-01", sql(`select string_agg(date::text, ',') from public.transactions where user_id = '${sub}'`));

for (const path of ["/plan", "/insights", "/allocate", "/cycles"]) {
  const r = await p.goto(BASE + path);
  check(`${path} opens`, r.status() < 400 && !(await p.textContent("body")).includes("Something went wrong"));
}
check("still one cycle", sql(`select count(*) from public.cycles where user_id = '${sub}'`) === "1", cycles());
check("no page errors", errors.length === 0, errors.join(" | "));
await b.close();
const passed = results.filter(Boolean).length;
console.log(`${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
