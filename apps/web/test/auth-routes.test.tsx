import { onlineManager } from "@tanstack/react-query";
import { cleanup, fireEvent, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { LOGOUT_PENDING_KEY, ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { mockFetch, renderAt } from "./utils.tsx";

// The passkey ceremony needs a real authenticator; the HTTP calls around it stay real.
vi.mock("@simplewebauthn/browser", () => ({
  startAuthentication: vi.fn(async () => ({})),
  startRegistration: vi.fn(async () => ({})),
}));

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };

const loggedCalls = (fetchMock: ReturnType<typeof mockFetch>) =>
  fetchMock.mock.calls.filter(([url]) => String(url) === "/api/auth/logout").length;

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

it("finishes an offline logout before trusting the server again", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  mockFetch({}); // offline
  renderAt("/");
  fireEvent.click(await screen.findByRole("button", { name: "Đăng xuất" }));
  expect(await screen.findByRole("heading", { name: "Đăng nhập Forge" })).toBeInTheDocument();
  expect(localStorage.getItem(LOGOUT_PENDING_KEY)).toBe("1");
  cleanup();

  // Back online: the old session is still valid on the server, but must not log the user back in.
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/auth/logout": [204, null],
  });
  renderAt("/");
  expect(await screen.findByRole("heading", { name: "Đăng nhập Forge" })).toBeInTheDocument();
  expect(loggedCalls(fetchMock)).toBe(1);
  expect(localStorage.getItem(LOGOUT_PENDING_KEY)).toBeNull();
  expect(localStorage.getItem(ME_STORAGE_KEY)).toBeNull();
});

it("stays logged out while a pending logout still cannot be sent", async () => {
  localStorage.setItem(LOGOUT_PENDING_KEY, "1");
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  mockFetch({ "/api/me": [200, { user: OWNER }] }); // logout POST rejects
  renderAt("/");
  expect(await screen.findByRole("heading", { name: "Đăng nhập Forge" })).toBeInTheDocument();
  expect(localStorage.getItem(LOGOUT_PENDING_KEY)).toBe("1");
});

it("a successful passkey login supersedes a pending logout", async () => {
  localStorage.setItem(LOGOUT_PENDING_KEY, "1");
  const fetchMock = mockFetch({
    "/api/auth/login/options": [200, { challengeId: "c1", options: {} }],
    "/api/auth/login/verify": [200, { user: OWNER }],
    "/api/me": [200, { user: OWNER }],
  });
  renderAt("/dang-nhap");
  fireEvent.click(await screen.findByRole("button", { name: "Đăng nhập bằng passkey" }));
  expect(await screen.findByRole("heading", { name: "Hôm nay" })).toBeInTheDocument();
  expect(localStorage.getItem(LOGOUT_PENDING_KEY)).toBeNull();
  expect(loggedCalls(fetchMock)).toBe(0);
});

it("a successful passkey registration supersedes a pending logout", async () => {
  localStorage.setItem(LOGOUT_PENDING_KEY, "1");
  const fetchMock = mockFetch({
    "/api/invites/abc": [200, { status: "valid" }],
    "/api/auth/register/options": [200, { challengeId: "c1", options: {} }],
    "/api/auth/register/verify": [200, { user: OWNER }],
    "/api/me": [200, { user: OWNER }],
  });
  renderAt("/moi/abc");
  fireEvent.change(await screen.findByRole("textbox"), { target: { value: "Tài" } });
  fireEvent.click(screen.getByRole("button", { name: "Tạo passkey và bắt đầu" }));
  expect(await screen.findByRole("heading", { name: "Hôm nay" })).toBeInTheDocument();
  expect(localStorage.getItem(LOGOUT_PENDING_KEY)).toBeNull();
  expect(loggedCalls(fetchMock)).toBe(0);
});

it("links to the gym test page from Hôm nay and from the login screen", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  mockFetch({});
  renderAt("/");
  expect(await screen.findByRole("link", { name: "Thử đồng hồ nghỉ" })).toHaveAttribute(
    "href",
    "/thu-nghiem",
  );
  cleanup();
  mockFetch({ "/api/me": [401, {}] });
  renderAt("/dang-nhap");
  expect(await screen.findByRole("link", { name: "Thử đồng hồ nghỉ" })).toBeInTheDocument();
});

it("logs out locally even when the logout request fails offline", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify({ id: "u1", displayName: "Tài" }));
  mockFetch({}); // every request rejects: offline
  renderAt("/");
  fireEvent.click(await screen.findByRole("button", { name: "Đăng xuất" }));
  expect(await screen.findByRole("heading", { name: "Đăng nhập Forge" })).toBeInTheDocument();
  expect(localStorage.getItem(ME_STORAGE_KEY)).toBeNull();
});
