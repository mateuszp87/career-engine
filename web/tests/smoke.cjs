// Click-through check of the whole site, the way a student uses it.
//   BASE=https://gradrise.app node tests/smoke.cjs      (default http://localhost:3100)
//   SHOTS=dir   also save a screenshot of every page, light and dark, desktop and phone
// Fails (exit 1) on: a page that errors or 500s, a missing title, sideways scrolling on a phone,
// or a broken save -> apply -> "Yes, I applied" flow.
const pw = require("playwright");
const ENGINE = process.env.BROWSER || "chromium"; // chromium, or webkit for Safari and iPhones
const chromium = pw[ENGINE];
const fs = require("fs");
const path = require("path");

const BASE = (process.env.BASE || "http://localhost:3100").replace(/\/$/, "");
const SHOTS = process.env.SHOTS || "";
const today = new Date().toISOString().slice(0, 10);
const profile = { name: "Test", school: "", classYear: "2027", levels: ["new_grad", "intern"], paths: ["strat_fin", "corp_dev", "mgmt_consulting", "fpa"], showAdjacent: true, cities: ["SF Bay Area", "New York"], remoteOk: true, industries: [], companies: [], needsSponsorship: false, usOnly: true, majors: ["Finance"] };
const apps = [
  { jobId: "ext-ramp", company: "Ramp", title: "Strategy & Operations Associate", url: "https://example.com/ramp", closes: "", stage: "Applied", savedOn: today, appliedOn: today },
  { jobId: "ext-plaid", company: "Plaid", title: "New Business Associate", url: "https://example.com/plaid", closes: "", stage: "Saved", savedOn: today },
];
const RESUME = `Test Student\ntest@example.com | (555) 010-0000 | linkedin.com/in/test\nEDUCATION\nUniversity of Oregon, Eugene, OR\nB.S. Business Administration, Finance, June 2027\nGPA: 3.6\nEXPERIENCE\nAcme Capital, San Jose, CA\nFinance Intern, June 2026 - August 2026\n- Built a pricing model in Excel that cut quote time 30% for 12 analysts\n- Responsible for helping with weekly reports\nLEADERSHIP\nInvestment Club\nVice President, September 2025 - Present\n- Led 8 analysts pitching 6 stocks to a $40K student fund\nSKILLS\nExcel, SQL, PowerPoint, Tableau`;

const PAGES = ["/", "/feed", "/search", "/companies", "/tracker", "/network", "/calendar", "/resume", "/onboarding", "/account", "/app", "/privacy"];
const NOISE = /favicon|gstatic|googleusercontent|faviconV2|Failed to load resource|ERR_|net::|supabase|hydrat|Download the React DevTools|\[Fast Refresh\]|sw\.js|ServiceWorker|manifest/i;
const problems = [];
const note = (where, what) => { problems.push(`${where}: ${what}`); console.log(`  ✗ ${where}: ${what}`); };

async function context(browser, { w, h, dark = false, seeded = true }) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: dark ? "dark" : "light", deviceScaleFactor: 1 });
  if (seeded) {
    await ctx.addInitScript(([p, a, r]) => {
      if (localStorage.getItem("ce.profile")) return; // keep what the test itself changes
      localStorage.setItem("ce.profile", JSON.stringify(p));
      localStorage.setItem("ce.apps", JSON.stringify(a));
      localStorage.setItem("ce.digest", '{"asked":true}');
      localStorage.setItem("ce.resumetext", JSON.stringify({ text: r, pages: 1, name: "test.pdf", on: "2026-11-15" }));
    }, [profile, apps, RESUME]);
  }
  // Never leave the site: postings and logos are someone else's servers
  await ctx.route((u) => !u.href.startsWith(BASE) && !u.href.startsWith("data:"), (r) => r.abort());
  return ctx;
}

async function visit(ctx, url, label) {
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(`page error: ${e.message.slice(0, 160)}`));
  page.on("console", (m) => { if (m.type() === "error" && !NOISE.test(m.text())) errs.push(`console: ${m.text().slice(0, 160)}`); });
  page.on("response", (r) => { if (r.url().startsWith(BASE) && r.status() >= 500) errs.push(`${r.status()} from ${r.url().slice(BASE.length, BASE.length + 80)}`); });
  const res = await page.goto(BASE + url, { waitUntil: "domcontentloaded", timeout: 60000 }).catch((e) => { errs.push(`did not load: ${e.message.slice(0, 100)}`); return null; });
  if (res && res.status() >= 400) errs.push(`status ${res.status()}`);
  await page.waitForLoadState("networkidle", { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(500);
  if (res) {
    if (!(await page.locator("h1").count())) errs.push("no page title");
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (wide > 2) errs.push(`scrolls sideways by ${wide}px`);
    if (/Application error|This page could not be found/i.test(await page.locator("body").innerText())) errs.push("shows an error page");
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${label}.png`) }).catch(() => {});
  }
  for (const e of [...new Set(errs)]) note(`${label} ${url}`, e);
  return page;
}

(async () => {
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch();
  const name = (u) => (u === "/" ? "home" : u.slice(1).replace(/\W+/g, "-"));

  // 1. Every page, desktop and phone, light and dark
  for (const [w, h, dev] of [[1440, 900, "desktop"], [390, 844, "phone"]]) {
    for (const dark of [false, true]) {
      const ctx = await context(browser, { w, h, dark });
      console.log(`${dev}${dark ? " dark" : ""}`);
      for (const u of PAGES) { const p = await visit(ctx, u, `${dev}${dark ? "-dark" : ""}-${name(u)}`); await p.close(); }
      await ctx.close();
    }
  }

  // 2. Signed-out front page
  {
    console.log("signed out");
    const ctx = await context(browser, { w: 1440, h: 900, seeded: false });
    const p = await visit(ctx, "/", "signedout-home");
    if (!(await p.getByRole("link", { name: /get started/i }).count())) note("signed out /", "no Get started button");
    await ctx.close();
  }

  // 3. The main flow: find a role, open it, save it, apply, confirm, see it under Applied
  {
    console.log("flow");
    const ctx = await context(browser, { w: 1440, h: 900 });
    const p = await visit(ctx, "/feed", "flow-feed");
    // The data behind the page should be fresh: the header says when it was last updated
    const upd = (await p.locator("main").innerText()).match(/Updated ([A-Z][a-z]{2} \d{1,2})/);
    if (upd) {
      const now = new Date();
      let d = new Date(`${upd[1]}, ${now.getFullYear()}`);
      if (d - now > 86400000) d = new Date(`${upd[1]}, ${now.getFullYear() - 1}`);
      const age = Math.floor((now - d) / 86400000);
      if (age > 2) note("data", `roles were last updated ${upd[1]}, ${age} days ago`);
    } else note("data", "Jobs page does not say when roles were updated");
    const card = p.locator("article").first();
    if (!(await card.count())) note("flow", "no recommended roles on Jobs");
    else {
      const title = (await card.locator("a[href^='/jobs/']").first().innerText()).trim();
      const href = await card.locator("a[href^='/jobs/']").first().getAttribute("href");
      await card.getByRole("button", { name: /save/i }).click();
      await p.getByRole("tab", { name: /saved/i }).click();
      if (!(await p.getByText(title, { exact: false }).count())) note("flow", "saved role is not under Saved");
      await p.getByRole("tab", { name: /recommended/i }).click();
      // Apply opens the posting in a new tab. Close it, then come "back" to GradRise.
      const [pop] = await Promise.all([ctx.waitForEvent("page", { timeout: 8000 }).catch(() => null), card.getByRole("link", { name: /^apply/i }).click()]);
      if (pop) await pop.close();
      await p.evaluate(() => { const k = "ce.pending"; const v = JSON.parse(localStorage.getItem(k) || "null"); if (v) { v.at -= 60000; localStorage.setItem(k, JSON.stringify(v)); } window.dispatchEvent(new Event("focus")); });
      const yes = p.getByRole("button", { name: /yes, i applied/i });
      if (!(await yes.waitFor({ timeout: 5000 }).then(() => true).catch(() => false))) note("flow", "no 'Did you apply?' prompt after coming back");
      else {
        await yes.click();
        await p.getByRole("tab", { name: /applied/i }).click();
        if (!(await p.getByText(title, { exact: false }).count())) note("flow", "role did not move to Applied");
        const t = await visit(ctx, "/tracker", "flow-tracker");
        if (!(await t.getByText(title, { exact: false }).count())) note("flow", "applied role is not in the tracker");
      }
      // The role's own page, and its company page
      const j = await visit(ctx, href, "flow-job");
      const co = await j.locator("a[href^='/companies/']").first().getAttribute("href").catch(() => null);
      if (co) await visit(ctx, co, "flow-company");
      const jm = await context(browser, { w: 390, h: 844 });
      await visit(jm, href, "phone-job");
      await jm.close();
    }
    // Search returns something
    const s = await visit(ctx, "/search?q=analyst", "flow-search");
    // Search answers in about a second, slower on a cold start: give it up to 15 before calling it broken
    const found = await s.locator("article").first().waitFor({ timeout: 15000 }).then(() => true).catch(() => false);
    if (!found) note("flow", "search for 'analyst' shows no roles");
    // Resume grader: a real PDF and a real Word file both get read and scored
    const r = await visit(ctx, "/resume", "flow-resume");
    if (!(await r.locator("[data-score]").count())) note("flow", "resume page shows no score");
    for (const file of ["sample.pdf", "sample.docx"]) {
      await r.locator("input[type=file]").first().setInputFiles(path.join(__dirname, file));
      const ok = await r.getByText(`${file}, graded`).waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
      if (!ok) note("flow", `uploading ${file} did not produce a score: ${(await r.locator("main").innerText()).match(/Couldn't[^.]*\./)?.[0] ?? "no message"}`);
      else {
        await r.getByRole("tab", { name: /^Fixes/ }).click();
        if (!(await r.getByText(/bullets? open weak/).count())) note("flow", `${file} was read but its weak bullets were not found`);
      }
    }
    // Every resume tab opens and shows something
    for (const [tab, expect] of [["Bullets", /Bullet by bullet/], ["Fit to your paths", /Fit to your paths/], ["How it was read", /Roles \(\d+\)/], ["Overview", /Reads cleanly/]]) {
      await r.getByRole("tab", { name: new RegExp(`^${tab}`) }).click();
      if (!(await r.getByText(expect).first().waitFor({ timeout: 5000 }).then(() => true).catch(() => false))) note("flow", `resume tab "${tab}" is empty`);
    }
    // Big firms tab on Jobs
    const bf = await visit(ctx, "/feed?tab=big", "flow-bigfirms");
    if (!(await bf.getByText(/posted in the last week at well-known firms/).waitFor({ timeout: 15000 }).then(() => true).catch(() => false))) note("flow", "Big firms tab didn't open from /feed?tab=big");
    else if (!(await bf.locator("article").first().waitFor({ timeout: 20000 }).then(() => true).catch(() => false)) && !(await bf.getByText(/No new student roles at big firms/).count())) note("flow", "Big firms tab shows neither roles nor an empty message");
    await ctx.close();
  }

  await browser.close();
  if (problems.length) { console.log(`\n${problems.length} problem${problems.length > 1 ? "s" : ""} found`); process.exit(1); }
  console.log("\nAll checks passed");
})().catch((e) => { console.error(e); process.exit(1); });
