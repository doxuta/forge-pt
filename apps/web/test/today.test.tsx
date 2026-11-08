import { exerciseById } from "@forge/content";
import type { PlannedExercise, PlannedSession, Reason, SyncOp } from "@forge/engine";
import { onlineManager } from "@tanstack/react-query";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { type ActiveSession, openUserDb } from "../src/data/db.ts";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { mockFetch, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };
const cacheOwner = () => localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));

const exercise = (itemKey: string, exerciseId: string): PlannedExercise => ({
  itemKey,
  exerciseId,
  role: "main",
  sets: [{ targetReps: [6, 10], targetRir: 2, loadKg: 60 }],
  restSec: 120,
  substitutes: [],
  reasons: [],
});

const PLAN: PlannedSession = {
  templateKey: "ul4",
  slotKey: "upper_a",
  nameVi: "Thân trên A",
  exercises: [exercise("upper_a:0", "bench_press"), exercise("upper_a:1", "barbell_row")],
  estimatedMinutes: 55,
  deload: false,
  reasons: [],
};

// 01:30Z is 08:30 in Asia/Ho_Chi_Minh.
const SAVED_AT = Date.parse("2026-10-28T01:30:00.000Z");

const pathOf = (input: unknown) => new URL(String(input), "http://localhost").pathname;

it("shows the cached plan with its saved time when the network is down", async () => {
  cacheOwner();
  await openUserDb("u1").cachedPlan.put(
    { slotKey: "upper_a", plan: PLAN, fetchedAt: SAVED_AT },
    "next",
  );
  mockFetch({}); // every request rejects: offline
  renderAt("/");
  expect(
    await screen.findByRole("heading", { name: "Buổi tiếp theo: Thân trên A" }),
  ).toBeInTheDocument();
  expect(screen.getByText("Kế hoạch đã lưu lúc 08:30")).toBeInTheDocument();
  expect(screen.getByText("2 bài · khoảng 55 phút")).toBeInTheDocument();
});

it("still shows the cached plan while the browser reports offline", async () => {
  cacheOwner();
  await openUserDb("u1").cachedPlan.put(
    { slotKey: "upper_a", plan: PLAN, fetchedAt: SAVED_AT },
    "next",
  );
  mockFetch({});
  onlineManager.setOnline(false);
  renderAt("/");
  expect(
    await screen.findByRole("heading", { name: "Buổi tiếp theo: Thân trên A" }),
  ).toBeInTheDocument();
});

it("offers to resume an active session", async () => {
  cacheOwner();
  const sessionId = crypto.randomUUID();
  const active: ActiveSession = {
    sessionId,
    slotKey: "upper_a",
    templateKey: "ul4",
    plan: PLAN,
    startedAt: "2026-10-28T01:00:00.000Z",
    logs: [],
    swaps: {},
    nextLoads: {},
    pendingPain: null,
    restStartedAt: null,
  };
  await openUserDb("u1").activeSession.put(active, "current");
  mockFetch({}); // resuming must work offline, with no plan from the server
  const { router } = renderAt("/");
  fireEvent.click(await screen.findByRole("button", { name: "Tiếp tục buổi đang tập" }));
  expect(screen.queryByRole("button", { name: "Bắt đầu" })).not.toBeInTheDocument();
  expect(await screen.findByRole("heading", { name: "Thân trên A" })).toBeInTheDocument();
  expect(router.state.location.pathname).toBe(`/tap/${sessionId}`);
});

it("shows a rest day, never Bắt đầu, when pain leaves no lift in any slot", async () => {
  cacheOwner();
  mockFetch({
    "/api/sessions/next": [
      200,
      {
        slotKey: "lower_b",
        plan: {
          ...PLAN,
          slotKey: "lower_b",
          nameVi: "Thân dưới B",
          exercises: [],
          estimatedMinutes: 5,
          reasons: [{ ruleId: "pain.skip_muscle", params: { muscle: "quads" } }],
        },
      },
    ],
  });
  renderAt("/");
  expect(
    await screen.findByRole("heading", { name: "Buổi tiếp theo: Thân dưới B" }),
  ).toBeInTheDocument();
  expect(
    screen.getByText(/Bài nào cũng dùng tới chỗ đang đau, nên hôm nay nghỉ/),
  ).toBeInTheDocument();
  expect(screen.queryByText(/0 bài/)).toBeNull();
  expect(screen.queryByRole("button", { name: "Bắt đầu" })).toBeNull();
  expect(screen.getByRole("button", { name: "Cách Forge chọn buổi tập này" })).toBeInTheDocument();
});

it("enqueues session.start with a client UUID when starting", async () => {
  cacheOwner();
  mockFetch({ "/api/sessions/next": [200, { slotKey: "upper_a", plan: PLAN }] });
  const { router } = renderAt("/");
  expect(
    await screen.findByRole("heading", { name: "Buổi tiếp theo: Thân trên A" }),
  ).toBeInTheDocument();
  // A fresh plan is not labelled as a saved one, but is saved for the next offline start.
  expect(screen.queryByText(/Kế hoạch đã lưu lúc/)).not.toBeInTheDocument();
  const db = openUserDb("u1");
  expect((await db.cachedPlan.get("next"))?.plan.nameVi).toBe("Thân trên A");

  fireEvent.click(screen.getByRole("button", { name: "Bắt đầu" }));
  expect(await screen.findByRole("heading", { name: "Thân trên A" })).toBeInTheDocument();
  const rows = await db.outbox.toArray();
  expect(rows).toHaveLength(1);
  const op = rows[0]?.op;
  if (op?.op !== "session.start") throw new Error(`expected session.start, got ${op?.op}`);
  expect(op).toMatchObject({ slotKey: "upper_a", templateKey: "ul4", plan: PLAN });
  expect(router.state.location.pathname).toBe(`/tap/${op.id}`);
  const active = await db.activeSession.get("current");
  expect(active).toMatchObject({ sessionId: op.id, slotKey: "upper_a", plan: PLAN, logs: [] });
  expect(active?.startedAt).toBe(op.startedAt);
});

const nameOf = (id: string) => exerciseById(id)?.nameVi ?? id;
const asRole = (e: PlannedExercise, role: PlannedExercise["role"]): PlannedExercise => ({
  ...e,
  role,
});
const LOWER: PlannedSession = {
  ...PLAN,
  slotKey: "lower_a",
  nameVi: "Thân dưới A",
  exercises: [
    asRole(exercise("lower_a:plyo:0", "box-jump"), "plyo"),
    asRole(exercise("lower_a:plyo:1", "broad-jump"), "plyo"),
    exercise("lower_a:0", "barbell-back-squat"),
    asRole(exercise("lower_a:5", "cable-crunch"), "accessory"),
  ],
};

it("names the plan's plyo and core lifts on the card, and has no row for none (spec §4.1)", async () => {
  cacheOwner();
  mockFetch({ "/api/sessions/next": [200, { slotKey: "lower_a", plan: LOWER }] });
  renderAt("/");
  expect(
    await screen.findByText(`Plyometrics: ${nameOf("box-jump")}, ${nameOf("broad-jump")}`),
  ).toBeInTheDocument();
  expect(screen.getByText(`Core: ${nameOf("cable-crunch")}`)).toBeInTheDocument();
  expect(screen.getByText("4 bài · khoảng 55 phút")).toBeInTheDocument();
});

it("shows no Plyometrics or Core row on a plan without either", async () => {
  cacheOwner();
  mockFetch({ "/api/sessions/next": [200, { slotKey: "upper_a", plan: PLAN }] });
  renderAt("/");
  await screen.findByText("2 bài · khoảng 55 phút");
  expect(screen.queryByText(/^Plyometrics:/)).toBeNull();
  expect(screen.queryByText(/^Core:/)).toBeNull();
});

// The PWA asks before it updates (registerType "prompt"), so a phone can run an old bundle whose
// catalog lacks a lift the new server plans. The card must still work.
it("still shows and starts a plan holding a lift this bundle does not know", async () => {
  cacheOwner();
  const plan: PlannedSession = {
    ...LOWER,
    exercises: [
      {
        ...asRole(exercise("lower_a:plyo:0", "medicine-ball-slam"), "plyo"),
        reasons: [{ ruleId: "plyo.block" }],
      },
      ...LOWER.exercises.slice(2),
    ],
  };
  mockFetch({ "/api/sessions/next": [200, { slotKey: "lower_a", plan }] });
  renderAt("/");
  expect(
    await screen.findByRole("heading", { name: "Buổi tiếp theo: Thân dưới A" }),
  ).toBeInTheDocument();
  expect(screen.getByText("3 bài · khoảng 55 phút")).toBeInTheDocument();
  // Unknown: in no row; the known core lift still is.
  expect(screen.queryByText(/^Plyometrics:/)).toBeNull();
  expect(screen.getByText(`Core: ${nameOf("cable-crunch")}`)).toBeInTheDocument();
  // Lý do names it by its id.
  fireEvent.click(screen.getByRole("button", { name: "Cách Forge chọn buổi tập này" }));
  const why = await screen.findByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(within(why).getByText("Bài: medicine-ball-slam")).toBeInTheDocument();
  fireEvent.click(within(why).getByRole("button", { name: "Đóng" }));
  // And it starts: the workout lists it.
  fireEvent.click(screen.getByRole("button", { name: "Bắt đầu" }));
  expect(await screen.findByRole("heading", { name: "Thân dưới A" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Mở bài medicine-ball-slam" })).toBeInTheDocument();
});

const activeOf = (sessionId: string): ActiveSession => ({
  sessionId,
  slotKey: "upper_a",
  templateKey: "ul4",
  plan: PLAN,
  startedAt: "2026-10-28T01:00:00.000Z",
  logs: [],
  swaps: {},
  nextLoads: {},
  pendingPain: null,
  restStartedAt: null,
});

it("undoes a stray Bắt đầu from Hôm nay while nothing is logged, and keeps the plan", async () => {
  cacheOwner();
  const db = openUserDb("u1");
  const sessionId = crypto.randomUUID();
  await db.activeSession.put(activeOf(sessionId), "current");
  mockFetch({ "/api/sessions/next": [200, { slotKey: "upper_a", plan: PLAN }] });
  renderAt("/");
  fireEvent.click(await screen.findByRole("button", { name: "Huỷ buổi" }));
  expect(await screen.findByRole("button", { name: "Bắt đầu" })).toBeInTheDocument();
  expect(await db.activeSession.get("current")).toBeUndefined();
  expect((await db.outbox.toArray()).map((r) => r.op)).toEqual([
    { op: "session.abandon", id: sessionId, at: expect.any(String), reason: "user" },
  ]);
});

it("offers no Huỷ buổi on Hôm nay once a set is logged", async () => {
  cacheOwner();
  const active = activeOf(crypto.randomUUID());
  const db = openUserDb("u1");
  await db.activeSession.put(
    { ...active, logs: [{ itemKey: "upper_a:0", setIndex: 0 } as ActiveSession["logs"][number]] },
    "current",
  );
  mockFetch({});
  renderAt("/");
  expect(await screen.findByRole("button", { name: "Tiếp tục buổi đang tập" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Huỷ buổi" })).not.toBeInTheDocument();
});

it("offers a retry, never Bắt đầu, when the session store cannot be read", async () => {
  cacheOwner();
  const db = openUserDb("u1");
  const sessionId = crypto.randomUUID();
  await db.activeSession.put(activeOf(sessionId), "current");
  await db.cachedPlan.put({ slotKey: "upper_a", plan: PLAN, fetchedAt: SAVED_AT }, "next");
  mockFetch({});
  const get = db.activeSession.get.bind(db.activeSession);
  vi.spyOn(db.activeSession, "get").mockRejectedValueOnce(new Error("InvalidStateError"));
  renderAt("/");
  expect(await screen.findByText("Không đọc được buổi đang tập trên máy.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Bắt đầu" })).not.toBeInTheDocument();

  vi.mocked(db.activeSession.get).mockImplementation(get);
  fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
  expect(await screen.findByRole("button", { name: "Tiếp tục buổi đang tập" })).toBeInTheDocument();
});

it("never overwrites an unfinished session it could not see when starting", async () => {
  cacheOwner();
  mockFetch({ "/api/sessions/next": [200, { slotKey: "upper_a", plan: PLAN }] });
  const { router } = renderAt("/");
  const start = await screen.findByRole("button", { name: "Bắt đầu" });
  // Another tab (or a read that failed earlier) left a session in progress.
  const db = openUserDb("u1");
  const sessionId = crypto.randomUUID();
  await db.activeSession.put(activeOf(sessionId), "current");

  fireEvent.click(start);
  await waitFor(() => expect(router.state.location.pathname).toBe(`/tap/${sessionId}`));
  expect((await db.activeSession.get("current"))?.sessionId).toBe(sessionId);
  expect(await db.outbox.count()).toBe(0); // the session.start rolled back with the guard
});

it("pushes queued ops before asking for the next session", async () => {
  cacheOwner();
  const db = openUserDb("u1");
  await db.outbox.add({
    op: {
      op: "sport.log",
      id: crypto.randomUUID(),
      kind: "football",
      startedAt: "2026-10-27T11:00:00.000Z",
      durationMin: 90,
      srpe: 7,
      outdoor: true,
    },
    createdAt: Date.now(),
  });
  const fetchMock = mockFetch({
    "/api/sync": [200, { applied: 1, duplicates: 0, rejected: [] }],
    "/api/sessions/next": [200, { slotKey: "upper_a", plan: PLAN }],
  });
  renderAt("/");
  expect(
    await screen.findByRole("heading", { name: "Buổi tiếp theo: Thân trên A" }),
  ).toBeInTheDocument();
  const paths = fetchMock.mock.calls.map(([input]) => pathOf(input));
  expect(paths.indexOf("/api/sync")).toBeGreaterThanOrEqual(0);
  expect(paths.indexOf("/api/sync")).toBeLessThan(paths.indexOf("/api/sessions/next"));
});

it("offers Tạo giáo án when the profile has no program, and shows the plan after", async () => {
  cacheOwner();
  let hasProgram = false;
  const fetchMock = mockFetch({
    "/api/sessions/next": () =>
      hasProgram
        ? [200, { slotKey: "upper_a", plan: PLAN }]
        : [409, { error: "http_error", message: "Chưa có giáo án" }],
    "/api/program": () => {
      hasProgram = true;
      return [200, { programId: "p1", templateKey: "ul4" }];
    },
  });
  renderAt("/");
  fireEvent.click(await screen.findByRole("button", { name: "Tạo giáo án" }));
  expect(
    await screen.findByRole("heading", { name: "Buổi tiếp theo: Thân trên A" }),
  ).toBeInTheDocument();
  const posts = fetchMock.mock.calls.filter(
    ([input, init]) => init?.method === "POST" && pathOf(input) === "/api/program",
  );
  expect(posts.map(([, init]) => JSON.parse(String(init?.body)))).toEqual([{}]);
});

it("does not show a saved plan when the server says there is no program", async () => {
  cacheOwner();
  await openUserDb("u1").cachedPlan.put(
    { slotKey: "upper_a", plan: PLAN, fetchedAt: SAVED_AT },
    "next",
  );
  mockFetch({ "/api/sessions/next": [409, { error: "http_error" }] });
  renderAt("/");
  expect(await screen.findByRole("button", { name: "Tạo giáo án" })).toBeInTheDocument();
  expect(
    screen.queryByRole("heading", { name: "Buổi tiếp theo: Thân trên A" }),
  ).not.toBeInTheDocument();
});

it("falls back to the saved plan when the server errors", async () => {
  cacheOwner();
  await openUserDb("u1").cachedPlan.put(
    { slotKey: "upper_a", plan: PLAN, fetchedAt: SAVED_AT },
    "next",
  );
  mockFetch({ "/api/sessions/next": [502, {}] });
  renderAt("/");
  expect(
    await screen.findByRole("heading", { name: "Buổi tiếp theo: Thân trên A" }),
  ).toBeInTheDocument();
  expect(screen.getByText("Kế hoạch đã lưu lúc 08:30")).toBeInTheDocument();
});

it("keeps the Hôm nay links and buttons", async () => {
  cacheOwner();
  mockFetch({ "/api/sessions/next": [200, { slotKey: "upper_a", plan: PLAN }] });
  renderAt("/");
  expect(
    await screen.findByRole("button", { name: "Cách Forge chọn buổi tập này" }),
  ).toBeInTheDocument();
  // Logging is behind the + in the top bar; the rest timer lives in Cài đặt.
  expect(screen.getByRole("button", { name: "Ghi" })).toBeInTheDocument();
  // The other screens are one tap away in the tab bar.
  expect(screen.getByRole("link", { name: "Tuần" })).toHaveAttribute("href", "/tuan-nay");
  expect(screen.getByRole("link", { name: "Tiến độ" })).toHaveAttribute("href", "/tien-do");
  expect(screen.getByRole("link", { name: "Cài đặt" })).toHaveAttribute("href", "/cai-dat");
  // Đăng xuất moved to Cài đặt.
  expect(screen.queryByRole("button", { name: "Đăng xuất" })).not.toBeInTheDocument();
});

it("loads the next session again when the network comes back", async () => {
  // Right after finishing a session offline: no saved plan, so the card asks for the network.
  cacheOwner();
  localStorage.setItem("forge.hasProfile.u1", "1");
  onlineManager.setOnline(false);
  mockFetch({}); // every request rejects: offline
  renderAt("/");
  expect(await screen.findByText(/Cần mạng để tải/)).toBeInTheDocument();
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: { daysPerWeek: 4 } }],
    "/api/sessions/next": [200, { slotKey: "upper_a", plan: PLAN }],
  });
  onlineManager.setOnline(true);
  expect(
    await screen.findByRole("heading", { name: "Buổi tiếp theo: Thân trên A" }),
  ).toBeInTheDocument();
});

const SHORT: PlannedSession = { ...PLAN, nameVi: "Thân trên A (ngắn)", estimatedMinutes: 25 };
const habit = (missState: "none" | "once" | "twice_plus", expectedToday: boolean) => ({
  expectedToday,
  trainedToday: false,
  missState,
  reasons:
    missState === "once"
      ? [{ ruleId: "habit.missed_once" }, { ruleId: "habit.minimum_session" }]
      : missState === "twice_plus"
        ? [{ ruleId: "habit.never_miss_twice" }, { ruleId: "habit.minimum_session" }]
        : [],
});
const statsWith = (h: ReturnType<typeof habit> | null) => ({
  "/api/stats": [
    200,
    { streakWeeks: 1, thisWeekDone: 1, weekTarget: 3, totalDone: 5, habit: h, days: [] },
  ] as [number, unknown],
});
const ONCE_LINE = "Hôm nay tập lại là giữ được nhịp. Buổi ngắn 25 phút cũng được tính.";
const TWICE_LINE = "Quay lại thôi, không cần bù. Buổi ngắn 25 phút hôm nay cũng được tính.";

it("invites a return after a miss and never counts misses on Hôm nay", async () => {
  cacheOwner();
  const cases = [
    { h: habit("once", true), line: ONCE_LINE },
    { h: habit("twice_plus", true), line: TWICE_LINE },
    { h: habit("none", true), line: null },
    { h: habit("once", false), line: null },
    { h: null, line: null },
  ];
  for (const { h, line } of cases) {
    mockFetch({ ...statsWith(h), "/api/sessions/next": [200, { slotKey: "upper_a", plan: PLAN }] });
    const { unmount } = renderAt("/");
    expect(await screen.findByText("Còn 2 buổi theo kế hoạch")).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { name: "Buổi tiếp theo: Thân trên A" }),
    ).toBeInTheDocument();
    if (line) {
      expect(screen.getByText(line)).toBeInTheDocument();
      expect(screen.queryByText(line === ONCE_LINE ? TWICE_LINE : ONCE_LINE)).toBeNull();
      // Its "Tìm hiểu thêm về việc tập lại" opens the cards of the habit reasons.
      fireEvent.click(screen.getByRole("button", { name: "Tìm hiểu thêm về việc tập lại" }));
      const sheet = await screen.findByRole("dialog", { name: "Tìm hiểu thêm" });
      expect(
        within(sheet).getByRole("heading", { name: "Buổi ngắn vẫn được tính" }),
      ).toBeInTheDocument();
      expect(
        within(sheet).getByRole("heading", {
          name: line === ONCE_LINE ? "Lỡ một buổi: không sao" : "Đừng bỏ hai lần liền",
        }),
      ).toBeInTheDocument();
      fireEvent.click(within(sheet).getByRole("button", { name: "Đóng" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    } else {
      expect(screen.queryByText(ONCE_LINE)).toBeNull();
      expect(screen.queryByText(TWICE_LINE)).toBeNull();
      expect(screen.queryByRole("button", { name: "Tìm hiểu thêm về việc tập lại" })).toBeNull();
    }
    expect(document.body.textContent).not.toMatch(/lỡ \d|\d+ lần lỡ/i);
    unmount();
  }
});

it("shows the if-then plan and links to set one", async () => {
  cacheOwner();
  mockFetch({
    "/api/plans": [
      200,
      {
        action: { ifText: "6:30 gửi xe xong", thenText: "vào tập ngay" },
        coping: { ifText: "tan làm muộn", thenText: "tập 25 phút" },
      },
    ],
  });
  const first = renderAt("/");
  expect(await screen.findByText("Nếu 6:30 gửi xe xong thì vào tập ngay.")).toBeInTheDocument();
  expect(screen.getByText("Dự phòng: Nếu tan làm muộn thì tập 25 phút.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Tìm hiểu thêm về kế hoạch “nếu… thì…”" }));
  const sheet = await screen.findByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(
    within(sheet).getByRole("heading", { name: "Kế hoạch “nếu… thì…”", level: 3 }),
  ).toBeInTheDocument();
  first.unmount();

  mockFetch({
    "/api/plans": [
      200,
      { action: { ifText: "6:30 gửi xe xong", thenText: "vào tập ngay" }, coping: null },
    ],
  });
  const second = renderAt("/");
  expect(await screen.findByText("Nếu 6:30 gửi xe xong thì vào tập ngay.")).toBeInTheDocument();
  expect(screen.queryByText(/Dự phòng/)).toBeNull();
  second.unmount();

  // Only a fallback plan: just its line.
  mockFetch({
    "/api/plans": [
      200,
      { action: null, coping: { ifText: "tan làm muộn", thenText: "tập 25 phút" } },
    ],
  });
  const third = renderAt("/");
  expect(
    await screen.findByText("Dự phòng: Nếu tan làm muộn thì tập 25 phút."),
  ).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Đặt kế hoạch “nếu… thì…”" })).toBeNull();
  third.unmount();

  mockFetch({ "/api/plans": [200, { action: null, coping: null }] });
  renderAt("/");
  expect(await screen.findByRole("link", { name: "Đặt kế hoạch “nếu… thì…”" })).toHaveAttribute(
    "href",
    "/cai-dat#ke-hoach",
  );
  expect(screen.getAllByRole("link", { name: "Cài đặt" })).toHaveLength(1);
});

it("shows nothing for the if-then plan offline or on an error", async () => {
  cacheOwner();
  mockFetch({ "/api/plans": [500, { error: "internal" }] });
  const { queryClient, unmount } = renderAt("/");
  await waitFor(() => expect(queryClient.getQueryState(["plans"])?.status).toBe("error"));
  expect(screen.queryByText(/Nếu .+ thì|Đặt kế hoạch/)).toBeNull();
  unmount();

  onlineManager.setOnline(false);
  mockFetch({
    "/api/plans": [200, { action: { ifText: "a", thenText: "b" }, coping: null }],
  });
  renderAt("/");
  await screen.findByText(/Cần mạng để tải|Buổi tiếp theo/);
  expect(screen.queryByText(/Nếu .+ thì|Đặt kế hoạch/)).toBeNull();
});

it("loads a 25-minute session on request", async () => {
  cacheOwner();
  const fetchMock = mockFetch({ "/api/sessions/next": [200, { slotKey: "upper_a", plan: PLAN }] });
  const base = fetchMock.getMockImplementation();
  if (!base) throw new Error("no fetch mock");
  fetchMock.mockImplementation(async (input, init) =>
    String(input).includes("minutes=25")
      ? new Response(JSON.stringify({ slotKey: "upper_a", plan: SHORT }), { status: 200 })
      : base(input, init),
  );
  renderAt("/");
  expect(await screen.findByText("2 bài · khoảng 55 phút")).toBeInTheDocument();
  const shortAsks = () =>
    fetchMock.mock.calls.filter(([i]) => String(i) === "/api/sessions/next?minutes=25").length;
  const asked = shortAsks();
  fireEvent.click(screen.getByRole("button", { name: "Bận? Buổi ngắn 25 phút" }));
  expect(await screen.findByText("2 bài · khoảng 25 phút")).toBeInTheDocument();
  // Asked with the normal plan (saved with it below): the tile shows that answer, with no request
  // of its own.
  expect(shortAsks()).toBe(asked);
  // The short plan rides with the offline plan (for the gym without signal), never in its place.
  const db = openUserDb("u1");
  expect(await db.cachedPlan.get("next")).toMatchObject({
    plan: { nameVi: "Thân trên A" },
    short: { slotKey: "upper_a", plan: SHORT },
  });

  fireEvent.click(screen.getByRole("button", { name: "Cách Forge chọn buổi tập này" }));
  const sheet = await screen.findByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(
    within(sheet).getByRole("heading", { name: "Buổi ngắn vẫn được tính" }),
  ).toBeInTheDocument();
  fireEvent.click(within(sheet).getByRole("button", { name: "Đóng" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

  fireEvent.click(screen.getByRole("button", { name: "Buổi bình thường" }));
  expect(await screen.findByText("2 bài · khoảng 55 phút")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Buổi tiếp theo: Thân trên A" })).toBeInTheDocument();

  // Starting from the short card starts the short plan.
  fireEvent.click(screen.getByRole("button", { name: "Bận? Buổi ngắn 25 phút" }));
  expect(await screen.findByText("2 bài · khoảng 25 phút")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Bắt đầu" }));
  await waitFor(async () => expect(await db.outbox.count()).toBe(1));
  const op = (await db.outbox.toArray())[0]?.op;
  expect(op).toMatchObject({ op: "session.start", plan: SHORT });
});

it("shows why a short session failed to load and goes back to the normal one", async () => {
  cacheOwner();
  const fetchMock = mockFetch({ "/api/sessions/next": [200, { slotKey: "upper_a", plan: PLAN }] });
  const base = fetchMock.getMockImplementation();
  if (!base) throw new Error("no fetch mock");
  fetchMock.mockImplementation(async (input, init) => {
    if (String(input).includes("minutes=25")) throw new TypeError("Failed to fetch");
    return base(input, init);
  });
  renderAt("/");
  fireEvent.click(await screen.findByRole("button", { name: "Bận? Buổi ngắn 25 phút" }));
  expect(
    await screen.findByText("Không tải được buổi ngắn. Kiểm tra kết nối mạng rồi thử lại."),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Buổi bình thường" }));
  expect(await screen.findByText("2 bài · khoảng 55 phút")).toBeInTheDocument();
});

/** The next session online: the normal plan, and SHORT for `?minutes=25`. */
function mockNextWithShort() {
  const fetchMock = mockFetch({ "/api/sessions/next": [200, { slotKey: "upper_a", plan: PLAN }] });
  const base = fetchMock.getMockImplementation();
  if (!base) throw new Error("no fetch mock");
  fetchMock.mockImplementation(async (input, init) =>
    String(input).includes("minutes=25")
      ? new Response(JSON.stringify({ slotKey: "upper_a", plan: SHORT }), { status: 200 })
      : base(input, init),
  );
}

it("offers the 25-minute session offline, as in a gym basement, once Hôm nay opened online", async () => {
  cacheOwner();
  mockNextWithShort();
  const first = renderAt("/");
  expect(await screen.findByText("2 bài · khoảng 55 phút")).toBeInTheDocument();
  first.unmount();

  // No signal at all: the plan and its 25-minute version come from this device.
  onlineManager.setOnline(false);
  mockFetch({});
  const { router } = renderAt("/");
  expect(await screen.findByText(/^Kế hoạch đã lưu lúc \d\d:\d\d$/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Bận? Buổi ngắn 25 phút" }));
  expect(await screen.findByText("2 bài · khoảng 25 phút")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Bắt đầu" }));
  expect(await screen.findByRole("heading", { name: "Thân trên A (ngắn)" })).toBeInTheDocument();
  const db = openUserDb("u1");
  const rows = await db.outbox.toArray();
  expect(rows).toHaveLength(1);
  const op = rows[0]?.op;
  expect(op).toMatchObject({ op: "session.start", slotKey: "upper_a", plan: SHORT });
  expect(router.state.location.pathname).toBe(`/tap/${op?.id}`);
});

it("shows the 25-minute session on a weak signal, where the browser still says online", async () => {
  cacheOwner();
  mockNextWithShort();
  renderAt("/");
  expect(await screen.findByText("2 bài · khoảng 55 phút")).toBeInTheDocument();
  // No "offline" event: the flag stays true while every request fails.
  const fetchMock = mockFetch({});
  fireEvent.click(screen.getByRole("button", { name: "Bận? Buổi ngắn 25 phút" }));
  expect(await screen.findByText("2 bài · khoảng 25 phút")).toBeInTheDocument();
  expect(screen.queryByText(/Không tải được buổi ngắn/)).toBeNull();
  expect(fetchMock.mock.calls.filter(([i]) => String(i).includes("minutes=25"))).toHaveLength(0);
});

it("keeps the 25-minute session when the signal drops with Hôm nay open", async () => {
  cacheOwner();
  mockNextWithShort();
  renderAt("/");
  expect(await screen.findByText("2 bài · khoảng 55 phút")).toBeInTheDocument();
  mockFetch({});
  onlineManager.setOnline(false);
  fireEvent.click(await screen.findByRole("button", { name: "Bận? Buổi ngắn 25 phút" }));
  expect(await screen.findByText("2 bài · khoảng 25 phút")).toBeInTheDocument();
  expect(screen.queryByText(/Không tải được buổi ngắn/)).toBeNull();
});

it("offers no short session offline without one saved for that slot, but starts the saved plan", async () => {
  cacheOwner();
  const db = openUserDb("u1");
  // A 25-minute plan for another slot never stands in for this one.
  await db.cachedPlan.put(
    {
      slotKey: "upper_a",
      plan: PLAN,
      fetchedAt: SAVED_AT,
      short: { slotKey: "lower_a", plan: SHORT },
    },
    "next",
  );
  onlineManager.setOnline(false);
  mockFetch({});
  const { router } = renderAt("/");
  expect(
    await screen.findByRole("heading", { name: "Buổi tiếp theo: Thân trên A" }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Bận? Buổi ngắn 25 phút" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Bắt đầu" }));
  expect(await screen.findByRole("heading", { name: "Thân trên A" })).toBeInTheDocument();
  const op = (await db.outbox.toArray())[0]?.op;
  expect(op).toMatchObject({ op: "session.start", plan: PLAN });
  expect(router.state.location.pathname).toBe(`/tap/${op?.id}`);
});

const EASY: PlannedSession = {
  ...PLAN,
  estimatedMinutes: 45,
  reasons: [{ ruleId: "readiness.easy" }],
};

/** The next session with today's offer; `?easy=1` answers the lighter plan. */
function mockNextWith(readiness: unknown) {
  const fetchMock = mockFetch({
    "/api/sessions/next": [200, { slotKey: "upper_a", plan: PLAN, readiness }],
  });
  const base = fetchMock.getMockImplementation();
  if (!base) throw new Error("no fetch mock");
  fetchMock.mockImplementation(async (input, init) =>
    String(input).includes("easy=1")
      ? new Response(JSON.stringify({ slotKey: "upper_a", plan: EASY, readiness }), {
          status: 200,
        })
      : base(input, init),
  );
  return fetchMock;
}

it("offers a lighter session after a short night, and starts the plan shown", async () => {
  cacheOwner();
  const fetchMock = mockNextWith({ reason: "short_sleep", minutes: 310 });
  renderAt("/");
  expect(await screen.findByText("Đêm qua bạn ngủ 5 giờ 10. Tập nhẹ hơn hôm nay?")).toBeVisible();
  expect(screen.getByText("2 bài · khoảng 55 phút")).toBeInTheDocument();
  // The offer is never saved with the offline plan.
  const db = openUserDb("u1");
  await waitFor(async () => expect(await db.cachedPlan.get("next")).toBeDefined());
  expect(await db.cachedPlan.get("next")).not.toHaveProperty("readiness");

  fireEvent.click(screen.getByRole("button", { name: "Tập nhẹ hơn" }));
  expect(await screen.findByText("2 bài · khoảng 45 phút")).toBeInTheDocument();
  expect(fetchMock.mock.calls.some(([i]) => String(i) === "/api/sessions/next?easy=1")).toBe(true);
  // The lighter plan is not saved as the offline plan either.
  expect((await db.cachedPlan.get("next"))?.plan).toEqual(PLAN);
  fireEvent.click(screen.getByRole("button", { name: "Tập như bình thường" }));
  expect(await screen.findByText("2 bài · khoảng 55 phút")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Tập nhẹ hơn" }));
  expect(await screen.findByText("2 bài · khoảng 45 phút")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Bắt đầu" }));
  await waitFor(async () => expect(await db.outbox.count()).toBe(1));
  expect((await db.outbox.toArray())[0]?.op).toMatchObject({ op: "session.start", plan: EASY });
});

it("says so on a day marked ill, and the short session can be lighter too", async () => {
  cacheOwner();
  const fetchMock = mockNextWith({ reason: "sick" });
  renderAt("/");
  expect(
    await screen.findByText("Hôm nay bạn đánh dấu ốm. Tập nhẹ hơn hoặc nghỉ hẳn cũng được."),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Tập nhẹ hơn" }));
  expect(await screen.findByText("2 bài · khoảng 45 phút")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Bận? Buổi ngắn 25 phút" }));
  await waitFor(() =>
    expect(
      fetchMock.mock.calls.some(([i]) => String(i) === "/api/sessions/next?minutes=25&easy=1"),
    ).toBe(true),
  );
});

it("offers no lighter session without a reason today", async () => {
  cacheOwner();
  mockNextWith(null);
  renderAt("/");
  expect(await screen.findByText("2 bài · khoảng 55 phút")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Tập nhẹ hơn" })).toBeNull();
  expect(screen.queryByText(/Đêm qua bạn ngủ|đánh dấu ốm/)).toBeNull();
});

it("offers no lighter session offline, where the plan comes from the cache", async () => {
  cacheOwner();
  await openUserDb("u1").cachedPlan.put(
    { slotKey: "upper_a", plan: PLAN, fetchedAt: SAVED_AT },
    "next",
  );
  mockFetch({});
  renderAt("/");
  expect(await screen.findByText("Kế hoạch đã lưu lúc 08:30")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Tập nhẹ hơn" })).toBeNull();
});

const SHOULDER: Reason = { ruleId: "pain.skip_joint", params: { joint: "shoulder" } };

it("offers no start on an empty plan, says rest when pain emptied it, and keeps the reason", async () => {
  cacheOwner();
  mockFetch({
    "/api/sessions/next": [
      200,
      {
        slotKey: "upper_a",
        plan: { ...PLAN, exercises: [], estimatedMinutes: 0, reasons: [SHOULDER] },
      },
    ],
  });
  renderAt("/");
  await screen.findByText(/Bài nào cũng dùng tới chỗ đang đau, nên hôm nay nghỉ/u);
  expect(screen.queryByRole("button", { name: "Bắt đầu" })).toBeNull();
  expect(screen.queryByText(/0 bài/u)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Cách Forge chọn buổi tập này" }));
  await screen.findByText("Tránh khớp đang đau");
});

it("says the equipment, not pain, when nothing fits and no pain is why", async () => {
  cacheOwner();
  mockFetch({
    "/api/sessions/next": [
      200,
      {
        slotKey: "upper_a",
        plan: {
          ...PLAN,
          exercises: [],
          estimatedMinutes: 0,
          reasons: [{ ruleId: "equipment.missing" }],
        },
      },
    ],
  });
  renderAt("/");
  await screen.findByText(/Dụng cụ của bạn chưa đủ/u);
  expect(screen.queryByRole("button", { name: "Bắt đầu" })).toBeNull();
});

it("lifts a joint's block from the card, after asking, and plans again", async () => {
  cacheOwner();
  let plan: PlannedSession = { ...PLAN, reasons: [SHOULDER] };
  const ops: SyncOp[] = [];
  mockFetch({
    "/api/sessions/next": () => [200, { slotKey: "upper_a", plan }],
    "/api/sync": (init?: RequestInit) => {
      const sent = JSON.parse(String(init?.body)).ops as SyncOp[];
      ops.push(...sent);
      plan = PLAN;
      return [200, { applied: sent.length, duplicates: 0, rejected: [] }];
    },
  });
  renderAt("/");
  fireEvent.click(await screen.findByRole("button", { name: "Hết đau vai hoặc bấm nhầm?" }));
  const sheet = await screen.findByRole("dialog", { name: "Thôi tránh vai?" });
  // Nothing goes until it is confirmed.
  expect(ops).toEqual([]);
  fireEvent.click(within(sheet).getByRole("button", { name: "Thôi tránh" }));
  await waitFor(() =>
    expect(ops).toEqual([expect.objectContaining({ op: "pain.clear", site: "shoulder" })]),
  );
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "Hết đau vai hoặc bấm nhầm?" })).toBeNull(),
  );
});
