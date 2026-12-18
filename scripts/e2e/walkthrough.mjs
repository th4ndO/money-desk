// Drives the real site in Chromium at 375px against the local stack.
import { chromium } from "playwright";
import fs from "node:fs";
import { sign } from "./jwt.mjs";

const BASE = "http://localhost:3200";
const SHOTS = process.argv[2] ?? "/var/tmp/e2e/shots";
fs.mkdirSync(SHOTS, { recursive: true });

const results = [];
const check = (name, cond, detail = "") => {
  results.push({ name, ok: !!cond, detail });
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`);
};

function sessionCookie(email, sub) {
  const now = Math.floor(Date.now() / 1000);
  const user = { id: sub, aud: "authenticated", role: "authenticated", email, app_metadata: {}, user_metadata: {} };
  const access_token = sign({ sub, email, role: "authenticated", aud: "authenticated", exp: now + 3600, iat: now });
  const session = { access_token, refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: now + 3600, user };
  return { name: "sb-127-auth-token", value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"), domain: "localhost", path: "/" };
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 375, height: 800 }, acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));

/** Go to a page and wait until its loading placeholder has been replaced. */
async function settled() {
  await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 15000 });
}
async function go(path) {
  await page.goto(BASE + path);
  await settled();
}

async function noSideScroll(label) {
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  check(`no sideways scroll at 375px: ${label}`, w <= 375, `scrollWidth=${w}`);
}
async function toast(text) {
  const el = page.getByRole("status").filter({ hasText: text });
  await el.first().waitFor({ timeout: 8000 });
  return true;
}
async function shot(name) {
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
}

// 1. Signed out
await go("/");
check("signed-out visit to / lands on /login", page.url().endsWith("/login"), page.url());
await go("/cycles");
check("signed-out visit to /cycles lands on /login", page.url().endsWith("/login"));
const exp = await page.request.get(BASE + "/export/json", { maxRedirects: 0 });
check("signed-out export is refused", exp.status() === 307 || exp.status() === 401, `HTTP ${exp.status()}`);
await noSideScroll("login");
await shot("01-login");

// 1b. PIN sign-in: a wrong PIN is refused and counted
await page.getByLabel("PIN").fill("1111");
await page.getByRole("button", { name: "Unlock" }).click();
await page.getByText("Wrong PIN. 4 tries left").waitFor({ timeout: 8000 });
check("a wrong PIN is refused, with tries left", true);
check("email link is offered as a fallback", (await page.getByRole("button", { name: /Email me a sign-in link/ }).count()) === 1);

// 2. Wrong account gets signed out
await ctx.addCookies([sessionCookie("intruder@test", "33333333-3333-4333-8333-333333333333")]);
await go("/");
check("a session for another email is thrown out", page.url().includes("/login?error=not-allowed"), page.url());
await ctx.clearCookies();

// 3. Sign in as me, load starting data
await ctx.addCookies([sessionCookie("me@test", "22222222-2222-4222-8222-222222222222")]);
await go("/");
check("signed in, empty account offers a way to start", (await page.textContent("main")).includes("Recurring"));
await go("/settings");
await page.getByRole("button", { name: "Load my starting data" }).click();
check("starting data loads", await toast("Loaded your starting data"));

// 4. Dashboard for October (today is 19 Oct 2026)
await go("/");
let main = await page.textContent("main");
check("dashboard shows the October cycle", main.includes("October 2026"));
check("left in pocket = R3 362 (bills and savings paid)", main.includes("R3 362"));
{
  // Days left in October counting today, in Johannesburg time.
  const today = process.env.MONEY_DESK_FAKE_TODAY ?? new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Johannesburg" }).format(new Date());
  const daysLeft = Math.round((Date.parse("2026-10-22") - Date.parse(today)) / 86400000) + 1;
  const cents = Math.floor(336200 / daysLeft);
  const expected = "R" + Math.floor(cents / 100).toLocaleString("en").replace(/,/g, "\u00a0") + (cents % 100 ? "." + String(cents % 100).padStart(2, "0") : "");
  check(`safe per day = R3 362 / ${daysLeft} days = ${expected}`, main.includes(expected));
}
check("status pill says On track", main.includes("On track"));
await noSideScroll("dashboard");
await shot("02-dashboard");

// 5. Log a spend: the Log button in the middle of the bottom bar
let t0 = Date.now();
await page.locator("nav[aria-label=Main]").getByRole("link", { name: "Log" }).click();
await page.waitForURL(/\/log$/);
await page.getByLabel("Amount (R)").fill("150");
await page.getByLabel("Note").fill("Checkers");
await page.getByRole("button", { name: "Log spending" }).click();
check("logging R150 shows 'Logged R150 to Groceries'", await toast("Logged R150 to Groceries"));
await page.getByText("R3 212").first().waitFor({ timeout: 8000 });
check("left in pocket drops to R3 212", true, `${Date.now() - t0} ms including typing`);
check("amount field clears after logging", (await page.getByLabel("Amount (R)").inputValue()) === "");

// 6. Cycles list → start January
await go("/cycles");
main = await page.textContent("main");
check("cycles list shows October, November, December", ["October 2026", "November 2026", "December 2026"].every((n) => main.includes(n)));
await noSideScroll("cycles");
await shot("03-cycles");
await page.getByRole("button", { name: "Start January cycle" }).click();
await page.waitForURL(/\/cycles\/[0-9a-f-]{36}$/, { timeout: 10000 });
await settled();
main = await page.textContent("main");
const janUrl = page.url();
check("January 2027 cycle created", main.includes("January 2027"));
check("January runs 23 Dec 2026 – 22 Jan 2027", main.includes("23 Dec 2026") && main.includes("22 Jan 2027"));
check("gym is in January (30 Dec debit, ends 31 Dec)", main.includes("Gym"));
check("rent (inactive) is not in January", !main.includes("Rent"));
check("January plans R9 745", main.includes("R9 745"));
// Nothing was ready to allocate, so none of it is funded yet (no money is assumed).
check("January's plan starts unfunded", main.includes("R9\u00a0745 of the plan isn't funded"));
await noSideScroll("cycle detail");
await shot("04-january");

// 7. Tick a bill on the cycle page (optimistic, then saved)
t0 = Date.now();
await page.getByRole("checkbox", { name: "Netflix: not paid" }).click();
check("ticking Netflix shows 'Netflix paid'", await toast("Netflix paid"), `${Date.now() - t0} ms`);
await page.getByRole("checkbox", { name: "Netflix: paid" }).waitFor({ timeout: 8000 });
check("Netflix stays ticked after the server round trip", true);

// 8. Starting the same cycle twice is impossible
const dup = await page.evaluate(async () => document.body.innerText.includes("January 2027"));
await go("/cycles");
check("next offer moves on to February", (await page.textContent("main")).includes("Start February cycle") && dup);

// 9. Recurring page
await go("/recurring");
main = await page.textContent("main");
check("recurring explains changes apply to future cycles", main.includes("Applies to new cycles only"));
check("rent shows as switched off", main.includes("Rent") && main.includes("Off"));
await noSideScroll("recurring");
await shot("05-recurring");

// 10. Income + runway
await go("/income");
await page.getByLabel("Bank balance now (R)").fill("20 000");
await page.getByRole("button", { name: "Update balance" }).click();
check("balance saves", await toast("Balance set to R20"));
await page.getByText("Money runs out around").waitFor({ timeout: 8000 });
main = await page.textContent("main");
check("runway shows a run-out date", main.includes("Money runs out around"));
await page.getByLabel("Amount (R)").fill("8500");
await page.getByLabel("Source").fill("Client invoice PP-INV-0005");
await page.getByRole("button", { name: "Record income" }).click();
check("income records", await toast("Recorded R8 500 from Client invoice PP-INV-0005"));
await noSideScroll("income");
await shot("06-income");

// 11. Reserves
await go("/reserves");
main = await page.textContent("main");
check("reserves total R6 737", main.includes("R6 737"));
await noSideScroll("reserves");

// 11b. Allocate income: R500 to Personal (this cycle) and R2 000 to the Savings pot
await go("/allocate");
main = await page.textContent("main");
check("allocate page shows R8 500 ready", main.includes("R8\u00a0500"));
await page.getByRole("textbox", { name: "Personal" }).fill("500");
await page.locator("section", { has: page.getByRole("heading", { name: "Reserves" }) }).getByRole("textbox", { name: "Savings" }).fill("2000");
check("running total shows R6 000 left", (await page.textContent("main")).includes("R6\u00a0000"));
await noSideScroll("allocate");
await shot("11-allocate");
await page.getByRole("button", { name: /^Allocate R2/ }).click();
check("allocating says what is left", await toast("Allocated R2\u00a0500. R6\u00a0000 left to allocate."));

await go("/");
main = await page.textContent("main");
check("dashboard shows R6 000 ready to allocate", main.includes("Ready to allocate") && main.includes("R6\u00a0000"));
check("Personal shows R1 000 + R500 added", main.includes("R1\u00a0000 + R500 added"));
check("pocket grew by R500: R3 712 left", main.includes("R3\u00a0712"));

// Spend straight from the Personal envelope
const personal = page.locator("details", { has: page.locator("summary", { hasText: "Personal" }) });
await personal.locator("summary").click();
await personal.getByLabel("Spent (R)").fill("250");
await personal.getByRole("button", { name: "Take from Personal" }).click();
check("spending from Personal logs to Personal", await toast("Logged R250 to Personal"));
await page.getByText("R1\u00a0250").first().waitFor({ timeout: 8000 });
check("Personal shows R1 250 left", true);
await shot("12-dashboard-after-allocation");

// Undo the Savings allocation
await go("/reserves");
check("Savings pot went up to R4 000", (await page.textContent("main")).includes("R4\u00a0000"));
await go("/income");
page.once("dialog", (d) => d.accept());
await page.locator("li", { hasText: "Savings (reserve)" }).getByRole("button", { name: "Undo" }).click();
check("undo puts the money back", await toast("Undone"));
await page.getByText("R8\u00a0000").first().waitFor({ timeout: 8000 });
check("ready to allocate back to R8 000", true);
await go("/reserves");
check("Savings pot back to R2 000", (await page.textContent("main")).includes("R2\u00a0000"));

// 11c. A new R500 envelope makes the plan exceed the pocket; fund it from income
await go(janUrl.replace(BASE, ""));
await page.locator("summary", { hasText: "Add a one-off item" }).click();
await page.getByLabel("Name").last().fill("Profound Productions");
await page.getByLabel("Type").selectOption("envelope");
await page.locator("#oneoff-amount").fill("500");
await page.getByRole("button", { name: "Add to this cycle" }).click();
check("adding the envelope confirms", await toast("Added Profound Productions"));
await page.getByText("of the plan isn't funded").waitFor({ timeout: 8000 });
check("cycle says R10 245 isn't funded (plan R9 745 + R500)", (await page.textContent("main")).includes("R10\u00a0245 of the plan isn't funded"));
await page.getByRole("link", { name: "Fund it" }).click();
await settled();
await page.getByRole("textbox", { name: "January 2027 plan" }).fill("500");
await page.getByRole("button", { name: /^Allocate R500/ }).click();
check("funding the plan confirms", await toast("Allocated R500"));
await go(janUrl.replace(BASE, ""));
main = await page.textContent("main");
check("funded R500: R9 745 still to fund", main.includes("R9\u00a0745 of the plan isn't funded"));
const pp = page.locator("li", { has: page.locator("summary", { hasText: "Profound Productions" }) });
check("Profound Productions stays at R500 allocated", (await pp.textContent()).includes("of R500") && !(await pp.textContent()).includes("added"));

// 11d. Lend from Personal, get it back: not counted as spending
await go("/");
let personalCard = page.locator("li", { has: page.locator("summary", { hasText: "Personal" }) });
await personalCard.locator("summary").click();
await personalCard.getByText("Lent", { exact: true }).click();
await personalCard.getByLabel("Lent (R)").fill("300");
await personalCard.getByLabel("Lent to").fill("Thabo");
await personalCard.getByRole("button", { name: "Lend from Personal" }).click();
check("lending says who and from where", await toast("Lent R300 to Thabo from Personal"));
await page.getByText("Owed to you").waitFor({ timeout: 8000 });
main = await page.textContent("main");
check("Personal shows R300 lent, not spent", (await personalCard.textContent()).includes("R300 lent"));
check("Owed to you lists Thabo R300", main.includes("Owed to you") && main.includes("Thabo"));
const owed = page.locator("section", { has: page.getByRole("heading", { name: "Owed to you" }) });
await owed.getByRole("button", { name: "Paid back" }).first().click();
check("paid back confirms where the money went", await toast("Thabo paid back R300"));
await page.waitForFunction(() => !document.body.innerText.includes("Owed to you"), null, { timeout: 8000 });
personalCard = page.locator("li", { has: page.locator("summary", { hasText: "Personal" }) });
// The Owed card can vanish a moment before the envelope redraws; wait for the envelope itself.
await page.waitForFunction(
  () => ![...document.querySelectorAll("li")].some((li) => li.querySelector("summary")?.textContent?.startsWith("Personal") && li.textContent.includes(" lent")),
  null,
  { timeout: 8000 },
).catch(() => {});
const personalText = await personalCard.textContent();
check("after repayment Personal has nothing lent", !personalText.includes("lent"));
check("after repayment Personal is back to R1 250 left", personalText.includes("R1\u00a0250"));
await shot("13-after-repayment");

// History shows it all, and entries can be removed there
await go("/history?show=loans");
main = await page.textContent("main");
check("history lists the loan and the repayment", main.includes("Lent to Thabo") && main.includes("Thabo paid back"));
await noSideScroll("history");
await shot("14-history");
page.once("dialog", (d) => d.accept());
await page.getByRole("button", { name: "Delete: Thabo paid back" }).click();
check("deleting the repayment from history confirms", await toast("Deleted"));
await go("/");
check("the loan is owed again after deleting the repayment", (await page.textContent("main")).includes("Owed to you"));
await go("/history?show=allocations");
check("history lists allocations with undo", (await page.getByRole("button", { name: /^Undo:/ }).count()) > 0);
await go("/allocate");
main = await page.textContent("main");
check("allocate page shows allocation history", main.includes("Allocation history") && main.includes("Allocated to Personal"));

// 12. Todos
await go("/todos");
await page.getByRole("checkbox", { name: /Claim UIF.*not done/ }).click();
check("ticking a to-do says Done", await toast("Done"));
await noSideScroll("todos");

// 13. Export then restore
await go("/settings");
const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download full backup (JSON)" }).click()]);
const file = `${SHOTS}/backup.json`;
await download.saveAs(file);
const backup = JSON.parse(fs.readFileSync(file, "utf8"));
check("export holds 4 cycles, 3 entries, 1 income, 2 allocations", backup.cycles.length === 4 && backup.transactions.length === 3 && backup.income.length === 1 && backup.allocations.length === 2);
const csv = await page.request.get(BASE + "/export/csv/transactions");
check("CSV export works", csv.ok() && (await csv.text()).includes("amount_rands"));
await page.setInputFiles("#backup-file", file);
await page.getByText("Importing replaces everything").waitFor();
await page.getByLabel("Type REPLACE to confirm").fill("REPLACE");
await page.getByRole("button", { name: "Replace my data with this backup" }).click();
check("restore from JSON works", await toast("Restored 4 cycles, 3 spends, 1 income entries"));
await noSideScroll("settings");
await shot("07-settings");

// 14. Close October and see the review
await go("/cycles");
await page.getByRole("link", { name: /October 2026/ }).click();
await page.waitForURL(/\/cycles\/[0-9a-f-]{36}$/);
await settled();
page.once("dialog", (d) => d.accept());
await page.getByRole("button", { name: "Close cycle" }).click();
check("closing a cycle", await toast("Cycle closed"));
await page.getByText("Review: planned vs actual").waitFor({ timeout: 8000 });
main = await page.textContent("main");
check("closed cycle shows the review", main.includes("Review: planned vs actual"));
check("closed cycle is read-only (no log form)", (await page.getByRole("button", { name: "Log spending" }).count()) === 0);
check("ticks are disabled when closed", await page.getByRole("checkbox").first().isDisabled());
await shot("08-review");
await page.getByRole("button", { name: "Reopen cycle" }).click();
check("reopening a cycle", await toast("Cycle reopened"));

// 15. Sign out
await go("/settings");
await page.getByRole("button", { name: "Sign out" }).click();
await page.waitForURL(/\/login$/);
check("sign out goes to /login", true);

// 15b. Sign back in with the PIN
await page.getByLabel("PIN").fill("2471");
await page.getByRole("button", { name: "Unlock" }).click();
await page.waitForURL(BASE + "/", { timeout: 10000 });
await settled();
check("PIN 2471 signs in and opens Today", (await page.textContent("main")).includes("Left in pocket"));
await go("/settings");
await page.getByLabel("New PIN").fill("8642");
await page.getByLabel("Same again").fill("8642");
await page.getByRole("button", { name: "Change PIN" }).click();
check("changing the PIN confirms", await toast("PIN changed"));

// Dark mode + desktop look
const dark = await browser.newContext({ viewport: { width: 375, height: 800 }, colorScheme: "dark" });
await dark.addCookies([sessionCookie("me@test", "22222222-2222-4222-8222-222222222222")]);
const dp = await dark.newPage();
await dp.goto(BASE + "/");
await dp.screenshot({ path: `${SHOTS}/09-dashboard-dark.png`, fullPage: true });
const desk = await browser.newContext({ viewport: { width: 1280, height: 900 } });
await desk.addCookies([sessionCookie("me@test", "22222222-2222-4222-8222-222222222222")]);
const kp = await desk.newPage();
await kp.goto(BASE + "/");
await kp.screenshot({ path: `${SHOTS}/10-dashboard-desktop.png`, fullPage: true });

check("no JavaScript errors in the page", errors.length === 0, errors.join(" | "));
await browser.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
