// Run with the server's MONEY_DESK_FAKE_TODAY=2026-12-18 after insights.mjs's data.
// The guide: seven steps with demos, and "Show me" spotlights the real page.
import { chromium } from "playwright";
import { sign } from "./jwt.mjs";

const BASE = "http://localhost:3200";
const now = Math.floor(Date.now() / 1000), sub = "22222222-2222-4222-8222-222222222222", email = "me@test";
const session = { access_token: sign({ sub, email, role: "authenticated", aud: "authenticated", exp: now + 3600, iat: now }), refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: now + 3600, user: { id: sub, aud: "authenticated", role: "authenticated", email } };

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 360, height: 780 } });
await ctx.addCookies([{ name: "sb-127-auth-token", value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"), domain: "localhost", path: "/" }]);
const p = await ctx.newPage();
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.on("response", (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
const results = [];
const check = (n, c, d = "") => { results.push(!!c); console.log(`${c ? "PASS" : "FAIL"}  ${n}${d ? "  — " + d : ""}`); };
const text = async (loc) => (await p.locator(loc).first().textContent()).replace(/\u00a0/g, " ").replace(/\s+/g, " ");

await p.goto(BASE + "/guide");
await p.locator("main h1").waitFor();
check("starts at step 1 of 7", (await text(".tour")).includes("Step 1 of 7") && (await p.getByRole("button", { name: "Back" }).isDisabled()));
await p.getByRole("button", { name: /Tick Wi-Fi/ }).click();
await p.getByRole("button", { name: /Spend R50/ }).click();
check("cycle demo: R1 000 − R300 − R50 = R650", (await text(".demo-big")).includes("R650"));

await p.getByRole("button", { name: "Next" }).click();
for (let i = 0; i < 10; i++) {
  const btn = p.locator(".demo button:has-text('+')").first();
  if (await btn.isDisabled()) break;
  await btn.click();
}
check("allocate demo reaches R0 with a cheer", (await text(".demo")).includes("Every rand has a job"));

await p.getByRole("button", { name: "Next" }).click();
await p.getByRole("checkbox", { name: "Lunch" }).click();
check("plan demo ticks", (await text(".demo")).includes("1 of 3 logged") && (await text(".demo")).includes("90%"));

await p.getByRole("button", { name: "Next" }).click();
await p.fill("#demo-note", "Uber home");
check("category demo: Uber is Transport, a need", (await text(".demo")).includes("TransportA need"));
await p.fill("#demo-note", "Virgin Active");
check("…and a gym is a want", (await text(".demo")).includes("Gym and sportA want"));

await p.getByRole("button", { name: "Next" }).click();
await p.locator("#demo-amount").fill("20000");
const split = await text(".demo");
check("split demo: tax R3 600, needs R3 000 first", split.includes("Tax (18%)R3 600") && split.includes("Bills and needsR3 000"), split);

await p.getByRole("button", { name: /Step 7/ }).click();
check("dots jump to step 7, Done replaces Next", (await text(".tour")).includes("Step 7 of 7") && (await p.getByRole("link", { name: "Done" }).count()) === 1);
const overflow = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
check("no sideways scroll at 360px", !overflow);

await p.getByRole("link", { name: "Show me Insights" }).click();
await p.waitForURL(/insights\?tour=insights-improve/);
await p.locator(".tour-bubble").waitFor({ timeout: 5000 });
check("spotlight rings Where to improve", (await p.locator("[data-tour=insights-improve].tour-focus").count()) === 1 && (await text(".tour-bubble")).includes("Up to four things"));
await p.mouse.click(10, 10);
await p.waitForTimeout(200);
check("tap closes it", (await p.locator(".tour-focus").count()) === 0 && (await p.locator(".tour-bubble").count()) === 0);

await p.goto(BASE + "/plan?tour=plan-add");
await p.locator(".tour-bubble").waitFor({ timeout: 5000 });
check("Plan spotlight works too", (await p.locator("[data-tour=plan-add].tour-focus").count()) === 1);
await p.screenshot({ path: "/var/tmp/e2e/spotlight.png" });

check("no errors", errors.length === 0, errors.join(" | "));
await b.close();
const pass = results.filter(Boolean).length;
console.log(`${pass}/${results.length} checks passed`);
process.exit(pass === results.length ? 0 : 1);
