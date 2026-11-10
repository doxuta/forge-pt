import { exerciseById } from "@forge/content";
import type { PlannedExercise, PlannedSession, PlannedSet, SyncOp } from "@forge/engine";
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
