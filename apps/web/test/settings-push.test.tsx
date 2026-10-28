import { explainTopic } from "@forge/content";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { keyBytes, refreshPush } from "../src/lib/push.ts";
import { bodiesOf, calledPaths, mockFetch, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };
const PROFILE = {
  userId: "u1",
  goal: "gain",
  ratePctPerWeek: 0.25,
  daysPerWeek: 4,
  minutesPerSession: 60,
  preferredTime: null,
  gymHasAc: false,
};

// A P-256 public key is 65 bytes starting with 4; these bytes encode to base64 "+" and "/".
const KEY_BYTES = Uint8Array.from({ length: 65 }, (_, i) => (i === 0 ? 4 : 0xfb + (i % 5)));
const KEY = btoa(String.fromCharCode(...KEY_BYTES))
  .replace(/\+/g, "-")
  .replace(/\//g, "_")
  .replace(/=+$/, "");
const ENDPOINT = "https://web.push.apple.com/abc";
const SUB_JSON = {
  endpoint: ENDPOINT,
  expirationTime: null,
  keys: { p256dh: "B".repeat(87), auth: "A".repeat(22) },
};
const TOPICS = [
  "edu.reminder.weigh_in",
  "edu.reminder.training_day",
  "edu.reminder.weekly_checkin",
  "edu.reminder.budget",
  "edu.reminder.ios_install",
];
const ON_TEXT = "Đang bật: nhắc cân buổi sáng, nhắc ngày tập, nhắc check-in thứ Hai.";

afterEach(() => {
  delete (navigator as { serviceWorker?: unknown }).serviceWorker;
});

function signIn() {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
}

type Reply = [number, unknown];
function mockSettings(extra: Record<string, Reply | ((init?: RequestInit) => Reply)> = {}) {
  return mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: PROFILE }],
    "/api/equipment": [200, { equipmentIds: ["barbell"] }],
    "/api/plans": [200, { action: null, coping: null }],
    "/api/push/key": [200, { publicKey: KEY }],
    ...extra,
  });
}

/** A browser subscription as iOS hands it out: `toJSON()` always carries expirationTime null. */
function makeSub(key: Uint8Array | null) {
  return {
    endpoint: ENDPOINT,
    options: { applicationServerKey: key ? key.slice().buffer : null },
    toJSON: () => SUB_JSON,
    unsubscribe: vi.fn(async () => true),
  };
}
type Sub = ReturnType<typeof makeSub>;

function regWith(sub: Sub | null) {
  return {
    pushManager: {
      getSubscription: vi.fn(async () => sub),
      subscribe: vi.fn(async (o: { applicationServerKey: Uint8Array }) =>
        makeSub(o.applicationServerKey),
      ),
    },
  };
}
const asReg = (r: ReturnType<typeof regWith>) => r as unknown as ServiceWorkerRegistration;

/** An installed-PWA-like window: PushManager, Notification and a ready service worker. */
function fakePush(permission: NotificationPermission = "default", sub: Sub | null = null) {
  const reg = regWith(sub);
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("Notification", { permission });
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { ready: Promise.resolve(reg) },
  });
  return reg;
}

const reminders = async () =>
  within((await screen.findByRole("region", { name: "Nhắc nhở" })) as HTMLElement);

it("decodes the VAPID key", () => {
  expect(KEY).toHaveLength(87);
  expect(KEY).toMatch(/[-_]/);
  const bytes = keyBytes(KEY);
  expect(bytes).toBeInstanceOf(Uint8Array);
  expect(bytes).toHaveLength(65);
  expect(bytes[0]).toBe(4);
  expect([...bytes]).toEqual([...KEY_BYTES]);
});

it("subscribes from the tap with subscribe as the first await", async () => {
  signIn();
  const fetchMock = mockSettings({
    "/api/push/subscriptions": [204, null],
    "/api/push/test": [200, { sent: 1 }],
  });
  const reg = fakePush();
  let fetchesAtSubscribe = -1;
  reg.pushManager.subscribe.mockImplementation(async (o) => {
    fetchesAtSubscribe = fetchMock.mock.calls.length;
    return makeSub(o.applicationServerKey);
  });
  renderAt("/cai-dat");
  const section = await reminders();
  const enable = await section.findByRole("button", { name: "Bật nhắc nhở" });
  expect(section.getByText("Nhắc tập đến trong 60 phút trước giờ hay tập.")).toBeInTheDocument();

  const fetchesBefore = fetchMock.mock.calls.length;
  fireEvent.click(enable);
  // Synchronously inside the tap: nothing was awaited before subscribe (iOS needs the gesture).
  expect(reg.pushManager.subscribe).toHaveBeenCalledOnce();
  expect(fetchesAtSubscribe).toBe(fetchesBefore);
  const [opts] = reg.pushManager.subscribe.mock.calls[0] as unknown as [
    { userVisibleOnly: boolean; applicationServerKey: Uint8Array },
  ];
  expect(opts.userVisibleOnly).toBe(true);
  expect([...opts.applicationServerKey]).toEqual([...KEY_BYTES]);

  expect(await section.findByText(ON_TEXT)).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "POST", "/api/push/subscriptions")).toEqual([SUB_JSON]);
  expect(bodiesOf(fetchMock, "POST", "/api/push/subscriptions")[0].expirationTime).toBeNull();

  fireEvent.click(section.getByRole("button", { name: "Gửi thử" }));
  expect(await section.findByText("Đã gửi thông báo thử.")).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "POST", "/api/push/test")).toEqual([{}]);
});

it("turns reminders off and explains them", async () => {
  signIn();
  const sub = makeSub(KEY_BYTES);
  const fetchMock = mockSettings({ "/api/push/subscriptions": [204, null] });
  fakePush("granted", sub);
  renderAt("/cai-dat");
  const section = await reminders();
  expect(await section.findByText(ON_TEXT)).toBeInTheDocument();

  fireEvent.click(section.getByRole("button", { name: "Tắt nhắc nhở" }));
  expect(await section.findByRole("button", { name: "Bật nhắc nhở" })).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "DELETE", "/api/push/subscriptions")).toEqual([
    { endpoint: ENDPOINT },
  ]);
  expect(sub.unsubscribe).toHaveBeenCalledOnce();

  fireEvent.click(section.getByRole("button", { name: "Vì sao?" }));
  const sheet = within(await screen.findByRole("dialog", { name: "Vì sao?" }));
  for (const id of TOPICS)
    expect(sheet.getByText(explainTopic(id)?.titleVi ?? id)).toBeInTheDocument();
});

it("explains how to enable reminders where push is unavailable", async () => {
  signIn();
  // A Safari tab on iOS: no PushManager, no Notification, no service worker to wait for.
  mockSettings();
  renderAt("/cai-dat");
  let section = await reminders();
  expect(
    await section.findByText(
      "Thêm Forge vào Màn hình chính (iOS 16.4 trở lên) rồi mở từ biểu tượng để bật nhắc nhở.",
    ),
  ).toBeInTheDocument();
  expect(section.queryByRole("button", { name: "Bật nhắc nhở" })).toBeNull();
  cleanup();

  // PushManager without standalone display mode (desktop Chrome): the button shows.
  mockSettings();
  fakePush();
  renderAt("/cai-dat");
  section = await reminders();
  expect(await section.findByRole("button", { name: "Bật nhắc nhở" })).toBeInTheDocument();
  cleanup();

  // Permission denied: say where to turn it back on, no button.
  mockSettings();
  fakePush("denied");
  renderAt("/cai-dat");
  section = await reminders();
  expect(
    await section.findByText(
      "Bạn đã chặn thông báo. Bật lại trong Cài đặt iPhone › Forge › Thông báo.",
    ),
  ).toBeInTheDocument();
  expect(section.queryByRole("button", { name: "Bật nhắc nhở" })).toBeNull();
  cleanup();

  // Push off on the server: the whole section goes.
  const fetchMock = mockSettings({
    "/api/push/key": [404, { error: "push_off", message: "Thông báo đẩy chưa bật trên máy chủ" }],
  });
  fakePush();
  renderAt("/cai-dat");
  await screen.findByRole("button", { name: "Lưu kế hoạch" });
  await waitFor(() => expect(calledPaths(fetchMock)).toContain("/api/push/key"));
  await waitFor(() => expect(screen.queryByRole("region", { name: "Nhắc nhở" })).toBeNull());
});

it("refreshes the subscription on app open", async () => {
  const fetchMock = mockFetch({ "/api/push/subscriptions": [204, null] });
  vi.stubGlobal("Notification", { permission: "granted" });

  // Same server key: POST it again so the server keeps it.
  await refreshPush(asReg(regWith(makeSub(KEY_BYTES))), KEY);
  expect(bodiesOf(fetchMock, "POST", "/api/push/subscriptions")).toEqual([SUB_JSON]);

  // No key on the subscription: POST as before.
  await refreshPush(asReg(regWith(makeSub(null))), KEY);
  expect(bodiesOf(fetchMock, "POST", "/api/push/subscriptions")).toHaveLength(2);

  // The server key changed: drop the old subscription on the device, no POST.
  const stale = makeSub(new Uint8Array(65).fill(9));
  await refreshPush(asReg(regWith(stale)), KEY);
  expect(stale.unsubscribe).toHaveBeenCalledOnce();
  expect(bodiesOf(fetchMock, "POST", "/api/push/subscriptions")).toHaveLength(2);

  // No subscription: nothing to refresh.
  await refreshPush(asReg(regWith(null)), KEY);
  expect(bodiesOf(fetchMock, "POST", "/api/push/subscriptions")).toHaveLength(2);

  // Permission not granted: no POST.
  vi.stubGlobal("Notification", { permission: "default" });
  await refreshPush(asReg(regWith(makeSub(KEY_BYTES))), KEY);
  expect(bodiesOf(fetchMock, "POST", "/api/push/subscriptions")).toHaveLength(2);

  // POST rejecting (offline): resolves anyway.
  vi.stubGlobal("Notification", { permission: "granted" });
  mockFetch({});
  await expect(refreshPush(asReg(regWith(makeSub(KEY_BYTES))), KEY)).resolves.toBeUndefined();
});
