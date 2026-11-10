// Opens the InBody screen and prints what the 3D card did: console errors, failed requests, its stage.
//   node tools/body3d/studio/probe-app.mjs
import { readFileSync } from "node:fs";
import { homedir } from "node:os";

const CACHE = process.env.FORGE3D_CACHE ?? `${homedir()}/.cache/forge-3d`;
const { webkit } = await import(`${CACHE}/pw/node_modules/playwright-core/index.mjs`);
const BASE = process.env.FORGE_BASE ?? "https://localhost:3105";
const TOKEN = readFileSync(
  process.env.FORGE_TOKEN_FILE ?? `${homedir()}/.cache/forge-e2e/token`,
  "utf8",
).trim();
const browser = await webkit.launch();
const ctx = await browser.newContext({
  viewport: { width: 440, height: 956 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  colorScheme: "dark",
  reducedMotion: "reduce",
  ignoreHTTPSErrors: true,
  locale: "vi-VN",
});
await ctx.addCookies([{ name: "forge_session", value: TOKEN, url: BASE }]);
const page = await ctx.newPage();
page.on("console", (m) => {
  if (m.type() === "error" || m.type() === "warning")
    console.log(`[${m.type()}]`, m.text().slice(0, 600));
});
page.on("pageerror", (e) => console.log("[pageerror]", e.message.slice(0, 600)));
page.on("response", (r) => {
  if (r.status() >= 400) console.log("[http]", r.status(), r.url());
});
await page.goto(`${BASE}/inbody`);
const card = page.getByRole("region", { name: "Cơ thể 3D" });
const t0 = Date.now();
try {
  await card.getByText("CC BY 4.0", { exact: true }).waitFor({ timeout: 45000 });
  console.log("3D ready in", Date.now() - t0, "ms");
} catch {
  console.log(
    "3D NOT ready; card text:",
    (await card.innerText()).replace(/\s+/g, " ").slice(0, 300),
  );
}
await browser.close();
