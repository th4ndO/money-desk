// Run with the server's MONEY_DESK_FAKE_TODAY=2026-12-18 after insights.mjs's data.
// The guided tour: starts from the guide, walks every stop across the real
// pages with Back and Next, survives a reload, ends with Escape or Finish.
import { chromium } from "playwright";
import { sign } from "./jwt.mjs";

const BASE = "http://localhost:3200";
const SHOTS = process.env.TOUR_SHOTS;
const now = Math.floor(Date.now() / 1000), sub = "22222222-2222-4222-8222-222222222222", email = "me@test";
const session = { access_token: sign({ sub, email, role: "authenticated", aud: "authenticated", exp: now + 3600, iat: now }), refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: now + 3600, user: { id: sub, aud: "authenticated", role: "authenticated", email } };
const STOPS = [
  ["/", "today-hero", "Your month at a glance"],
  ["/", "today-todo", "Your to-do list"],
  ["/", "today-quick", "Shortcuts"],
  ["/", "nav-log", "Log what you spend"],
  ["/log", "log-form", "Amount, envelope, done"],
  ["/plan", "plan-room", "Plan your day"],
  ["/plan", "plan-add", "Add what you expect to spend"],
  ["/allocate", "allocate-ready", "Give every rand a job"],
  ["/insights", "insights-guide", "How you're doing"],
  ["/insights", "insights-improve", "Where to improve"],
  ["/", "bank", "Weekly bank check"],
  ["/settings", "settings-notify", "Morning reminders"],
];

const b = await chromium.launch();
const results = [];
const check = (n, c, d = "") => { results.push(!!c); console.log(`${c ? "PASS" : "FAIL"}  ${n}${d ? "  — " + d : ""}`); };

for (const scheme of SHOTS ? ["light", "dark"] : ["light"]) {
  const ctx = await b.newContext({ viewport: { width: 375, height: 760 }, colorScheme: scheme, reducedMotion: "reduce" });
  await ctx.addCookies([{ name: "sb-127-auth-token", value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"), domain: "localhost", path: "/" }]);
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const dialog = p.getByRole("dialog");
  const title = () => dialog.locator("#tour-title").textContent();
  const at = async (i) => {
    const [path, target, name] = STOPS[i];
    await dialog.locator("#tour-title", { hasText: name }).waitFor({ timeout: 10000 });
    await p.waitForTimeout(250);
    const lit = await p.locator(".tour-lit").getAttribute("data-tour").catch(() => null);
    const url = new URL(p.url()).pathname;
    return { ok: url === path && lit === target && (await dialog.textContent()).includes(`${i + 1} of ${STOPS.length}`), detail: `${url} lit=${lit}` };
  };

  await p.goto(BASE + "/guide");
  await p.locator("main h1").waitFor();
  await p.getByRole("button", { name: "Start" }).click();

  for (let i = 0; i < STOPS.length; i++) {
    const r = await at(i);
    if (scheme === "light") check(`stop ${i + 1}: ${STOPS[i][2]} on ${STOPS[i][0]}, its part lit`, r.ok, r.detail);
    if (SHOTS) await p.screenshot({ path: `${SHOTS}/tour-${scheme}-${String(i + 1).padStart(2, "0")}.png` });
    if (scheme === "light") {
      // The window sits over the lit part (within the 6px margin).
      // Content can still be settling; the window follows it within a frame.
      const fit = await p.waitForFunction(() => {
        const h = document.querySelector(".tour-hole")?.getBoundingClientRect(), t = document.querySelector(".tour-lit")?.getBoundingClientRect();
        return !!h && !!t && Math.abs(h.top + 6 - t.top) < 3 && Math.abs(h.height - 12 - t.height) < 3;
      }, null, { timeout: 1500 }).then(() => true, () => false);
      if (!fit) check(`window over the lit part at stop ${i + 1}`, false);
    }
    if (scheme === "light" && i === 0) {
      check("Back is off at the start", await dialog.getByRole("button", { name: "Back" }).isDisabled());
      check("Next has focus, so Enter moves on", await p.evaluate(() => document.activeElement?.textContent === "Next"));
      check("the page can't be tapped mid-tour", await p.evaluate(() => {
        const el = document.elementFromPoint(10, 10);
        return !!el && el.classList.contains("tour-block");
      }));
    }
    if (scheme === "light" && i === 5) {
      await dialog.getByRole("button", { name: "Back" }).click();
      check("Back returns across pages", (await at(4)).ok);
      await p.keyboard.press("ArrowRight");
      check("arrow key moves on", (await at(5)).ok);
      await p.reload();
      check("a reload carries on where it was", (await at(5)).ok);
    }
    if (i < STOPS.length - 1) await dialog.getByRole("button", { name: "Next" }).click();
  }
  if (scheme === "light") {
    check("last stop says Finish", await dialog.getByRole("button", { name: "Finish" }).isVisible());
    await dialog.getByRole("button", { name: "Finish" }).click();
    await p.waitForURL(BASE + "/");
    await p.locator("main h1").waitFor();
    await p.waitForTimeout(400);
    check("Finish ends on Today, nothing lit", (await dialog.count()) === 0 && (await p.locator(".tour-lit").count()) === 0);
    await p.reload(); await p.locator("main h1").waitFor(); await p.waitForTimeout(600);
    check("and it stays ended after a reload", (await dialog.count()) === 0);

    await p.goto(BASE + "/guide"); await p.locator("main h1").waitFor();
    await p.getByRole("button", { name: "Start" }).click();
    await dialog.waitFor();
    await p.keyboard.press("Escape");
    await p.waitForTimeout(300);
    check("Escape ends it", (await dialog.count()) === 0 && (await p.locator(".tour-block").count()) === 0);
    check("no page errors", errors.length === 0, errors.join(" | "));
  }
  await ctx.close();
}
await b.close();
const passed = results.filter(Boolean).length;
console.log(`${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
