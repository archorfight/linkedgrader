// VERIFY-LIVE — LinkedGrader's own end-to-end drive of every control a
// visitor can use, against the deployed Worker (SHIPSITE_URL) in the browser
// SHIPSITE_BROWSER names ("chromium" or "webkit"; verify_live runs both).
//
// Driven like a first-time visitor: grade a real full profile, work every
// result control both ways (copy, download, start over, change the input and
// see the score follow), the not-ready and URL-paste paths, the contact form's
// real store round trip, the pricing page, every legal page, the 404 page,
// the footer's links, and the whole core job again at 390x844 with touch,
// isMobile and no WebGPU. Prints one VERIFY_LIVE line and exits 0 only when
// everything passed.
import { chromium, webkit } from "playwright";
import { readFileSync } from "node:fs";

const BASE = (process.env.SHIPSITE_URL || "").replace(/\/$/, "");
const BROWSER = process.env.SHIPSITE_BROWSER || "chromium";
const ROUTES = ["/", "/pricing/", "/contact/", "/privacy/", "/terms/", "/refund-policy/", "/cookies/", "/refund/"];

if (!BASE) {
  console.error("SHIPSITE_URL is not set");
  process.exit(2);
}

const out = { controls: [], downloads: [], overflow: [], consoleErrors: [], failedRequests: [] };
let failed = false;
function control(name, ok, detail) {
  out.controls.push({ name, ok, detail: String(detail).slice(0, 140) });
  if (!ok) failed = true;
}

function watch(page) {
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    if (text.includes("Report Only") || text.includes("report-only")) return;
    if (page.url().endsWith("/no-such-page/")) return; // the deliberate 404-page probe, checked as its own control
    out.consoleErrors.push(`${page.url()} ${text.slice(0, 160)}`);
  });
  page.on("pageerror", (err) => out.consoleErrors.push(`${page.url()} pageerror ${String(err).slice(0, 160)}`));
  page.on("response", (resp) => {
      if (resp.url().startsWith(BASE) && resp.status() >= 400 && !resp.url().endsWith("/no-such-page/")) {
        out.failedRequests.push(`${resp.status()} ${resp.url().slice(BASE.length)}`);
      }
    });
  page.on("requestfailed", (req) => {
    if (!req.url().startsWith(BASE)) return;
    const why = req.failure()?.errorText ?? "";
    if (why.includes("ERR_ABORTED")) return; // a beacon or navigation cancelled at page close, not a server error
    out.failedRequests.push(`${why} ${req.url().slice(BASE.length)}`);
  });
}

// Real-sized fixtures, the same ones the engine measure audits.
const STRONG = [
  "Headline: Senior Product Manager | B2B SaaS | Billing & Monetization",
  "About: I am a product manager with 12 years building B2B SaaS products. I led the billing platform at Acme from zero to $4M ARR and write about pricing and product-led growth. I mentor early-career PMs and hire product teams.",
  "Experience: Senior Product Manager, Acme Corp, 2019-present.",
  "- Led the billing platform used by 4,000 customers, growing ARR from $0 to $4M.",
  "- Shipped usage-based pricing with a team of 8 engineers and 2 designers.",
  "- Cut churn 18% by redesigning onboarding and dunning emails.",
  "Product Manager, Northwind, 2015-2019.",
  "- Owned checkout and payments; grew conversion 23% year over year.",
  "Skills: Product Strategy, Roadmapping, Pricing, SQL, A/B Testing, Product Analytics, Hiring, Go-to-market, B2B SaaS, Stakeholder Management",
].join("\n");
const WEAK = "Software engineer. I like computers.";
const URL_PASTE = "https://www.linkedin.com/in/jane-doe/";

const launch = BROWSER === "webkit" ? webkit : chromium;
const browser = await launch.launch();

try {
  // ---------------- desktop, the whole site ----------------
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  if (BROWSER === "chromium") {
    await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: BASE }).catch(() => {});
  }
  const page = await ctx.newPage();
  watch(page);
  page.setDefaultTimeout(15000);

  // 1. Home loads with the tool ready (the sample profile is preloaded).
  const home = await page.goto(BASE + "/", { waitUntil: "load" });
  control("home 200", home.ok() && home.status() === 200, String(home.status()));
  const tool = page.locator('[data-capability="profile-grader"]');
  control("tool present", (await tool.count()) === 1, String(await tool.getAttribute("data-capability")));
  const area = page.locator("#profile-text");
  const preloaded = ((await area.inputValue()) || "").length;
  control("input preloaded with a real profile", preloaded > 200, `${preloaded} chars`);
  const primary = page.locator('[data-jtbd-action="score-profile"]');
  const readyLabel = ((await primary.textContent()) || "").trim();
  control("primary ready", (await primary.getAttribute("aria-disabled")) === null && readyLabel.length > 3, readyLabel);

  // 2. Not-ready answers: empty the box, press, the error names what is missing.
  await area.fill("");
  const notReadyLabel = ((await primary.textContent()) || "").trim();
  control("not-ready label names what is missing", notReadyLabel !== readyLabel && notReadyLabel.length > 3, notReadyLabel);
  control("not-ready keeps one hue (aria-disabled, not disabled)", (await primary.getAttribute("aria-disabled")) === "true", "aria-disabled=true");
  // aria-disabled keeps the button pressable by design (a press answers by
  // naming the empty input), so the click must skip Playwright's enabled check.
  await primary.click({ force: true });
  await page.waitForSelector('.ss-error-line[role="alert"]', { timeout: 5000 });
  control("not-ready press answers", (await tool.getAttribute("data-error")) === "empty", String(await tool.getAttribute("data-error")));
  control("error focuses the input", await page.evaluate(() => document.activeElement?.id === "profile-text"), "focus on #profile-text");

  // 3. Ready run with a real full profile.
  await area.fill(STRONG);
  await primary.click();
  await page.waitForSelector(".ss-score-sheet", { timeout: 5000 });
  control("result state", (await tool.getAttribute("data-state")) === "result", String(await tool.getAttribute("data-state")));
  const total = Number(await page.locator(".ss-total").textContent());
  control("total 0-100", Number.isInteger(total) && total >= 0 && total <= 100, String(total));
  control("four subscore rows", (await page.locator(".ss-score-row").count()) === 4, String(await page.locator(".ss-score-row").count()));
  control("fixes listed", (await page.locator(".ss-fix").count()) >= 1, `${await page.locator(".ss-fix").count()} fixes`);
  const sheetBox = await page.locator(".ss-score-sheet").boundingBox();
  control("result lands on the first screen", !!sheetBox && sheetBox.y < 900, sheetBox ? `sheet top ${Math.round(sheetBox.y)}px` : "no sheet");

  // 4. Copy the fixes.
  const copyBtn = page.locator(".ss-result-actions button").first();
  const copyBefore = ((await copyBtn.textContent()) || "").trim();
  await copyBtn.click();
  // The label flips when the clipboard write resolves, so poll for it.
  let copyAfter = copyBefore;
  let copyChanged = false;
  try {
    await page.waitForFunction(
      (before) => {
        const btn = document.querySelector(".ss-result-actions button");
        return !!btn && (btn.textContent || "").trim() !== before;
      },
      copyBefore,
      { timeout: 4000 },
    );
    copyAfter = ((await copyBtn.textContent()) || "").trim();
    copyChanged = true;
  } catch {
    // keep copyChanged false
  }
  control("copy answers", copyChanged && copyAfter !== copyBefore, `${copyBefore} -> ${copyAfter}`);
  if (BROWSER === "chromium") {
    const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ""));
    control("clipboard holds the fixes", clip.includes(String(total)) && clip.length > 100, `${clip.length} chars, carries total ${clip.includes(String(total))}`);
  }

  // 5. Download the report and check it against the run.
  const dlBtn = page.locator(".ss-result-actions button").nth(1);
  const [download] = await Promise.all([page.waitForEvent("download"), dlBtn.click()]);
  const dlPath = await download.path();
  const dlBytes = dlPath ? readFileSync(dlPath) : Buffer.alloc(0);
  const dlText = dlBytes.toString("utf8");
  const dlOk = dlBytes.length > 100 && dlText.includes(String(total));
  control("download opens and matches the run", dlOk, `${download.suggestedFilename()} ${dlBytes.length}B, has total ${dlText.includes(String(total))}`);
  out.downloads.push({ name: "report-txt", ok: dlOk, type: "text/plain", bytes: dlBytes.length });

  // 6. The result follows the input: a much weaker paste scores clearly lower.
  await area.fill(WEAK);
  await primary.click();
  await page.waitForSelector(".ss-score-sheet", { timeout: 5000 });
  const total2 = Number(await page.locator(".ss-total").textContent());
  control("result follows the input", Number.isInteger(total2) && total2 <= total - 10, `${total} -> ${total2}`);

  // 7. Start over resets everything.
  await page.locator(".ss-result-actions .ss-quiet").click();
  control(
    "start over resets",
    (await area.inputValue()) === "" && (await tool.getAttribute("data-state")) === "idle",
    `${await tool.getAttribute("data-state")}, input emptied`,
  );

  // 8. A pasted URL gets the paste-the-text guidance, not a score.
  await area.fill(URL_PASTE);
  await primary.click();
  await page.waitForSelector('[data-guidance="url"]', { timeout: 5000 });
  control("url paste gets guidance, not a score", (await page.locator(".ss-score-sheet").count()) === 0, "no sheet, guidance shown");

  // 9. The home FAQ opens.
  await page.locator("#faq details").first().locator("summary").click();
  control("home FAQ opens", (await page.locator("#faq details[open]").count()) >= 1, "open");

  // 10. The page ends back at the tool and the link scrolls there.
  const closing = page.locator('main a[href="#grader"]').last();
  control("page ends back at the tool", (await closing.count()) >= 1, ((await closing.textContent()) || "").trim().slice(0, 40));
  await closing.click();
  await page
    .waitForFunction(
      () => {
        const el = document.getElementById("grader");
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return r.top >= -10 && r.top < window.innerHeight;
      },
      null,
      { timeout: 4000 },
    )
    .catch(() => {});
  control(
    "closing link scrolls to the tool",
    await page.evaluate(() => {
      const el = document.getElementById("grader");
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.top >= -10 && r.top < window.innerHeight;
    }),
    "#grader in view",
  );

  // 11. Header nav opens the pricing page.
  await page.locator('a[href="/pricing/"]').first().click();
  await page.waitForURL("**/pricing/");
  control("nav opens pricing", page.url().endsWith("/pricing/"), page.url());
  const h1 = ((await page.locator("h1").first().textContent()) || "").trim();
  control("pricing h1 names the page", /pricing/i.test(h1), h1.slice(0, 60));

  // 12. Pricing: plans side by side, contract prices, no checkout while free-first.
  const plans = await page.locator(".ss-plan-card").count();
  control("plans rendered", plans >= 2, `${plans} plan cards`);
  const priceText = (await page.locator("main").textContent()) || "";
  control("contract prices shown", priceText.includes("$6.99") && priceText.includes("$16.99"), "$6.99 and $16.99 present");
  control("no checkout links while payments are off", (await page.locator('a[href*="/api/pay"]').count()) === 0, "no /api/pay links");
  await page.locator("main details").first().locator("summary").click();
  control("pricing FAQ opens", (await page.locator("main details[open]").count()) >= 1, "open");

  // 13. Contact form: a real store round trip.
  await page.goto(BASE + "/contact/", { waitUntil: "load" });
  await page.fill("#contact-email", "verify-live@example.com");
  await page.fill("#contact-message", "verify-live end-to-end test — checking the form stores the message and confirms. Please ignore.");
  await page.locator('form[data-shipsite-contact] button[type="submit"]').click();
  await page.waitForFunction(
    () => {
      const el = document.querySelector("p[data-shipsite-status]");
      return !!el && /stored/i.test(el.textContent || "");
    },
    null,
    { timeout: 20000 },
  );
  const statusText = (((await page.locator("p[data-shipsite-status]").textContent()) || "")).trim();
  control("contact message stored", /stored/i.test(statusText) && !/fail/i.test(statusText), statusText.slice(0, 60));
  control("form resets after storing", (await page.inputValue("#contact-message")) === "", "cleared");

  // 14. Every legal page answers with its own h1 and the site chrome.
  for (const route of ["/privacy/", "/terms/", "/refund-policy/", "/cookies/", "/refund/"]) {
    const resp = await page.goto(BASE + route, { waitUntil: "load" });
    const h1t = ((await page.locator("h1").first().textContent()) || "").trim();
    control(`page ${route}`, resp.ok() && h1t.length > 3, `h1 ${h1t.slice(0, 40)}`);
  }

  // 15. A wrong address returns a real 404 page with a way home.
  const nf = await page.goto(BASE + "/no-such-page/", { waitUntil: "load" });
  const nfText = (await page.locator("body").textContent()) || "";
  control("404 is a styled page with a way home", nf.status() === 404 && nfText.length > 100 && (await page.locator('a[href="/"]').count()) >= 1, `status ${nf.status()}, ${nfText.length} chars`);

  // 16. The footer links to every published page and each one opens.
  const footerHrefs = await page.evaluate(() =>
    [...document.querySelectorAll("footer a")].map((a) => a.getAttribute("href")).filter((h) => h && h.startsWith("/")),
  );
  for (const href of [...new Set(footerHrefs)]) {
    let status = 0;
    const head = await page.request.head(BASE + href).catch(() => null);
    if (head) status = head.status();
    if (status === 0 || status >= 400) {
      const get = await page.request.get(BASE + href).catch(() => null);
      status = get ? get.status() : 0;
    }
    control(`footer link opens ${href}`, status > 0 && status < 400, String(status));
  }
  await ctx.close();

  // ---------------- phone: the whole core job again, no WebGPU ----------------
  if (BROWSER === "chromium") {
    const pctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await pctx.addInitScript(() => {
      try {
        delete Navigator.prototype.gpu;
      } catch {}
    });
    const ppage = await pctx.newPage();
    watch(ppage);
    ppage.setDefaultTimeout(15000);
    await ppage.goto(BASE + "/", { waitUntil: "load" });
    const o = await ppage.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    out.overflow.push({ route: "/", width: 390, scrollWidth: o.sw, clientWidth: o.cw });
    control("phone home no overflow", o.sw <= o.cw + 1, `${o.sw}/${o.cw}`);
    await ppage.locator("#profile-text").fill(STRONG);
    await ppage.locator('[data-jtbd-action="score-profile"]').click();
    await ppage.waitForSelector(".ss-score-sheet", { timeout: 5000 });
    control("phone core job returns a result", Number.isInteger(Number(await ppage.locator(".ss-total").textContent())), "sheet with total");
    const po = await ppage.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    out.overflow.push({ route: "/ (result)", width: 390, scrollWidth: po.sw, clientWidth: po.cw });
    control("phone result no overflow", po.sw <= po.cw + 1, `${po.sw}/${po.cw}`);

    const menu = ppage.locator("details.ss-header-menu");
    if ((await menu.count()) === 1) {
      await menu.locator("summary").click();
      await menu.locator('a[href="/contact/"]').click();
      await ppage.waitForURL("**/contact/");
      control("phone menu navigates", ppage.url().endsWith("/contact/"), ppage.url());
    } else {
      control("phone menu present", false, "details.ss-header-menu missing");
    }

    for (const route of ROUTES) {
      await ppage.goto(BASE + route, { waitUntil: "load" });
      const m = await ppage.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
      out.overflow.push({ route, width: 390, scrollWidth: m.sw, clientWidth: m.cw });
      control(`phone no overflow ${route}`, m.sw <= m.cw + 1, `${m.sw}/${m.cw}`);
    }
    await pctx.close();
  }
} finally {
  await browser.close();
}

console.log("VERIFY_LIVE " + JSON.stringify(out));
process.exit(failed ? 1 : 0);
