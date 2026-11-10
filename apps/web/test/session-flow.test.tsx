import { exerciseById } from "@forge/content";
import type {
  PlannedExercise,
  PlannedSession,
  PlannedSet,
  SessionDetail,
  SyncOp,
} from "@forge/engine";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { type ActiveSession, openUserDb } from "../src/data/db.ts";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { buzz } from "../src/lib/beep.ts";
import { FakeAudioContext, fakeAudio, mockFetch, renderAt, resetFakeAudio } from "./utils.tsx";

// The workout flow as the 2026-11-11 tour walked it (flows-walked.txt findings 2, 7, 8, 9, 11, 13):
// a set logged in two taps, one tap to the next exercise, a session left open is asked about.

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };
const BENCH = "barbell-bench-press"; // external, 6–10 reps
const DB_BENCH = "dumbbell-bench-press";
const MACHINE = "chest-press-machine";
const PUSH_UP = "push-up"; // bodyweight
const BOX_JUMP = "box-jump"; // plyometric
const MIN = 60_000;
const HOUR = 60 * MIN;

const nameOf = (id: string) => exerciseById(id)?.nameVi ?? id;

const sets = (n: number, targetRir: number | null, loadKg: number | null): PlannedSet[] =>
  Array.from({ length: n }, () => ({ targetReps: [6, 10], targetRir, loadKg }));

const item = (
  exerciseId: string,
  s: PlannedSet[],
  over: Partial<PlannedExercise> = {},
): PlannedExercise => ({
  itemKey: "upper_a:0",
  exerciseId,
  role: "main",
  sets: s,
  restSec: 120,
  substitutes: [],
  reasons: [],
  ...over,
});

const planOf = (exercises: PlannedExercise[]): PlannedSession => ({
  templateKey: "ul4",
  slotKey: "upper_a",
  nameVi: "Thân trên A",
  exercises,
  estimatedMinutes: 55,
  deload: false,
  reasons: [],
});

type Log = ActiveSession["logs"][number];
const logged = (sessionId: string, at: number, over: Partial<Log> = {}): Log => ({
  id: crypto.randomUUID(),
  sessionId,
  itemKey: "upper_a:0",
  exerciseId: BENCH,
  setIndex: 0,
  loadKg: 80,
  reps: 8,
  rir: 2,
  pain: null,
  isWarmup: false,
  swappedFrom: null,
  completedAt: new Date(at).toISOString(),
  ...over,
});

/** A session in progress on this device, started `ago` ms back, with the logs `make` gives. */
async function seed(
  plan: PlannedSession,
  ago = 20 * MIN,
  make: (sessionId: string) => Partial<ActiveSession> = () => ({}),
) {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  const sessionId = crypto.randomUUID();
  const active: ActiveSession = {
    sessionId,
    slotKey: plan.slotKey,
    templateKey: plan.templateKey,
    plan,
    startedAt: new Date(Date.now() - ago).toISOString(),
    logs: [],
    swaps: {},
    nextLoads: {},
    pendingPain: null,
    restStartedAt: null,
    ...make(sessionId),
  };
  const db = openUserDb("u1");
  await db.activeSession.put(active, "current");
  mockFetch({}); // no signal: every request fails and ops stay queued
  return { db, sessionId };
}

/** Opens the workout screen on one exercise's page (`bai`), or on the overview (null). */
async function open(
  plan: PlannedSession,
  bai: string | null = plan.exercises[0]?.itemKey ?? null,
  ago?: number,
  make?: (sessionId: string) => Partial<ActiveSession>,
) {
  const seeded = await seed(plan, ago, make);
  const rendered = renderAt(
    `/tap/${seeded.sessionId}${bai ? `?bai=${encodeURIComponent(bai)}` : ""}`,
  );
  const shown = plan.exercises.find((e) => e.itemKey === bai);
  await screen.findByRole("heading", { name: shown ? nameOf(shown.exerciseId) : "Thân trên A" });
  return { ...seeded, ...rendered };
}

const kgInput = () => screen.getByLabelText<HTMLInputElement>("Tạ (kg)");
const repsInput = () => screen.getByLabelText<HTMLInputElement>("Số lần");
const doneButton = () => screen.getByRole("button", { name: "Xong hiệp" });
const pickRir = (label: string) =>
  fireEvent.click(
    within(screen.getByRole("group", { name: "Còn làm thêm được mấy lần?" })).getByRole("button", {
      name: label,
    }),
  );

async function opsOf<K extends SyncOp["op"]>(db: ReturnType<typeof openUserDb>, op: K) {
  return (await db.outbox.toArray())
    .map((r) => r.op)
    .filter((o): o is Extract<SyncOp, { op: K }> => o.op === op);
}

async function waitForSetLogs(db: ReturnType<typeof openUserDb>, n: number) {
  await waitFor(async () => expect(await opsOf(db, "set.log")).toHaveLength(n));
  return opsOf(db, "set.log");
}

beforeEach(() => {
  resetFakeAudio();
});

afterEach(() => {
  vi.useRealTimers();
});

it("starts the first set with last time's reps, so two taps log it", async () => {
  const withLast = sets(2, 2, 80).map((s) => ({ ...s, lastReps: 8 }));
  const { db } = await open(planOf([item(BENCH, withLast)]));
  expect(kgInput()).toHaveValue("80");
  expect(repsInput()).toHaveValue("8");
  pickRir("2");
  fireEvent.click(doneButton());
  const [log] = await waitForSetLogs(db, 1);
  expect(log).toMatchObject({ loadKg: 80, reps: 8, rir: 2 });
});

it("starts the reps at the bottom of the range when there is no last time", async () => {
  await open(
    planOf([
      item(BENCH, sets(2, 2, 80)),
      item(BOX_JUMP, [{ targetReps: [3, 5], targetRir: null, loadKg: null }], {
        itemKey: "upper_a:plyo:0",
        role: "plyo",
      }),
    ]),
  );
  expect(repsInput()).toHaveValue("6");
  fireEvent.click(screen.getByRole("button", { name: "Quay lại" }));
  fireEvent.click(await screen.findByRole("button", { name: `Mở bài ${nameOf(BOX_JUMP)}` }));
  await screen.findByRole("heading", { name: nameOf(BOX_JUMP) });
  // A jump has nothing else to pick: one tap.
  expect(repsInput()).toHaveValue("3");
  expect(doneButton()).toBeEnabled();
});

it("puts the sets right under the photos, and keeps the bar's title clear of its buttons", async () => {
  await open(planOf([item(BENCH, sets(2, 2, 80))]));
  const follows = (a: Element, b: Element) =>
    (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  const setsTitle = screen.getByRole("heading", { name: "Hiệp" });
  const howTo = screen.getByRole("heading", { name: "Cách làm" });
  expect(follows(setsTitle, howTo)).toBe(true);
  expect(follows(doneButton(), howTo)).toBe(true);
  expect(follows(doneButton(), screen.getByRole("link", { name: /^Mở trên YouTube/ }))).toBe(true);
  // The small title sits in the row between the back button and the buttons on the right and
  // cuts off there; centred, it ran under them.
  const title = document.querySelector(".k-navbar .truncate");
  expect(title).toHaveTextContent(nameOf(BENCH));
  expect(title?.parentElement).toHaveClass("min-w-0", "flex-1");
  expect(title?.parentElement).not.toHaveClass("absolute");
});

it("offers the next exercise in one tap after an exercise's last set, then the end", async () => {
  const { db } = await open(
    planOf([item(BENCH, sets(1, 2, 80)), item(DB_BENCH, sets(1, 2, 30), { itemKey: "upper_a:1" })]),
  );
  expect(screen.queryByRole("button", { name: /^Bài tiếp/ })).not.toBeInTheDocument();
  pickRir("2");
  fireEvent.click(doneButton());
  await waitForSetLogs(db, 1);
  fireEvent.click(await screen.findByRole("button", { name: `Bài tiếp: ${nameOf(DB_BENCH)}` }));
  await screen.findByRole("heading", { name: nameOf(DB_BENCH) });
  expect(kgInput()).toHaveValue("30");
  pickRir("2");
  fireEvent.click(doneButton());
  await waitForSetLogs(db, 2);
  // Nothing left to do: the same place ends the session.
  fireEvent.click(await screen.findByRole("button", { name: "Kết thúc buổi tập" }));
  expect(screen.queryByRole("button", { name: /^Bài tiếp/ })).not.toBeInTheDocument();
  expect(await screen.findByRole("region", { name: "Tóm tắt buổi tập" })).toBeInTheDocument();
});

it("skips a ticked exercise and wraps to an earlier one for Bài tiếp", async () => {
  const plan = planOf([
    item(BENCH, sets(1, 2, 80)),
    item(DB_BENCH, sets(1, 2, 30), { itemKey: "upper_a:1" }),
    item(MACHINE, sets(1, 2, 40), { itemKey: "upper_a:2" }),
  ]);
  await open(plan, "upper_a:1", undefined, () => ({ ticks: { "upper_a:2": true } }));
  pickRir("2");
  fireEvent.click(doneButton());
  expect(
    await screen.findByRole("button", { name: `Bài tiếp: ${nameOf(BENCH)}` }),
  ).toBeInTheDocument();
});

it("names the lift a set was done on once its exercise is swapped away, and locks that set", async () => {
  await open(planOf([item(BENCH, sets(3, 2, 80), { substitutes: [PUSH_UP] })]));
  pickRir("2");
  fireEvent.click(doneButton());
  await screen.findByText("Xong: 80 kg × 6 · còn dư 2 lần");
  fireEvent.click(screen.getByRole("button", { name: "Đổi bài" }));
  fireEvent.click(
    within(screen.getByRole("dialog", { name: "Đổi bài" })).getByRole("button", {
      name: nameOf(PUSH_UP),
    }),
  );
  await screen.findByRole("heading", { name: nameOf(PUSH_UP) });
  expect(
    screen.getByText(`Xong với ${nameOf(BENCH)}: 80 kg × 6 · còn dư 2 lần`),
  ).toBeInTheDocument();
  expect(screen.queryByText("Xong: 80 kg × 6 · còn dư 2 lần")).not.toBeInTheDocument();
  // A push-up's editor has no kg field: saving the bench set through it would wipe its 80 kg.
  expect(screen.queryByRole("button", { name: /^Hiệp 1/ })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /^Hiệp 2/ })).toHaveAttribute("aria-expanded", "true");
});

it("does not count an exercise ticked with no set logged as done, and says it was skipped", async () => {
  await open(
    planOf([item(BENCH, sets(2, 2, 80)), item(DB_BENCH, sets(1, 2, 30), { itemKey: "upper_a:1" })]),
    null,
  );
  const tick = screen.getByRole("button", { name: `Xong bài – ${nameOf(BENCH)}` });
  fireEvent.click(tick);
  await waitFor(() => expect(tick).toHaveAttribute("aria-pressed", "true"));
  expect(screen.getByText(/^0\/2 bài xong · \d+ phút$/)).toBeInTheDocument();
  expect(screen.getByText("Bỏ qua, chưa ghi hiệp nào")).toBeInTheDocument();
});

/** Lets the countdown's repaint interval start (a passive effect) before the clock is advanced. */
async function intervalStarted() {
  for (let i = 0; i < 500 && vi.getTimerCount() === 0; i++)
    await new Promise((r) => setTimeout(r, 10));
  expect(vi.getTimerCount()).toBeGreaterThan(0);
}

function stubVibrate() {
  const vibrate = vi.fn(() => true);
  Object.defineProperty(navigator, "vibrate", { value: vibrate, configurable: true });
  return vibrate;
}

it("keeps Hết giờ nghỉ on the bar once the rest ends, with one beep and one buzz, until the next set", async () => {
  vi.stubGlobal("AudioContext", FakeAudioContext);
  const vibrate = stubVibrate();
  await open(planOf([item(BENCH, sets(3, 2, 80))]));
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
  pickRir("2");
  fireEvent.click(doneButton());
  expect(await screen.findByText("Nghỉ 2:00", {}, { timeout: 5000 })).toBeInTheDocument();
  await intervalStarted();
  await act(async () => {
    vi.advanceTimersByTime(120_000);
  });
  const over = screen.getByText("Hết giờ nghỉ");
  expect(over).toHaveAttribute("role", "status");
  // Not a colour alone: a filled pill in the bar, beside Dừng khẩn cấp.
  expect(over).toHaveClass("bg-text", "text-bg", "rounded-full");
  expect(over.closest(".fixed")).toBe(
    screen.getByRole("button", { name: "Dừng khẩn cấp" }).closest(".fixed"),
  );
  expect(screen.queryByRole("button", { name: "Bỏ qua nghỉ" })).not.toBeInTheDocument();
  expect(fakeAudio.oscillators).toHaveLength(1);
  expect(vibrate).toHaveBeenCalledTimes(1);
  // Minutes later it still says so, and makes no more noise.
  await act(async () => {
    vi.advanceTimersByTime(5 * 60_000);
  });
  expect(screen.getByText("Hết giờ nghỉ")).toBeInTheDocument();
  expect(vibrate).toHaveBeenCalledTimes(1);
  // The next set starts a new rest.
  pickRir("2");
  fireEvent.click(doneButton());
  expect(await screen.findByText("Nghỉ 2:00", {}, { timeout: 5000 })).toBeInTheDocument();
  expect(screen.queryByText("Hết giờ nghỉ")).not.toBeInTheDocument();
});

it("says Hết giờ nghỉ without a sound for a rest that ran out while the app was closed", async () => {
  vi.stubGlobal("AudioContext", FakeAudioContext);
  const vibrate = stubVibrate();
  await open(planOf([item(BENCH, sets(3, 2, 80))]), undefined, undefined, (id) => ({
    logs: [logged(id, Date.now() - 10 * MIN)],
    restStartedAt: Date.now() - 10 * MIN,
  }));
  expect(screen.getByText("Hết giờ nghỉ")).toBeInTheDocument();
  expect(vibrate).not.toHaveBeenCalled();
  expect(fakeAudio.oscillators).toHaveLength(0);
});

it("starts no rest after the session's last set", async () => {
  const { db } = await open(planOf([item(BENCH, sets(1, 2, 80))]));
  pickRir("2");
  fireEvent.click(doneButton());
  await waitForSetLogs(db, 1);
  await screen.findByText("Xong hết các hiệp rồi.");
  expect(screen.queryByRole("timer")).not.toBeInTheDocument();
  expect(screen.queryByText("Hết giờ nghỉ")).not.toBeInTheDocument();
});

it("survives a browser with no vibration (iOS)", async () => {
  Object.defineProperty(navigator, "vibrate", { value: undefined, configurable: true });
  expect(buzz()).toBe(false);
});

// A workout left open (tour finding 2): started 7 hours ago, its one set 6 h 30 ago.
const leftOpen = (id: string) => ({ logs: [logged(id, Date.now() - 6.5 * HOUR)] });
const twoSets = () => planOf([item(BENCH, sets(2, 2, 80))]);
const idleDialog = () => screen.queryByRole("dialog", { name: "Buổi tập còn dở" });

it("asks about a session whose last set is hours old, and ends it at that set", async () => {
  const { db, sessionId, router } = await open(twoSets(), null, 7 * HOUR, leftOpen);
  const ask = idleDialog() as HTMLElement;
  expect(ask).toBeInTheDocument();
  expect(ask).toHaveAttribute("aria-modal", "true");
  expect(within(ask).getByText(/^Buổi này mở từ \d\d:\d\d ngày \d+\/\d+, hiệp cuối ghi lúc/)).toBe(
    within(ask).getByText(/35 phút\.$/),
  );
  // 30 minutes of training and 5 to wrap up, never the 6-hour cap.
  expect(screen.getByText("0/1 bài xong · 35 phút")).toBeInTheDocument();
  expect(document.body.textContent).not.toMatch(/360 phút|420 phút/);

  fireEvent.click(within(ask).getByRole("button", { name: "Kết thúc và lưu" }));
  const summary = await screen.findByRole("region", { name: "Tóm tắt buổi tập" });
  expect(within(summary).getByText("35 phút")).toBeInTheDocument();
  expect(idleDialog()).not.toBeInTheDocument();
  const sheet = screen.getByRole("dialog", { name: "Kết thúc buổi" });
  fireEvent.click(
    within(within(sheet).getByRole("group", { name: "Buổi tập nặng cỡ nào? (1–10)" })).getByRole(
      "button",
      { name: "7" },
    ),
  );
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu buổi tập" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  const last = Date.parse((await db.activeSession.get("last"))?.logs[0]?.completedAt as string);
  expect(await opsOf(db, "session.finish")).toMatchObject([
    { id: sessionId, finishedAt: new Date(last + 5 * MIN).toISOString(), srpe: 7 },
  ]);
});

it("asks again when the finish sheet is closed without saving", async () => {
  await open(twoSets(), null, 7 * HOUR, leftOpen);
  fireEvent.click(
    within(idleDialog() as HTMLElement).getByRole("button", { name: "Kết thúc và lưu" }),
  );
  const sheet = await screen.findByRole("dialog", { name: "Kết thúc buổi" });
  fireEvent.click(within(sheet).getByRole("button", { name: "Đóng" }));
  await waitFor(() => expect(idleDialog()).toBeInTheDocument());
});

it("Tập tiếp counts the stop as a pause, so the minutes go on from where they were", async () => {
  const { db, sessionId } = await open(twoSets(), "upper_a:0", 7 * HOUR, leftOpen);
  fireEvent.click(within(idleDialog() as HTMLElement).getByRole("button", { name: "Tập tiếp" }));
  await waitFor(() => expect(idleDialog()).not.toBeInTheDocument());
  const cur = (await db.activeSession.get("current")) as ActiveSession;
  // Everything since the last set and its 5 minutes: 6 h 25.
  const stop = 6.5 * HOUR - 5 * MIN;
  expect(Math.abs((cur.pausedMs ?? 0) - stop)).toBeLessThan(MIN);
  expect(cur.resumedAt).toBeGreaterThan(Date.now() - MIN);
  expect(await opsOf(db, "session.resume")).toEqual([
    { op: "session.resume", id: sessionId, at: expect.any(String), pausedMs: cur.pausedMs },
  ]);
  // Not asked again on the way back to the list, and the session reads 35 minutes, not 420.
  fireEvent.click(screen.getByRole("button", { name: "Quay lại" }));
  expect(await screen.findByText("0/1 bài xong · 35 phút")).toBeInTheDocument();
  expect(idleDialog()).not.toBeInTheDocument();
});

it("asks nothing of a session trained on a moment ago, nor of one with no set at all", async () => {
  const first = await open(twoSets(), null, 3 * HOUR, (id) => ({
    logs: [logged(id, Date.now() - 10 * MIN)],
  }));
  expect(screen.getByText("0/1 bài xong · 180 phút")).toBeInTheDocument();
  expect(idleDialog()).not.toBeInTheDocument();
  first.unmount();
  // Nothing logged in 3 hours: no minutes to speak of, and the usual way out (Huỷ buổi).
  await open(twoSets(), null, 3 * HOUR);
  expect(screen.getByText("0/1 bài xong")).toBeInTheDocument();
  expect(idleDialog()).not.toBeInTheDocument();
});

it("says on Hôm nay since when the session has been open", async () => {
  localStorage.setItem("forge.hasProfile.u1", "1");
  await seed(twoSets(), 7 * HOUR, leftOpen);
  renderAt("/");
  expect(
    await screen.findByText(
      /^Buổi này mở từ \d\d:\d\d ngày \d+\/\d+, hiệp cuối ghi lúc \d\d:\d\d\. Bấm nút phát để kết thúc và lưu, hoặc tập tiếp\.$/,
    ),
  ).toBeInTheDocument();
  expect(screen.queryByText("Bạn đang tập dở. Bấm nút phát để tập tiếp.")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Tiếp tục buổi đang tập" }));
  // The player asks the question itself.
  await waitFor(() => expect(idleDialog()).toBeInTheDocument());
});

// A session open on the server with no copy on this phone (tour finding 6).
it("resumes the session the server has open instead of starting a second one", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  const db = openUserDb("u1");
  const id = crypto.randomUUID();
  const plan = twoSets();
  const startedAt = new Date(Date.now() - 20 * MIN).toISOString();
  const { itemKey: _, ...sent } = logged(id, Date.now() - 10 * MIN);
  const detail: SessionDetail = {
    id,
    slotKey: plan.slotKey,
    templateKey: plan.templateKey,
    status: "in_progress",
    startedAt,
    finishedAt: null,
    pausedMs: 0,
    plan,
    logs: [sent],
    records: [],
    editable: true,
    setsEditable: true,
  };
  const next = {
    slotKey: "lower_a",
    offered: "lower_a",
    plan: { ...plan, slotKey: "lower_a", nameVi: "Thân dưới A" },
    readiness: null,
    open: { id, nameVi: "Thân trên A", startedAt },
  };
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/sessions/next": [200, next],
    [`/api/sessions/${id}`]: [200, detail],
  });
  const { router } = renderAt("/");
  const resume = await screen.findByRole("button", { name: "Tiếp tục buổi đang tập" });
  expect(screen.getByRole("heading", { name: "Buổi đang tập: Thân trên A" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Bắt đầu" })).not.toBeInTheDocument();
  fireEvent.click(resume);
  await waitFor(() => expect(router.state.location.pathname).toBe(`/tap/${id}`));
  expect(await screen.findByText("0/1 bài xong · 20 phút")).toBeInTheDocument();
  const cur = (await db.activeSession.get("current")) as ActiveSession;
  expect(cur).toMatchObject({
    sessionId: id,
    startedAt,
    logs: [{ itemKey: "upper_a:0", reps: 8 }],
  });
  expect(await opsOf(db, "session.start")).toEqual([]);
});

it("says so when the open session cannot be loaded, and still starts none", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  const db = openUserDb("u1");
  const id = crypto.randomUUID();
  const plan = twoSets();
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/sessions/next": [
      200,
      {
        slotKey: "upper_a",
        offered: "upper_a",
        plan,
        readiness: null,
        open: { id, nameVi: "Thân trên A", startedAt: new Date().toISOString() },
      },
    ],
  });
  renderAt("/");
  fireEvent.click(await screen.findByRole("button", { name: "Tiếp tục buổi đang tập" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Không tải được buổi đang tập. Thử lại.",
  );
  expect(await db.activeSession.get("current")).toBeUndefined();
});
