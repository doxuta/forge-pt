import type { PlannedExercise, PlannedSession } from "@forge/engine";
import { onlineManager } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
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
  expect(await screen.findByText("Buổi tiếp theo: Thân trên A")).toBeInTheDocument();
  expect(screen.getByText("Kế hoạch đã lưu lúc 08:30")).toBeInTheDocument();
  expect(screen.getByText("Khoảng 55 phút · 2 bài")).toBeInTheDocument();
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
  expect(await screen.findByText("Buổi tiếp theo: Thân trên A")).toBeInTheDocument();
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

it("enqueues session.start with a client UUID when starting", async () => {
  cacheOwner();
  mockFetch({ "/api/sessions/next": [200, { slotKey: "upper_a", plan: PLAN }] });
  const { router } = renderAt("/");
  expect(await screen.findByText("Buổi tiếp theo: Thân trên A")).toBeInTheDocument();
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
  expect(await screen.findByText("Buổi tiếp theo: Thân trên A")).toBeInTheDocument();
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
        : [409, { error: "http_error", message: "Chưa có chương trình tập" }],
    "/api/program": () => {
      hasProgram = true;
      return [200, { programId: "p1", templateKey: "ul4" }];
    },
  });
  renderAt("/");
  fireEvent.click(await screen.findByRole("button", { name: "Tạo giáo án" }));
  expect(await screen.findByText("Buổi tiếp theo: Thân trên A")).toBeInTheDocument();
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
  expect(screen.queryByText("Buổi tiếp theo: Thân trên A")).not.toBeInTheDocument();
});

it("falls back to the saved plan when the server errors", async () => {
  cacheOwner();
  await openUserDb("u1").cachedPlan.put(
    { slotKey: "upper_a", plan: PLAN, fetchedAt: SAVED_AT },
    "next",
  );
  mockFetch({ "/api/sessions/next": [502, {}] });
  renderAt("/");
  expect(await screen.findByText("Buổi tiếp theo: Thân trên A")).toBeInTheDocument();
  expect(screen.getByText("Kế hoạch đã lưu lúc 08:30")).toBeInTheDocument();
});

it("keeps the Hôm nay links and buttons", async () => {
  cacheOwner();
  mockFetch({ "/api/sessions/next": [200, { slotKey: "upper_a", plan: PLAN }] });
  renderAt("/");
  expect(await screen.findByRole("button", { name: "Vì sao buổi này?" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Ghi buổi thể thao" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Kế hoạch tuần" })).toHaveAttribute("href", "/tuan-nay");
  expect(screen.getByRole("link", { name: "Tiến độ" })).toHaveAttribute("href", "/tien-do");
  expect(screen.getByRole("link", { name: "Cài đặt" })).toHaveAttribute("href", "/cai-dat");
  expect(screen.getByRole("link", { name: "Thử đồng hồ nghỉ" })).toHaveAttribute(
    "href",
    "/thu-nghiem",
  );
  expect(screen.getByRole("button", { name: "Đăng xuất" })).toBeInTheDocument();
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
  expect(await screen.findByText("Buổi tiếp theo: Thân trên A")).toBeInTheDocument();
});
