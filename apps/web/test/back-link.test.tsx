import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { mockFetch, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };

function signIn(hasProfile = true) {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", hasProfile ? "1" : "0");
  // Only the login check answers; every screen copes with the rest failing.
  mockFetch({ "/api/me": [200, { user: OWNER }] });
}

// The top bar's back button, found by its marker: onboarding's StepNav and the workout sheets
// have buttons of their own named "Quay lại".
const backLinks = () => document.querySelectorAll("[data-back]");
const h1 = (name: string) => screen.findByRole("heading", { level: 1, name });

// Pushed screens only: the four root tabs have none (iOS puts no back on a tab's root).
const WITH_BACK: [path: string, title: string][] = [
  ["/thu-vien?chuDe=dinh-duong", "Dinh dưỡng"],
  ["/cai-dat", "Cài đặt"],
  ["/cai-dat#ke-hoach", "Kế hoạch “nếu… thì…”"],
  ["/cai-dat#ho-so", "Hồ sơ"],
  ["/thu-nghiem", "Đồng hồ nghỉ"],
  ["/bai-tap", "Kho bài tập"],
  ["/bai-tap?bai=front-plank", "Plank cẳng tay"],
];

it("puts a 44 pt glass back button at the left of the navbar on pushed screens only", async () => {
  signIn();
  for (const [path, title] of WITH_BACK) {
    const { unmount } = renderAt(path);
    await h1(title);
    expect(backLinks()).toHaveLength(1);
    const back = backLinks()[0] as HTMLElement;
    expect(back.closest(".k-navbar")).not.toBeNull();
    // A native button, read out as one (Konsta's own role="link" is dropped).
    expect(screen.getByRole("button", { name: "Quay lại" })).toBe(back);
    expect(back.tagName).toBe("BUTTON");
    expect(back).toHaveAttribute("type", "button");
    // 44 × 44, glyph only: the name is in aria-label, never a visible "Quay lại".
    expect(back).toHaveClass("size-11", "glass");
    expect(back).toHaveTextContent("");
    unmount();
  }
  for (const [path, title] of [
    ["/tuan-nay", "Tuần này"],
    ["/tien-do", "Tiến độ"],
    ["/inbody", "InBody"],
  ] as const) {
    const { unmount } = renderAt(path);
    await h1(title);
    expect(backLinks()).toHaveLength(0);
    unmount();
  }
});

it("leaves the back link off Hôm nay, the workout screen, onboarding, login and invites", async () => {
  signIn();
  const home = renderAt("/");
  await h1("Hôm nay");
  expect(backLinks()).toHaveLength(0);
  home.unmount();

  const tap = renderAt(`/tap/${crypto.randomUUID()}`);
  await h1("Không có buổi đang tập");
  expect(backLinks()).toHaveLength(0);
  tap.unmount();

  signIn(false);
  const onboard = renderAt("/bat-dau/an-toan");
  await h1("An toàn trước khi tập");
  expect(backLinks()).toHaveLength(0);
  onboard.unmount();

  localStorage.clear();
  mockFetch({ "/api/me": [401, {}], "/api/invites/abc": [200, { status: "valid" }] });
  const login = renderAt("/dang-nhap");
  await h1("Đăng nhập Forge");
  expect(backLinks()).toHaveLength(0);
  login.unmount();

  renderAt("/moi/abc");
  await h1("Bạn được mời dùng Forge");
  expect(backLinks()).toHaveLength(0);
});

it("goes back to Hôm nay after opening Cài đặt from the gear in the top bar", async () => {
  signIn();
  const { router } = renderAt("/");
  await h1("Hôm nay");
  fireEvent.click(screen.getByRole("link", { name: "Cài đặt" }));
  await h1("Cài đặt");
  fireEvent.click(screen.getByRole("button", { name: "Quay lại" }));
  expect(await h1("Hôm nay")).toBeInTheDocument();
  expect(router.state.location.pathname).toBe("/");
  // A real step back, not a new entry on top: there is nothing further back now.
  expect(router.history.canGoBack()).toBe(false);
});

it("goes back to the screen it was opened from, not always Hôm nay", async () => {
  signIn();
  const { router } = renderAt("/tien-do");
  await h1("Tiến độ");
  await act(() => router.navigate({ to: "/thu-nghiem" }));
  await h1("Đồng hồ nghỉ");
  fireEvent.click(screen.getByRole("button", { name: "Quay lại" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/tien-do"));
});

it("lands on Hôm nay from a screen opened straight from its URL", async () => {
  signIn();
  for (const [path, title] of [
    ["/cai-dat", "Cài đặt"],
    ["/cai-dat#ke-hoach", "Kế hoạch “nếu… thì…”"],
  ] as const) {
    const { router, unmount } = renderAt(path);
    await h1(title);
    fireEvent.click(screen.getByRole("button", { name: "Quay lại" }));
    expect(await h1("Hôm nay")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/");
    unmount();
  }
});

it("takes one tap back to Hôm nay after Cài đặt#ke-hoach", async () => {
  signIn();
  const { router } = renderAt("/");
  await h1("Hôm nay");
  await act(() => router.navigate({ to: "/cai-dat", hash: "ke-hoach" }));
  await h1("Kế hoạch “nếu… thì…”");
  // Cài đặt is pushed, so it has no tab bar to stack a second entry from.
  expect(screen.queryByRole("navigation", { name: "Các màn chính" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Quay lại" }));
  expect(await h1("Hôm nay")).toBeInTheDocument();
  expect(router.state.location.pathname).toBe("/");
  expect(router.history.canGoBack()).toBe(false);
});

it("opens a Cài đặt row as its own page, and Quay lại goes back to the list", async () => {
  signIn();
  const { router } = renderAt("/cai-dat");
  await h1("Cài đặt");
  fireEvent.click(await screen.findByRole("link", { name: /^Lịch tập/ }));
  await h1("Lịch tập");
  expect(router.state.location.hash).toBe("lich-tap");
  fireEvent.click(screen.getByRole("button", { name: "Quay lại" }));
  expect(await h1("Cài đặt")).toBeInTheDocument();
  expect(router.state.location.hash).toBe("");
});
