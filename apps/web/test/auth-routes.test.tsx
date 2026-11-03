import { onlineManager, QueryClient } from "@tanstack/react-query";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, failureText } from "../src/lib/api.ts";
import { LOGOUT_PENDING_KEY, ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { setLangForTest } from "../src/lib/i18n.ts";
import { dayLabel } from "../src/lib/today.ts";
import { mockFetch, renderAt } from "./utils.tsx";

// The passkey ceremony needs a real authenticator; the HTTP calls around it stay real.
vi.mock("@simplewebauthn/browser", () => ({
  startAuthentication: vi.fn(async () => ({})),
  startRegistration: vi.fn(async () => ({})),
}));

/** Đăng xuất asks first: the row, then the red button of the action sheet. */
async function confirmLogout() {
  fireEvent.click(await screen.findByRole("button", { name: "Đăng xuất" }));
  const ask = await screen.findByRole("dialog", { name: "Đăng xuất" });
  fireEvent.click(within(ask).getByRole("button", { name: "Đăng xuất" }));
}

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
  expect(
    await screen.findByText("Chưa có kế hoạch buổi tiếp theo. Cần mạng để tải."),
  ).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Đăng nhập Forge" })).not.toBeInTheDocument();
  expect(fetchMock).toHaveBeenCalled();
});

// A fetch that never settles: the Mac asleep behind Funnel, or a weak gym signal.
const hangFetch = () => {
  const fetchMock = vi.fn(() => new Promise<Response>(() => {}));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

it("renders Hôm nay from the cached user at once while /api/me hangs", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  const fetchMock = hangFetch();
  renderAt("/");
  // Well under the 5 s request timeout: nothing waits for the network.
  expect(
    await screen.findByRole("heading", { name: "Hôm nay" }, { timeout: 500 }),
  ).toBeInTheDocument();
  // The background revalidation is still under way.
  expect(fetchMock).toHaveBeenCalledWith("/api/me", expect.anything());
});

it("logs out to the login screen when the background revalidation answers 401", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  mockFetch({ "/api/me": [401, { error: "unauthorized" }] });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(["sessions", "next"], {
    slotKey: "upper_a",
    plan: {
      templateKey: "ul4",
      slotKey: "upper_a",
      nameVi: "Thân trên A",
      exercises: [],
      estimatedMinutes: 45,
      deload: false,
      reasons: [],
    },
    savedAt: null,
  });
  renderAt("/", queryClient);
  expect(await screen.findByRole("heading", { name: "Đăng nhập Forge" })).toBeInTheDocument();
  expect(localStorage.getItem(ME_STORAGE_KEY)).toBeNull();
  // The previous session's cached data must not survive into the next login.
  expect(queryClient.getQueryData(["sessions", "next"])).toBeUndefined();
});

it("does not retry /api/me when a pending logout ends in 401", async () => {
  localStorage.setItem(LOGOUT_PENDING_KEY, "1");
  const fetchMock = mockFetch({ "/api/auth/logout": [500, {}] });
  renderAt("/");
  expect(await screen.findByRole("heading", { name: "Đăng nhập Forge" })).toBeInTheDocument();
  expect(loggedCalls(fetchMock)).toBe(1);
  expect(fetchMock.mock.calls.filter(([url]) => String(url) === "/api/me")).toHaveLength(0);
});

it("ignores the cached user while a logout is pending", async () => {
  localStorage.setItem(LOGOUT_PENDING_KEY, "1");
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  hangFetch();
  renderAt("/");
  // The guard waits on the logout POST instead of rendering the cached user.
  expect(await screen.findByRole("status", {}, { timeout: 2000 })).toHaveTextContent("Đang tải…");
  expect(screen.queryByRole("heading", { name: "Hôm nay" })).not.toBeInTheDocument();
});

it("shows a loading state while /api/me is slow and nothing is cached", async () => {
  hangFetch();
  renderAt("/");
  expect(await screen.findByRole("status", {}, { timeout: 2000 })).toHaveTextContent("Đang tải…");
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
  renderAt("/cai-dat");
  await confirmLogout();
  expect(await screen.findByRole("heading", { name: "Đăng nhập Forge" })).toBeInTheDocument();
  expect(localStorage.getItem(ME_STORAGE_KEY)).toBeNull();
  expect(fetchMock.mock.calls.some(([url]) => String(url) === "/api/auth/logout")).toBe(true);
});

it("finishes an offline logout before trusting the server again", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  mockFetch({}); // offline
  renderAt("/cai-dat");
  await confirmLogout();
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
  fireEvent.change(await screen.findByRole("textbox", { name: "Tên hiển thị" }), {
    target: { value: "Tài" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Tạo passkey và bắt đầu" }));
  expect(await screen.findByRole("heading", { name: "Hôm nay" })).toBeInTheDocument();
  expect(localStorage.getItem(LOGOUT_PENDING_KEY)).toBeNull();
  expect(loggedCalls(fetchMock)).toBe(0);
});

it("links to the gym test page from Cài đặt only, not from the login screen", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  mockFetch({});
  renderAt("/cai-dat");
  expect(await screen.findByRole("link", { name: "Đồng hồ nghỉ" })).toHaveAttribute(
    "href",
    "/thu-nghiem",
  );
  cleanup();
  mockFetch({ "/api/me": [401, {}] });
  renderAt("/dang-nhap");
  expect(await screen.findByRole("heading", { name: "Đăng nhập Forge" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Đồng hồ nghỉ" })).not.toBeInTheDocument();
});

it("logs out locally even when the logout request fails offline", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify({ id: "u1", displayName: "Tài" }));
  mockFetch({}); // every request rejects: offline
  renderAt("/cai-dat");
  await confirmLogout();
  expect(await screen.findByRole("heading", { name: "Đăng nhập Forge" })).toBeInTheDocument();
  expect(localStorage.getItem(ME_STORAGE_KEY)).toBeNull();
});

it("shows a Vietnamese not-found page with a way back to Hôm nay", async () => {
  mockFetch({});
  renderAt("/khong-co");
  expect(await screen.findByRole("heading", { name: "Không tìm thấy trang" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Về màn Hôm nay" })).toHaveAttribute("href", "/");
});

it("offers Thử lại when a page fails to load, and retrying recovers", async () => {
  mockFetch({ "/api/invites/abc": [500, { error: "internal" }] });
  renderAt("/moi/abc");
  expect(await screen.findByRole("heading", { name: "Có lỗi xảy ra" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Về màn Hôm nay" })).toHaveAttribute("href", "/");

  mockFetch({ "/api/invites/abc": [200, { status: "valid" }] });
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  expect(await screen.findByRole("textbox", { name: "Tên hiển thị" })).toBeInTheDocument();
});

it("a /api/me answer that lands after Đăng xuất does not restore the cached user", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  let releaseMe!: () => void;
  const meHeld = new Promise<void>((r) => {
    releaseMe = r;
  });
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const path = new URL(String(input), "http://localhost").pathname;
    if (path === "/api/me") {
      await meHeld;
      return new Response(JSON.stringify({ user: OWNER }), { status: 200 });
    }
    return new Response(null, { status: 204 }); // logout
  });
  vi.stubGlobal("fetch", fetchMock);
  renderAt("/cai-dat");
  await confirmLogout();
  expect(await screen.findByRole("heading", { name: "Đăng nhập Forge" })).toBeInTheDocument();
  releaseMe();
  await vi.waitFor(() =>
    expect(fetchMock.mock.results.every((r) => r.type === "return")).toBe(true),
  );
  await Promise.all(fetchMock.mock.results.map((r) => r.value));
  await new Promise((r) => setTimeout(r, 0));
  expect(localStorage.getItem(ME_STORAGE_KEY)).toBeNull();
});

it("asks before logging out, and Huỷ keeps the user signed in", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/auth/logout": [204, null],
  });
  renderAt("/cai-dat");
  // One tap on the row only opens the question.
  fireEvent.click(await screen.findByRole("button", { name: "Đăng xuất" }));
  const ask = await screen.findByRole("dialog", { name: "Đăng xuất" });
  expect(fetchMock.mock.calls.some(([url]) => String(url) === "/api/auth/logout")).toBe(false);
  fireEvent.click(within(ask).getByRole("button", { name: "Huỷ" }));
  expect(screen.queryByRole("dialog", { name: "Đăng xuất" })).toBeNull();
  expect(localStorage.getItem(ME_STORAGE_KEY)).not.toBeNull();
  expect(fetchMock.mock.calls.some(([url]) => String(url) === "/api/auth/logout")).toBe(false);
});

// Letters only Vietnamese spelling uses: none may be left on a screen in English.
const VI_MARKS = /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;

/** Every word on the page, the accessible names and placeholders included. */
const pageWords = () =>
  [
    document.body.textContent,
    ...[...document.querySelectorAll("[aria-label], [placeholder]")].flatMap((el) => [
      el.getAttribute("aria-label") ?? "",
      el.getAttribute("placeholder") ?? "",
    ]),
  ].join(" ");

describe("in English", () => {
  beforeEach(() => setLangForTest("en"));
  afterEach(() => setLangForTest("vi"));

  it("words the login screen in English", async () => {
    mockFetch({ "/api/me": [401, {}] });
    renderAt("/dang-nhap");
    expect(await screen.findByRole("heading", { name: "Sign in to Forge" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in with passkey" })).toBeInTheDocument();
    expect(
      screen.getByText("Forge supports training and nutrition. It doesn't replace medical advice."),
    ).toBeInTheDocument();
    expect(pageWords()).not.toMatch(VI_MARKS);
  });

  it("words the invite screen and its error in English", async () => {
    mockFetch({ "/api/invites/abc": [200, { status: "valid" }] });
    renderAt("/moi/abc");
    expect(
      await screen.findByRole("heading", { name: "You're invited to Forge" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Display name" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create passkey and start" })).toBeInTheDocument();
    expect(pageWords()).not.toMatch(VI_MARKS);
    cleanup();

    mockFetch({ "/api/invites/abc": [200, { status: "expired" }] });
    renderAt("/moi/abc");
    expect(await screen.findByText("This invite isn't valid or has expired.")).toBeInTheDocument();
    expect(pageWords()).not.toMatch(VI_MARKS);
  });

  it("words the not-found page in English", async () => {
    mockFetch({});
    renderAt("/khong-co");
    expect(await screen.findByRole("heading", { name: "Page not found" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to Today" })).toHaveAttribute("href", "/");
    expect(pageWords()).not.toMatch(VI_MARKS);
  });

  it("words a failed request and the date line in English", () => {
    const failed = "Couldn't save.";
    expect(failureText(new TypeError("offline"), failed)).toBe(
      "Couldn't save. Check your connection and try again.",
    );
    expect(failureText(new ApiError(422, "invalid"), failed)).toBe(
      "Couldn't save. Something doesn't look right. Check it and try again.",
    );
    expect(failureText(new ApiError(500, "internal"), failed)).toBe(
      "Couldn't save. The server is having trouble. Try again later.",
    );
    expect(failureText(new ApiError(403, "blocked"), failed)).toBe(
      "Forge is for people 18 and over.",
    );
    // Vietnam time: 17:30 UTC on 1 November is already Monday 2 November there.
    expect(dayLabel(new Date("2026-11-01T17:30:00Z"))).toBe("Monday, November 2");
  });
});
