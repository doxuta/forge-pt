import { onlineManager } from "@tanstack/react-query";
import { fireEvent, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { mockFetch, renderAt } from "./utils.tsx";

it("redirects / to /dang-nhap when /api/me answers 401", async () => {
  mockFetch({ "/api/me": [401, { error: "unauthorized" }] });
  renderAt("/");
  expect(await screen.findByRole("heading", { name: "Đăng nhập Forge" })).toBeInTheDocument();
});

it("shows the invalid message for an expired invite", async () => {
  mockFetch({ "/api/invites/abc": [200, { status: "expired" }] });
  renderAt("/moi/abc");
  expect(await screen.findByText("Lời mời không hợp lệ hoặc đã hết hạn.")).toBeInTheDocument();
});

it("shows the medical disclaimer on the login screen", async () => {
  mockFetch({ "/api/me": [401, {}] });
  renderAt("/dang-nhap");
  expect(
    await screen.findByText("Forge hỗ trợ tập luyện & dinh dưỡng, không thay thế tư vấn y tế."),
  ).toBeInTheDocument();
});

it("stays on / with the cached user when /api/me is unreachable", async () => {
  const user = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(user));
  const fetchMock = mockFetch({}); // every request rejects: offline
  renderAt("/");
  expect(await screen.findByRole("heading", { name: "Hôm nay" })).toBeInTheDocument();
  expect(screen.getByText("Chưa có buổi tập. Phần 1 sẽ thêm giáo án.")).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Đăng nhập Forge" })).not.toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalled();
});

it("does not pause the /api/me check while the browser reports offline", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify({ id: "u1", displayName: "Tài" }));
  mockFetch({});
  onlineManager.setOnline(false);
  renderAt("/");
  expect(await screen.findByRole("heading", { name: "Hôm nay" })).toBeInTheDocument();
});

it("falls back to the login screen when offline with nothing cached", async () => {
  mockFetch({});
  renderAt("/");
  expect(await screen.findByRole("heading", { name: "Đăng nhập Forge" })).toBeInTheDocument();
});

it("logs out: calls the API, drops the cached user and shows the login screen", async () => {
  const user = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(user));
  const fetchMock = mockFetch({
    "/api/me": [200, { user }],
    "/api/auth/logout": [204, null],
  });
  renderAt("/");
  fireEvent.click(await screen.findByRole("button", { name: "Đăng xuất" }));
  expect(await screen.findByRole("heading", { name: "Đăng nhập Forge" })).toBeInTheDocument();
  expect(localStorage.getItem(ME_STORAGE_KEY)).toBeNull();
  expect(fetchMock.mock.calls.some(([url]) => String(url) === "/api/auth/logout")).toBe(true);
});

it("logs out locally even when the logout request fails offline", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify({ id: "u1", displayName: "Tài" }));
  mockFetch({}); // every request rejects: offline
  renderAt("/");
  fireEvent.click(await screen.findByRole("button", { name: "Đăng xuất" }));
  expect(await screen.findByRole("heading", { name: "Đăng nhập Forge" })).toBeInTheDocument();
  expect(localStorage.getItem(ME_STORAGE_KEY)).toBeNull();
});
