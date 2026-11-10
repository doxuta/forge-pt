import { readFileSync } from "node:fs";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { setLangForTest } from "../src/lib/i18n.ts";
import { mockFetch, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };
const TABS: [label: string, href: string][] = [
  ["Hôm nay", "/"],
  ["Tuần", "/tuan-nay"],
  ["Tiến độ", "/tien-do"],
  ["InBody", "/inbody"],
];

function signIn() {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  // Only the login check answers; every screen copes with the rest failing.
  mockFetch({ "/api/me": [200, { user: OWNER }] });
}

const tabBar = () => screen.findByRole("navigation", { name: "Các màn chính" });

it("shows the four tabs on each main screen and marks only the current one", async () => {
  signIn();
  for (const [current, path] of TABS) {
    const { unmount } = renderAt(path);
    const links = within(await tabBar()).getAllByRole("link");
    expect(links.map((a) => [a.textContent, a.getAttribute("href")])).toEqual(TABS);
    for (const a of links) {
      // The label is the link's whole accessible name: the icon is hidden from screen readers.
      expect(a).toHaveAccessibleName(a.textContent ?? "");
      if (a.textContent === current) expect(a).toHaveAttribute("aria-current", "page");
      else expect(a).not.toHaveAttribute("aria-current");
      // The neutral pill follows the same tab as aria-current.
      expect(a.classList.contains("bg-fill-3")).toBe(a.textContent === current);
    }
    unmount();
  }
});

it("moves between the main screens from the tab bar", async () => {
  signIn();
  const { router } = renderAt("/");
  fireEvent.click(within(await tabBar()).getByRole("link", { name: "Tiến độ" }));
  expect(await screen.findByRole("heading", { level: 1, name: "Tiến độ" })).toBeInTheDocument();
  expect(router.state.location.pathname).toBe("/tien-do");
  const nav = await tabBar();
  expect(within(nav).getByRole("link", { name: "Tiến độ" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(within(nav).getByRole("link", { name: "Hôm nay" })).not.toHaveAttribute("aria-current");
});

it("puts a still scroll edge under the bar, so titles never read through the glass", async () => {
  signIn();
  const { unmount } = renderAt("/");
  const nav = await tabBar();
  const fade = document.querySelector("[data-tabbar-fade]") as HTMLElement;
  // Under the bar (z-20 against z-30), decorative, and never in the way of a tap.
  expect(fade).toHaveAttribute("aria-hidden", "true");
  expect(fade).toHaveClass("tabbar-fade", "pointer-events-none", "fixed", "bottom-0", "z-20");
  expect(nav).toHaveClass("z-30");
  expect(fade.compareDocumentPosition(nav) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  unmount();
  // The page colour fading out by a mask: no backdrop filter, which would run at every frame of a
  // scroll, and it reaches 36px above the bar, the room TabPage leaves under the last card.
  const css = readFileSync(`${import.meta.dirname}/../src/styles.css`, "utf8").replace(
    /\/\*[\s\S]*?\*\//g,
    "",
  );
  const rule = /\.tabbar-fade\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  expect(rule).toMatch(/height:\s*calc\(var\(--tabbar-space\) \+ 36px\)/);
  expect(rule).toMatch(/-webkit-mask-image:\s*linear-gradient\(to top/);
  expect(rule).not.toMatch(/backdrop-filter/);
});

it("leaves the tab bar off Cài đặt, the workout screen, the rest-timer test page and login", async () => {
  signIn();
  const settings = renderAt("/cai-dat");
  expect(await screen.findByRole("heading", { level: 1, name: "Cài đặt" })).toBeInTheDocument();
  expect(screen.queryByRole("navigation")).toBeNull();
  expect(document.querySelector("[data-tabbar-fade]")).toBeNull();
  settings.unmount();

  const tap = renderAt(`/tap/${crypto.randomUUID()}`);
  expect(
    await screen.findByRole("heading", { name: "Không có buổi đang tập" }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("navigation")).toBeNull();
  tap.unmount();

  const test = renderAt("/thu-nghiem");
  expect(await screen.findByRole("heading", { name: "Đồng hồ nghỉ" })).toBeInTheDocument();
  expect(screen.queryByRole("navigation")).toBeNull();
  test.unmount();

  localStorage.clear();
  mockFetch({ "/api/me": [401, {}] });
  renderAt("/dang-nhap");
  expect(await screen.findByRole("heading", { name: "Đăng nhập Forge" })).toBeInTheDocument();
  expect(screen.queryByRole("navigation")).toBeNull();
});

it("leaves the tab bar off onboarding", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "0");
  mockFetch({ "/api/me": [200, { user: OWNER }] });
  const { router } = renderAt("/");
  await waitFor(() => expect(router.state.location.pathname).toBe("/bat-dau/an-toan"));
  expect(await screen.findByRole("textbox", { name: "Bạn bao nhiêu tuổi?" })).toBeInTheDocument();
  expect(screen.queryByRole("navigation")).toBeNull();
});

it("keeps the last content clear of the tab bar on every main screen", async () => {
  signIn();
  for (const [, path] of TABS) {
    const { container, unmount } = renderAt(path);
    await tabBar();
    // Konsta's Page is the scroller: its last child is the spacer as tall as the bar.
    const page = container.querySelector(".k-page");
    expect(page?.lastElementChild?.className).toContain("--tabbar-space");
    unmount();
  }
});

it("names the tabs, the gear and the bar in English when English is on", async () => {
  setLangForTest("en");
  try {
    signIn();
    renderAt("/tien-do");
    const nav = await screen.findByRole("navigation", { name: "Main screens" });
    expect(
      within(nav)
        .getAllByRole("link")
        .map((a) => a.textContent),
    ).toEqual(["Today", "Week", "Progress", "InBody"]);
    expect(within(nav).getByRole("link", { name: "Progress" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute("href", "/cai-dat");
  } finally {
    setLangForTest("vi");
  }
});
