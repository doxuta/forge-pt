import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

/** The stylesheet's rules, comments stripped: [selector list, declarations]. */
const rules = [
  ...readFileSync(`${import.meta.dirname}/../src/styles.css`, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .matchAll(/([^{}]+)\{([^{}]*)\}/g),
].map(([, sel = "", body = ""]) => ({ sels: sel.split(",").map((s) => s.trim()), body }));

it("keeps a swipe past the page's end inside the page", () => {
  // Passed to the window, the swipe held the page still until iOS's bounce settled.
  const page = rules.filter((r) => r.sels.includes(".k-page"));
  expect(page.some((r) => /overscroll-behavior-y:\s*contain/.test(r.body))).toBe(true);
});

it("sizes the app to the screen that shows, so a full scroll reaches the last card", () => {
  // 100vh is taller than the visible screen on iPhone; the page's foot sat under the tab bar.
  const app = rules.filter((r) => r.sels.includes(".k-app"));
  expect(app.some((r) => /min-height:\s*100dvh/.test(r.body))).toBe(true);
});

it("never locks the window's own scrolling", () => {
  // overflow: hidden on html/body froze the page's scrolling on iOS.
  const root = rules.filter((r) => r.sels.some((s) => /^(html|body|:root)$/.test(s)));
  expect(root.length).toBeGreaterThan(0);
  for (const r of root) expect(r.body).not.toMatch(/overflow/);
});
