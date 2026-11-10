// App tour: captures every route for several sim users in dark and light (Playwright WebKit).
// Usage: node tools/sim/tour.mjs [user,user] [scheme,scheme]
const { webkit } = await import(
  `${process.env.FORGE3D_CACHE ?? `${process.env.HOME}/.cache/forge-3d`}/pw/node_modules/playwright-core/index.mjs`
);

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const S = process.env.FORGE_TOUR ?? `${process.env.HOME}/.cache/forge-tour/scratch`;
const OUT = S + "/tour";
const BASE = process.env.FORGE_BASE ?? "https://localhost:3105";
const users = JSON.parse(readFileSync(S + "/tour-users.json", "utf8"));
users.owner = { token: readFileSync(process.env.HOME + "/.cache/forge-e2e/token", "utf8").trim() };
const ROUTES = [
  "/",
  "/tuan-nay",
  "/tien-do",
  "/phan-tich",
  "/inbody",
  "/so-do",
  "/bai-tap",
  "/thu-vien",
  "/thu-nghiem",
  "/cai-dat",
];
const who = (process.argv[2] || "owner,minh").split(",");
const schemes = (process.argv[3] || "dark,light").split(",");
const W = 440,
  H = 956;

const measure = () => {
  // Finds the tallest scrolling container (Konsta pages scroll inside .k-page, not the document).
  let best = null;
  for (const el of document.querySelectorAll("*")) {
    const cs = getComputedStyle(el);
    if (!/(auto|scroll)/.test(cs.overflowY)) continue;
    if (el.scrollHeight <= el.clientHeight + 4) continue;
    if (!best || el.scrollHeight > best.scrollHeight) best = el;
  }
  return best
    ? { sh: best.scrollHeight, ch: best.clientHeight }
    : { sh: document.documentElement.scrollHeight, ch: innerHeight };
};

const audit = () => {
  const out = {
    small: [],
    unnamed: [],
    overflowX: document.documentElement.scrollWidth > innerWidth + 1,
  };
  const seen = new Set();
  for (const el of document.querySelectorAll(
    "button,a[href],[role=button],input,select,textarea,[role=tab],[role=switch],[role=radio],[role=checkbox]",
  )) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) === 0) continue;
    const name = (
      el.getAttribute("aria-label") ||
      el.getAttribute("title") ||
      el.innerText ||
      el.getAttribute("placeholder") ||
      el.getAttribute("alt") ||
      ""
    )
      .trim()
      .replace(/\s+/g, " ")
      .slice(0, 50);
    const labelled =
      name ||
      el.getAttribute("aria-labelledby") ||
      (el.id && document.querySelector(`label[for="${el.id}"]`)) ||
      el.closest("label");
    const tag = el.tagName.toLowerCase() + (el.type ? `[${el.type}]` : "");
    if (!labelled)
      out.unnamed.push(
        `${tag} ${Math.round(r.width)}x${Math.round(r.height)} @${Math.round(r.x)},${Math.round(r.y)}`,
      );
    if (r.width < 43.5 || r.height < 43.5) {
      const k = `${tag}|${name}|${Math.round(r.width)}x${Math.round(r.height)}`;
      if (!seen.has(k)) {
        seen.add(k);
        out.small.push(`${tag} "${name}" ${Math.round(r.width)}x${Math.round(r.height)}`);
      }
    }
  }
  return out;
};

const browser = await webkit.launch();
const report = [];
for (const u of who) {
  for (const scheme of schemes) {
    const ctx = await browser.newContext({
      viewport: { width: W, height: H },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
      colorScheme: scheme,
      ignoreHTTPSErrors: true,
      locale: "vi-VN",
      timezoneId: "Asia/Ho_Chi_Minh",
      serviceWorkers: "block",
      reducedMotion: "reduce",
    });
    await ctx.addCookies([
      {
        name: "forge_session",
        value: users[u].token,
        domain: "localhost",
        path: "/",
        secure: true,
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);
    let first = true;
    for (const route of ROUTES) {
      const page = await ctx.newPage();
      const errors = [],
        failed = [],
        chunks = [];
      page.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text().slice(0, 300));
      });
      page.on("pageerror", (e) => errors.push("PAGEERROR " + String(e.message).slice(0, 300)));
      page.on("response", async (r) => {
        const url = r.url().replace(BASE, "");
        if (r.status() >= 400) failed.push(`${r.status()} ${r.request().method()} ${url}`);
        if (/\/assets\/.*\.(js|css)$/.test(url)) {
          const n = Number(r.headers()["content-length"] || 0);
          chunks.push(`${url.replace("/assets/", "")} ${n}`);
        }
      });
      page.on("requestfailed", (r) =>
        failed.push(
          `FAILED ${r.method()} ${r.url().replace(BASE, "")} ${r.failure()?.errorText || ""}`,
        ),
      );
      const t0 = Date.now();
      await page
        .goto(BASE + route, { waitUntil: "load", timeout: 30000 })
        .catch((e) => errors.push("GOTO " + e.message.slice(0, 200)));
      await page.waitForLoadState("networkidle", { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(route === "/inbody" ? 6000 : 1200);
      const loadMs = Date.now() - t0;
      const name = `${u}-${scheme}-${route === "/" ? "home" : route.slice(1)}`;
      if (first) {
        await page.screenshot({ path: `${OUT}/${name}-first.png` });
        first = false;
      }
      // Close the install toast (it only shows in a browser tab) so the page under it is visible.
      const close = page.getByRole("button", { name: "Đóng" });
      if (await close.count())
        await close
          .first()
          .click({ timeout: 2000 })
          .catch(() => {});
      for (let i = 0; i < 3; i++) {
        const m = await page.evaluate(measure);
        const want = Math.min(9000, Math.max(H, m.sh + (page.viewportSize().height - m.ch)));
        if (Math.abs(want - page.viewportSize().height) < 4) break;
        await page.setViewportSize({ width: W, height: want });
        await page.waitForTimeout(500);
      }
      const height = page.viewportSize().height;
      await page.screenshot({ path: `${OUT}/${name}.png` });
      const text = await page.evaluate(() => document.body.innerText);
      writeFileSync(`${OUT}/${name}.txt`, text);
      const a = await page.evaluate(audit);
      report.push({
        name,
        route,
        user: u,
        scheme,
        loadMs,
        height,
        finalUrl: page.url().replace(BASE, ""),
        errors,
        failed,
        chunks: route === "/" || chunks.length ? chunks : [],
        ...a,
      });
      console.log(
        name,
        "h=" + height,
        "ms=" + loadMs,
        "err=" + errors.length,
        "fail=" + failed.length,
        "small=" + a.small.length,
        "unnamed=" + a.unnamed.length,
      );
      await page.close();
    }
    await ctx.close();
  }
}
writeFileSync(
  `${OUT}/report-${who.join("_")}-${schemes.join("_")}.json`,
  JSON.stringify(report, null, 1),
);
await browser.close();
