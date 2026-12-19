// MEASURE — the tool owns the first screen, and nothing overflows.
//
// Loads every route at 1440x900 and 390x844 and measures: no horizontal
// overflow anywhere; on the home page the grader's input and primary button
// end inside the viewport (so the first screen shows a ready tool, not a
// headline); the tool takes at least 30% of the desktop viewport; pricing
// shows its plans and contact shows its form on a phone.
// Exits 1 when any line is out of bounds.
import { chromium } from "playwright";

const BASE = (process.env.SHIPSITE_URL || "").replace(/\/$/, "");
if (!BASE) {
  console.error("SHIPSITE_URL is not set");
  process.exit(2);
}
const ROUTES = ["/", "/pricing/", "/contact/", "/privacy/", "/terms/", "/refund-policy/", "/cookies/", "/refund/"];

let failed = false;
function measure(name, ok, value, unit, detail) {
  console.log(`MEASURE ${JSON.stringify({ name, ok, value, unit, detail: String(detail).slice(0, 140) })}`);
  if (!ok) failed = true;
}

const browser = await chromium.launch();
try {
  for (const vp of [
    { width: 1440, height: 900, label: "1440" },
    { width: 390, height: 844, label: "390" },
  ]) {
    const ctx = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.width < 800,
      hasTouch: vp.width < 800,
    });
    const page = await ctx.newPage();
    for (const route of ROUTES) {
      const resp = await page.goto(BASE + route, { waitUntil: "load" });
      const m = await page.evaluate(() => ({
        sw: document.documentElement.scrollWidth,
        cw: document.documentElement.clientWidth,
      }));
      measure(
        `overflow ${route} @${vp.label}`,
        resp.ok() && m.sw <= m.cw + 1,
        m.sw,
        "px",
        `viewport ${vp.width}, clientWidth ${m.cw}`,
      );
    }

    const home = await page.goto(BASE + "/", { waitUntil: "load" });
    const f = await page.evaluate(() => {
      const rect = (el) => (el ? el.getBoundingClientRect() : null);
      const tool = rect(document.querySelector('[data-capability="profile-grader"]'));
      const input = rect(document.getElementById("profile-text"));
      const primary = rect(document.querySelector('[data-jtbd-action="score-profile"]'));
      return {
        vh: window.innerHeight,
        toolTop: tool ? Math.round(tool.top) : null,
        toolBottom: tool ? Math.round(tool.bottom) : null,
        inputBottom: input ? Math.round(input.bottom) : null,
        primaryBottom: primary ? Math.round(primary.bottom) : null,
      };
    });
    measure(
      `tool on first screen @${vp.label}`,
      home.ok() && f.inputBottom !== null && f.primaryBottom !== null && f.inputBottom <= f.vh && f.primaryBottom <= f.vh,
      Math.max(f.inputBottom ?? 0, f.primaryBottom ?? 0),
      "px",
      `input and Score button end above viewport height ${f.vh}`,
    );
    if (vp.width === 1440) {
      const share = (f.toolBottom - f.toolTop) / f.vh;
      measure("tool share of first screen @1440", share >= 0.3, Math.round(share * 100), "%", "advisory floor 30%, the tool is the display");
    }
    await ctx.close();
  }

  // Pricing and contact at phone width.
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(BASE + "/pricing/", { waitUntil: "load" });
  const plans = await page.locator(".ss-plan-card").count();
  measure("pricing plans @390", plans >= 2, plans, "cards", "the plans stack readably on a phone");
  const faq = await page.locator("details.ss-faq-item").count();
  measure("pricing FAQ @390", faq >= 3, faq, "questions", "billing questions render");
  await page.goto(BASE + "/contact/", { waitUntil: "load" });
  const form = await page.locator("form[data-shipsite-contact]").count();
  const status = await page.locator("p[data-shipsite-status]").count();
  measure("contact form @390", form === 1 && status === 1, form + status, "controls", "form and live status line render");
  await ctx.close();
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
