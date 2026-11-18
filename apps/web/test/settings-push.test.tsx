import { explainTopic } from "@forge/content";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { setLangForTest } from "../src/lib/i18n.ts";
import {
  enablePush,
  keyBytes,
  liveSubscription,
  onAppOpen,
  PUSH_TIMEOUT_MS,
  refreshPush,
  SubscribeError,
} from "../src/lib/push.ts";
import { bodiesOf, calledPaths, mockFetch, pathOf, renderAt } from "./utils.tsx";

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
const ON_TEXT =
  "Đang bật: nhắc cân sau khi dậy, nhắc ngày tập và nhắc xem calo tuần mới vào thứ Hai.";
const INSTALL_TEXT =
  "Để bật nhắc nhở, thêm Forge vào Màn hình chính (iOS 16.4 trở lên) rồi mở Forge từ biểu tượng đó.";

/** A letter only Vietnamese spelling uses: none may be left on a screen in English. */
const VI_MARKS = /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;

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

it("shows the button when getSubscription never settles before permission is granted", async () => {
  // The installed app on iOS 27 (Simulator) hangs getSubscription while permission is "default".
  signIn();
  mockSettings({});
  const reg = fakePush("default");
  reg.pushManager.getSubscription.mockImplementation(() => new Promise<never>(() => {}));
  renderAt("/cai-dat");
  const section = await reminders();
  expect(await section.findByRole("button", { name: "Bật nhắc nhở" })).toHaveClass("rounded-full");
  expect(reg.pushManager.getSubscription).not.toHaveBeenCalled();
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
  // When the training reminder comes is in its library card (behind "Tìm hiểu thêm…"), not a
  // footnote on the screen.
  expect(section.queryByText(/60 phút/)).toBeNull();
  expect(explainTopic("edu.reminder.training_day")?.bodyVi).toContain("trong 60 phút trước giờ");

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

  // The status line exists before its message, so a screen reader announces the message.
  const status = section.getByRole("status");
  fireEvent.click(section.getByRole("button", { name: "Gửi thử" }));
  expect(await section.findByText("Đã gửi thông báo thử.")).toBe(status);
  expect(bodiesOf(fetchMock, "POST", "/api/push/test")).toEqual([{}]);
  // The server may wait up to 8 s per device, so the test call waits longer than the usual 5 s.
  const [, init] = fetchMock.mock.calls.find(([input]) => String(input) === "/api/push/test")!;
  expect(init?.signal).toBeInstanceOf(AbortSignal);
});

it("drops the device subscription when the server does not store it", async () => {
  signIn();
  mockSettings({ "/api/push/subscriptions": [500, { error: "internal" }] });
  const reg = fakePush();
  const sub = makeSub(KEY_BYTES);
  reg.pushManager.subscribe.mockResolvedValue(sub);
  renderAt("/cai-dat");
  const section = await reminders();
  fireEvent.click(await section.findByRole("button", { name: "Bật nhắc nhở" }));
  expect(
    await section.findByText("Không bật được. Máy chủ đang lỗi, thử lại sau."),
  ).toBeInTheDocument();
  expect(sub.unsubscribe).toHaveBeenCalledOnce();
  expect(section.getByRole("button", { name: "Bật nhắc nhở" })).toBeInTheDocument();
});

it("does not blame the network when the device refuses to subscribe", async () => {
  signIn();
  mockSettings();
  const reg = fakePush();
  reg.pushManager.subscribe.mockRejectedValue(new DOMException("dismissed", "NotAllowedError"));
  renderAt("/cai-dat");
  const section = await reminders();
  fireEvent.click(await section.findByRole("button", { name: "Bật nhắc nhở" }));
  expect(
    await section.findByText("Không bật được. Máy chưa cho nhận thông báo, thử lại sau."),
  ).toBeInTheDocument();
});

it("shows a subscription made with an old server key as off", async () => {
  signIn();
  mockSettings();
  const stale = makeSub(new Uint8Array(65).fill(9));
  fakePush("granted", stale);
  renderAt("/cai-dat");
  const section = await reminders();
  expect(await section.findByRole("button", { name: "Bật nhắc nhở" })).toBeInTheDocument();
  expect(stale.unsubscribe).toHaveBeenCalledOnce();
});

it("loads reminders again when the network comes back", async () => {
  signIn();
  const fetchMock = mockSettings({ "/api/push/key": [200, { publicKey: KEY }] });
  fakePush();
  let keyCalls = 0;
  fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
    const path = new URL(String(input), "http://localhost").pathname;
    const body =
      path === "/api/push/key"
        ? keyCalls++ === 0
          ? null
          : { publicKey: KEY }
        : path === "/api/me"
          ? { user: OWNER }
          : path === "/api/profile"
            ? { profile: PROFILE }
            : path === "/api/equipment"
              ? { equipmentIds: ["barbell"] }
              : { action: null, coping: null };
    if (body === null) throw new TypeError("Failed to fetch");
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });
  renderAt("/cai-dat");
  const section = await reminders();
  expect(
    await section.findByText("Không tải được nhắc nhở. Cần có mạng mới đổi được."),
  ).toBeInTheDocument();
  act(() => window.dispatchEvent(new Event("offline")));
  act(() => window.dispatchEvent(new Event("online")));
  expect(await section.findByRole("button", { name: "Bật nhắc nhở" })).toBeInTheDocument();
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

  fireEvent.click(section.getByRole("button", { name: "Tìm hiểu thêm về cách Forge nhắc" }));
  const sheet = within(await screen.findByRole("dialog", { name: "Tìm hiểu thêm" }));
  for (const id of TOPICS)
    expect(sheet.getByText(explainTopic(id)?.titleVi ?? id)).toBeInTheDocument();
});

it("explains how to enable reminders where push is unavailable", async () => {
  signIn();
  // A Safari tab on iOS: no PushManager, no Notification, no service worker to wait for.
  mockSettings();
  renderAt("/cai-dat");
  let section = await reminders();
  expect(await section.findByText(INSTALL_TEXT)).toBeInTheDocument();
  expect(section.queryByRole("button", { name: "Bật nhắc nhở" })).toBeNull();
  cleanup();

  // A Safari tab with the server unreachable: the install steps still show.
  mockSettings({ "/api/push/key": [500, { error: "internal" }] });
  renderAt("/cai-dat");
  section = await reminders();
  expect(await section.findByText(INSTALL_TEXT)).toBeInTheDocument();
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
  // Hold the 404 until the section has mounted, so its going away is the 404's doing.
  let answerKey = () => {};
  const keyHeld = new Promise<void>((r) => {
    answerKey = r;
  });
  const reply = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (input, init) => {
    if (pathOf(input) === "/api/push/key") await keyHeld;
    return reply(input, init);
  });
  renderAt("/cai-dat");
  expect(await screen.findByRole("region", { name: "Nhắc nhở" })).toBeInTheDocument();
  await screen.findByRole("region", { name: "Khác" });
  await waitFor(() => expect(calledPaths(fetchMock)).toContain("/api/push/key"));
  answerKey();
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

it("asks for the server key on app open only for a subscribed device", async () => {
  const fetchMock = mockFetch({
    "/api/push/key": [200, { publicKey: KEY }],
    "/api/push/subscriptions": [204, null],
  });
  // No push in this browser, or not granted, or no subscription: no request at all.
  await onAppOpen(asReg(regWith(makeSub(KEY_BYTES))), {} as Window);
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("Notification", { permission: "default" });
  await onAppOpen(asReg(regWith(makeSub(KEY_BYTES))));
  vi.stubGlobal("Notification", { permission: "granted" });
  await onAppOpen(asReg(regWith(null)));
  expect(fetchMock).not.toHaveBeenCalled();

  // Subscribed: fetch the key, then re-send the subscription.
  await onAppOpen(asReg(regWith(makeSub(KEY_BYTES))));
  expect(calledPaths(fetchMock)).toEqual(["/api/push/key", "/api/push/subscriptions"]);

  // Key request refused (signed out, push off): resolves quietly.
  mockFetch({ "/api/push/key": [401, { error: "unauthorized" }] });
  await expect(onAppOpen(asReg(regWith(makeSub(KEY_BYTES))))).resolves.toBeUndefined();
});

it("gives up on a push service that never answers instead of hanging", async () => {
  // The iOS 27.0 Simulator's webpushd crashes at launch, so PushManager calls never settle.
  vi.useFakeTimers();
  try {
    const reg = regWith(null);
    const never = () => new Promise<never>(() => {});
    reg.pushManager.getSubscription.mockImplementation(never);
    reg.pushManager.subscribe.mockImplementation(never);
    const live = liveSubscription(asReg(reg), KEY_BYTES);
    const enable = enablePush(asReg(reg), KEY_BYTES);
    const liveErr = live.catch((e: unknown) => e);
    const enableErr = enable.catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(PUSH_TIMEOUT_MS);
    expect(await liveErr).toBeInstanceOf(Error);
    expect(await enableErr).toBeInstanceOf(SubscribeError);
  } finally {
    vi.useRealTimers();
  }
});

it("lets the user pick the hour the morning reminders start at", async () => {
  signIn();
  let stored: string | null = null;
  const fetchMock = mockSettings({
    "/api/push/reminder-time": (init) => {
      if (init?.method === "PUT") stored = JSON.parse(String(init.body)).reminderTime;
      return [200, { reminderTime: stored }];
    },
  });
  fakePush("granted", makeSub(KEY_BYTES));
  renderAt("/cai-dat");
  const section = await reminders();
  const hour = (await section.findByLabelText("Giờ nhắc sau khi dậy")) as HTMLSelectElement;
  // Nothing chosen yet: Forge's own hour, which the line under it spells out.
  expect(hour.value).toBe("");
  expect(within(hour).getByRole("option", { name: "Tự động" })).toBeInTheDocument();
  expect(
    section.getByText(
      "Nhắc cân và nhắc xem calo thứ Hai bắt đầu từ giờ này. Tự động là 07:00, hoặc muộn hơn nếu giấc ngủ bạn ghi cho thấy bạn thường dậy muộn hơn. Forge không nhắc sau 22:00.",
    ),
  ).toBeInTheDocument();

  // Every hour from 05:00 to 20:00: a day-sleeper's day starts in the afternoon (was up to 13:00).
  expect(
    within(hour)
      .getAllByRole("option")
      .map((o) => o.textContent),
  ).toEqual([
    "Tự động",
    ...Array.from({ length: 16 }, (_, i) => `${String(i + 5).padStart(2, "0")}:00`),
  ]);
  expect(within(hour).getByRole("option", { name: "20:00" })).toBeInTheDocument();
  expect(within(hour).queryByRole("option", { name: "21:00" })).toBeNull();

  fireEvent.change(hour, { target: { value: "10:00" } });
  await waitFor(() =>
    expect(bodiesOf(fetchMock, "PUT", "/api/push/reminder-time")).toEqual([
      { reminderTime: "10:00" },
    ]),
  );
  await waitFor(() => expect(hour.value).toBe("10:00"));
  // Back to Forge's own hour.
  fireEvent.change(hour, { target: { value: "" } });
  await waitFor(() =>
    expect(bodiesOf(fetchMock, "PUT", "/api/push/reminder-time").at(-1)).toEqual({
      reminderTime: null,
    }),
  );
});

it("keeps an hour set outside the list, and hides the choice when it cannot be read", async () => {
  signIn();
  mockSettings({ "/api/push/reminder-time": [200, { reminderTime: "06:30" }] });
  fakePush("granted", makeSub(KEY_BYTES));
  const first = renderAt("/cai-dat");
  const hour = (await (
    await reminders()
  ).findByLabelText("Giờ nhắc sau khi dậy")) as HTMLSelectElement;
  expect(hour.value).toBe("06:30");
  first.unmount();
  cleanup();

  // The route is missing (an older server): the section works as before, without the choice.
  mockSettings({});
  fakePush("granted", makeSub(KEY_BYTES));
  renderAt("/cai-dat");
  const section = await reminders();
  expect(await section.findByText(ON_TEXT)).toBeInTheDocument();
  expect(section.queryByLabelText("Giờ nhắc sau khi dậy")).toBeNull();
});

it("says that a rejected hour was not saved", async () => {
  signIn();
  mockSettings({
    "/api/push/reminder-time": (init) =>
      init?.method === "PUT"
        ? [422, { error: "invalid", message: "Chọn giờ nhắc từ 04:00 tới 20:00" }]
        : [200, { reminderTime: null }],
  });
  fakePush("granted", makeSub(KEY_BYTES));
  renderAt("/cai-dat");
  const section = await reminders();
  const hour = (await section.findByLabelText("Giờ nhắc sau khi dậy")) as HTMLSelectElement;
  fireEvent.change(hour, { target: { value: "09:00" } });
  expect(await section.findByRole("status")).toHaveTextContent("Không lưu được giờ nhắc.");
  expect(hour.value).toBe("");
});

it("speaks English in Nhắc nhở once English is picked", async () => {
  setLangForTest("en");
  try {
    signIn();
    mockSettings({
      "/api/push/test": [200, { sent: 0 }],
      "/api/push/reminder-time": [200, { reminderTime: null }],
    });
    fakePush("granted", makeSub(KEY_BYTES));
    renderAt("/cai-dat");
    const region = (await screen.findByRole("region", { name: "Reminders" })) as HTMLElement;
    const section = within(region);
    expect(
      await section.findByText(
        "On: weigh-in after waking, training day, and Monday calorie check-in reminders.",
      ),
    ).toBeInTheDocument();
    fireEvent.click(section.getByRole("button", { name: "Send test" }));
    expect(
      await section.findByText("Couldn't send. Turn reminders off and on again."),
    ).toBeInTheDocument();
    expect(section.getByRole("button", { name: "Turn off reminders" })).toBeInTheDocument();
    expect(section.getByRole("button", { name: "Learn more about reminders" })).toBeInTheDocument();
    const hour = await section.findByLabelText("Wake-up reminder time");
    expect(within(hour).getByRole("option", { name: "Automatic" })).toBeInTheDocument();
    expect(region.textContent).not.toMatch(VI_MARKS);
  } finally {
    setLangForTest("vi");
  }
});
