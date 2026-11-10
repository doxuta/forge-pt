// Shoots the 3D body card as the app draws it (Playwright WebKit against a running Forge), from any
// side, zoom, pose and mode, in light and dark. The app only turns about the vertical axis and zooms
// by pinch, so the views are driven with the same pointer events a finger sends.
//
//   node tools/body3d/studio/shoot-app.mjs [set] [scheme,scheme]
//     set: views (default) | close | poses | poseclose | fat | bones | wired | macro | all
//   env: FORGE_BASE (https://localhost:3105), FORGE_TOKEN_FILE (~/.cache/forge-e2e/token),
//        FORGE3D_CACHE (~/.cache/forge-3d), OUT (<cache>/studio/app), ONLY (shot names, comma separated), DPR (2; 3 for an iPhone's own)
// Then: python tools/body3d/studio/sheet.py <out.png> <cell px> <in.png>...
import { mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";

const CACHE = process.env.FORGE3D_CACHE ?? `${homedir()}/.cache/forge-3d`;
const { webkit } = await import(`${CACHE}/pw/node_modules/playwright-core/index.mjs`);
const BASE = process.env.FORGE_BASE ?? "https://localhost:3105";
const TOKEN = readFileSync(
  process.env.FORGE_TOKEN_FILE ?? `${homedir()}/.cache/forge-e2e/token`,
  "utf8",
).trim();
const OUT = process.env.OUT ?? `${CACHE}/studio/app`;
mkdirSync(OUT, { recursive: true });

const set = process.argv[2] ?? "views";
const schemes = (process.argv[3] ?? "dark,light").split(",");

/** yaw: degrees the body is turned (0 front, 180 back). at: where to pinch, as a share of the box. */
const VIEWS = [
  { name: "front", yaw: 0 },
  { name: "q-left", yaw: 45 },
  { name: "left", yaw: 90 },
  { name: "back", yaw: 180 },
  { name: "right", yaw: 270 },
  { name: "q-right", yaw: 315 },
];
const CLOSE = [
  { name: "head", at: [0.5, 0.1], zoom: 4.5 },
  { name: "chest", at: [0.5, 0.25], zoom: 3 },
  { name: "abs", at: [0.5, 0.4], zoom: 3 },
  { name: "hips", at: [0.5, 0.53], zoom: 3 },
  { name: "knees", at: [0.5, 0.72], zoom: 3.5 },
  { name: "feet", at: [0.5, 0.94], zoom: 4.5 },
  { name: "arm", at: [0.3, 0.33], zoom: 4 },
  { name: "hand", at: [0.27, 0.52], zoom: 6 },
].flatMap((c) => [
  { ...c, name: `${c.name}-front`, yaw: 0 },
  { ...c, name: `${c.name}-back`, yaw: 180, at: [1 - c.at[0], c.at[1]] },
]);
const SIDE_CLOSE = [
  { name: "trunk-side", yaw: 90, at: [0.5, 0.33], zoom: 2.6 },
  { name: "leg-side", yaw: 90, at: [0.5, 0.75], zoom: 2.6 },
  { name: "shoulder-q", yaw: 45, at: [0.5, 0.2], zoom: 3.5 },
];
const POSES = ["Gồng tay", "Mở xô"].flatMap((pose) =>
  [0, 45, 180, 270].map((yaw) => ({
    name: `${pose === "Gồng tay" ? "biceps" : "lats"}-${yaw}`,
    yaw,
    pose,
  })),
);
const POSE_CLOSE = [
  { name: "biceps-shoulder-front", pose: "Gồng tay", yaw: 0, at: [0.5, 0.17], zoom: 2.6 },
  { name: "biceps-shoulder-back", pose: "Gồng tay", yaw: 180, at: [0.5, 0.17], zoom: 2.6 },
  { name: "biceps-arm-front", pose: "Gồng tay", yaw: 0, at: [0.27, 0.12], zoom: 4.5 },
  { name: "biceps-arm-back", pose: "Gồng tay", yaw: 180, at: [0.27, 0.12], zoom: 4.5 },
  { name: "biceps-side", pose: "Gồng tay", yaw: 90, at: [0.5, 0.17], zoom: 2.6 },
  { name: "lats-trunk-front", pose: "Mở xô", yaw: 0, at: [0.5, 0.3], zoom: 2.4 },
  { name: "lats-trunk-back", pose: "Mở xô", yaw: 180, at: [0.5, 0.3], zoom: 2.4 },
  { name: "lats-arm-front", pose: "Mở xô", yaw: 0, at: [0.28, 0.33], zoom: 4 },
  { name: "lats-arm-back", pose: "Mở xô", yaw: 180, at: [0.28, 0.33], zoom: 4 },
  { name: "lats-q", pose: "Mở xô", yaw: 45, at: [0.5, 0.3], zoom: 2.4 },
];
const FAT = [0, 90, 180].map((yaw) => ({ name: `fat-${yaw}`, yaw, mode: "Mỡ" }));
const X = "Xương";
const BONES = [
  ...[0, 45, 90, 180].map((yaw) => ({ name: `bones-${yaw}`, yaw, mode: X })),
  { name: "bones-chest-front", yaw: 0, at: [0.5, 0.25], zoom: 3, mode: X },
  { name: "bones-chest-back", yaw: 180, at: [0.5, 0.25], zoom: 3, mode: X },
  { name: "bones-chest-side", yaw: 90, at: [0.5, 0.27], zoom: 2.6, mode: X },
  { name: "bones-hips-front", yaw: 0, at: [0.5, 0.53], zoom: 3, mode: X },
  { name: "bones-knees-front", yaw: 0, at: [0.5, 0.72], zoom: 3.5, mode: X },
  { name: "bones-shoulder-q", yaw: 45, at: [0.5, 0.2], zoom: 3.5, mode: X },
  { name: "bones-head-side", yaw: 90, at: [0.5, 0.12], zoom: 4, mode: X },
  { name: "bones-biceps-0", yaw: 0, pose: "Gồng tay", mode: X },
  { name: "bones-biceps-180", yaw: 180, pose: "Gồng tay", mode: X },
  { name: "bones-biceps-shoulder", yaw: 0, pose: "Gồng tay", at: [0.5, 0.17], zoom: 2.6, mode: X },
  { name: "bones-lats-0", yaw: 0, pose: "Mở xô", mode: X },
  { name: "bones-lats-trunk", yaw: 0, pose: "Mở xô", at: [0.5, 0.3], zoom: 2.4, mode: X },
];
// A tap at a share of the box or on a tape site's chip, and the whole card in the picture (what the card
// says about the find).
const WIRED = [
  { name: "tap-pec", yaw: 0, tap: [0.44, 0.27], whole: true },
  { name: "tap-quad", yaw: 0, tap: [0.45, 0.62], whole: true },
  { name: "tap-lat", yaw: 180, tap: [0.4, 0.33], whole: true },
  { name: "chip-shoulder", yaw: 0, chip: "Vòng vai", whole: true },
];
// As close as the card goes: what a strand looks like.
const MACRO = [
  { name: "macro-pec", yaw: 0, at: [0.42, 0.27], zoom: 6 },
  { name: "macro-biceps", yaw: 0, at: [0.3, 0.33], zoom: 6 },
  { name: "macro-quad", yaw: 0, at: [0.43, 0.6], zoom: 6 },
  { name: "macro-lat", yaw: 180, at: [0.4, 0.33], zoom: 6 },
  { name: "macro-delt", yaw: 60, at: [0.5, 0.24], zoom: 6 },
];
const SETS = {
  macro: MACRO,
  wired: WIRED,
  bones: BONES,
  views: VIEWS,
  close: [...CLOSE, ...SIDE_CLOSE],
  poses: POSES,
  poseclose: POSE_CLOSE,
  fat: FAT,
  all: [...VIEWS, ...CLOSE, ...SIDE_CLOSE, ...POSES, ...POSE_CLOSE, ...FAT, ...BONES],
};
const only = process.env.ONLY?.split(",");
const shots = SETS[set]?.filter((s) => !only || only.includes(s.name));
if (!shots) throw new Error(`unknown set ${set}`);

// In the page: pointer events on the figure's box.
const drive = async ({ yaw, at, zoom }) => {
  const box = document.querySelector('[aria-label="Cơ thể 3D"] [role="img"]');
  const r = box.getBoundingClientRect();
  const fire = (type, id, x, y) =>
    box.dispatchEvent(
      new PointerEvent(type, {
        pointerId: id,
        pointerType: "touch",
        isPrimary: id === 11,
        clientX: r.left + x,
        clientY: r.top + y,
        bubbles: true,
        button: 0,
        buttons: type === "pointerup" ? 0 : 1,
      }),
    );
  const tick = () => new Promise((done) => requestAnimationFrame(() => done()));
  if (yaw) {
    const total = (yaw * Math.PI) / 180 / 0.012; // body3dScene.ts RAD_PER_PX
    const y = r.height * 0.5;
    fire("pointerdown", 11, 40, y);
    const steps = Math.ceil(Math.abs(total) / 12);
    for (let i = 1; i <= steps; i++) {
      fire("pointermove", 11, 40 + (total * i) / steps, y);
      if (i % 4 === 0) await tick();
    }
    await new Promise((done) => setTimeout(done, 120)); // a slow release: no glide
    fire("pointerup", 11, 40 + total, y);
    await tick();
  }
  if (zoom && zoom > 1) {
    const [cx, cy] = [at[0] * r.width, at[1] * r.height];
    const from = 20;
    fire("pointerdown", 11, cx - from, cy);
    fire("pointerdown", 12, cx + from, cy);
    for (let i = 1; i <= 16; i++) {
      const s = from * (1 + ((zoom - 1) * i) / 16);
      fire("pointermove", 11, cx - s, cy);
      fire("pointermove", 12, cx + s, cy);
      if (i % 4 === 0) await tick();
    }
    fire("pointerup", 11, cx - from * zoom, cy);
    fire("pointerup", 12, cx + from * zoom, cy);
    // The pinch keeps the point under the fingers where it was: bring it to the middle of the box.
    const dy = r.height * 0.5 - cy;
    const dx = 0; // sideways is a turn, not a pan
    await tick();
    fire("pointerdown", 13, r.width * 0.5, cy);
    for (let i = 1; i <= 10; i++) fire("pointermove", 13, r.width * 0.5 + dx, cy + (dy * i) / 10);
    await new Promise((done) => setTimeout(done, 120));
    fire("pointerup", 13, r.width * 0.5 + dx, cy + dy);
    await tick();
  }
};

const browser = await webkit.launch();
const errors = [];
for (const scheme of schemes) {
  for (const shot of shots) {
    // A page per shot: every view starts from the same front, whole-body framing.
    const ctx = await browser.newContext({
      viewport: { width: 440, height: 956 },
      deviceScaleFactor: Number(process.env.DPR ?? 2),
      isMobile: true,
      hasTouch: true,
      colorScheme: scheme,
      reducedMotion: "reduce",
      ignoreHTTPSErrors: true,
      locale: "vi-VN",
      timezoneId: "Asia/Ho_Chi_Minh",
    });
    await ctx.addCookies([{ name: "forge_session", value: TOKEN, url: BASE }]);
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(`${shot.name}: ${e.message}`));
    await page.goto(`${BASE}/inbody`);
    const card = page.getByRole("region", { name: "Cơ thể 3D" });
    await card.getByText("CC BY 4.0").waitFor({ timeout: 120000 });
    await page.waitForTimeout(500);
    if (shot.mode) await card.getByRole("button", { name: shot.mode, exact: true }).click();
    if (shot.pose) {
      await card.getByRole("button", { name: shot.pose, exact: true }).click();
      await page.waitForTimeout(1500);
    }
    await page.evaluate(drive, {
      yaw: shot.yaw ?? 0,
      at: shot.at ?? [0.5, 0.5],
      zoom: shot.zoom ?? 1,
    });
    await page.waitForTimeout(400);
    if (shot.chip) {
      await card.getByRole("button", { name: shot.chip, exact: true }).click();
      await page.waitForTimeout(500);
    }
    if (shot.tap) {
      const r = await card.getByRole("img").first().boundingBox();
      await page.touchscreen.tap(r.x + shot.tap[0] * r.width, r.y + shot.tap[1] * r.height);
      await page.waitForTimeout(600);
    }
    const file = `${OUT}/${scheme}-${shot.name}.png`;
    await (shot.whole ? card : card.getByRole("img").first()).screenshot({ path: file });
    console.log(file);
    await ctx.close();
  }
}
await browser.close();
if (errors.length) console.log("PAGE ERRORS\n" + errors.join("\n"));
