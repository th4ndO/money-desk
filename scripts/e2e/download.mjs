// Run with the server's MONEY_DESK_FAKE_TODAY=2026-12-18 on insights.mjs's data.
// Backups download in a browser, and in the installed iPhone app go to the
// share sheet so the app never gets stuck on a full-screen file.
import { chromium } from "playwright";
import { sign } from "./jwt.mjs";

const BASE = "http://localhost:3200";
const now = Math.floor(Date.now() / 1000), sub = "22222222-2222-4222-8222-222222222222", email = "me@test";
const session = { access_token: sign({ sub, email, role: "authenticated", aud: "authenticated", exp: now + 3600, iat: now }), refresh_token: "r", token_type: "bearer", expires_in: 3600, expires_at: now + 3600, user: { id: sub, aud: "authenticated", role: "authenticated", email } };
const results = [];
const check = (n, c, d = "") => { results.push(!!c); console.log(`${c ? "PASS" : "FAIL"}  ${n}${d ? "  — " + d : ""}`); };
const b = await chromium.launch();
const cookie = { name: "sb-127-auth-token", value: "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"), domain: "localhost", path: "/" };

// 1. A normal browser: an ordinary download with the dated file name.
{
  const ctx = await b.newContext({ viewport: { width: 375, height: 800 }, acceptDownloads: true });
  await ctx.addCookies([cookie]);
  const p = await ctx.newPage();
  await p.goto(BASE + "/settings"); await p.locator("main h1").waitFor();
  const [dl] = await Promise.all([p.waitForEvent("download"), p.getByRole("link", { name: "Download full backup (JSON)" }).click()]);
  check("browser: backup downloads with its dated name", dl.suggestedFilename() === "money-desk-2026-12-18.json", dl.suggestedFilename());
  const body = JSON.parse(await (await import("node:fs")).promises.readFile(await dl.path(), "utf8"));
  check("browser: the file is the full backup", Array.isArray(body.cycles) && body.cycles.length > 0);
  await p.getByText("Spreadsheet files (CSV)").click();
  const [csv] = await Promise.all([p.waitForEvent("download"), p.getByRole("link", { name: "Spending" }).click()]);
  check("browser: CSV downloads too", csv.suggestedFilename() === "money-desk-transactions-2026-12-18.csv", csv.suggestedFilename());
  await ctx.close();
}

// 2. The installed app on an iPhone: share sheet, and still on Settings after.
{
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.addCookies([cookie]);
  await ctx.addInitScript(() => {
    Object.defineProperty(navigator, "standalone", { get: () => true });
    window.__shared = [];
    navigator.canShare = (d) => Array.isArray(d?.files);
    navigator.share = async (d) => { window.__shared.push(...d.files.map((f) => ({ name: f.name, size: f.size, type: f.type }))); };
  });
  const p = await ctx.newPage();
  let navigatedToFile = false;
  p.on("framenavigated", (f) => { if (f === p.mainFrame() && f.url().includes("/export/")) navigatedToFile = true; });
  await p.goto(BASE + "/settings"); await p.locator("main h1").waitFor();
  await p.locator("section[aria-labelledby=reset-title]").getByRole("link", { name: "Download a backup" }).click();
  await p.waitForFunction(() => window.__shared.length > 0, null, { timeout: 8000 }).catch(() => {});
  const shared = await p.evaluate(() => window.__shared);
  check("app: backup goes to the share sheet", shared[0]?.name === "money-desk-2026-12-18.json" && shared[0].size > 1000, JSON.stringify(shared));
  check("app: never opens the file full-screen", !navigatedToFile && new URL(p.url()).pathname === "/settings", p.url());
  check("app: link is ready again afterwards", await p.getByRole("link", { name: "Download a backup" }).isVisible());
  check("app: file type is plain JSON for the iPhone", shared[0]?.type === "application/json", shared[0]?.type);

  // Safari can refuse the share sheet after the wait; then one more tap does it.
  await p.evaluate(() => {
    let first = true;
    navigator.share = async (d) => {
      if (first) { first = false; throw new DOMException("needs a tap", "NotAllowedError"); }
      window.__shared.push(...d.files.map((f) => ({ name: f.name, size: f.size, type: f.type })));
    };
    window.__shared = [];
  });
  await p.getByRole("link", { name: "Download full backup (JSON)" }).click();
  const again = p.getByRole("button", { name: "Save file" });
  check("app: if Safari wants a fresh tap, a Save file button appears", await again.waitFor({ timeout: 8000 }).then(() => true, () => false));
  await again.click();
  await p.waitForFunction(() => window.__shared.length > 0, null, { timeout: 5000 }).catch(() => {});
  check("app: that tap opens the share sheet, then the link returns", (await p.evaluate(() => window.__shared.length)) === 1 && (await p.getByRole("link", { name: "Download full backup (JSON)" }).isVisible()));
  await ctx.close();
}
await b.close();
const passed = results.filter(Boolean).length;
console.log(`${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
