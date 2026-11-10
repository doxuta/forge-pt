import { exerciseById } from "@forge/content";
import type { PlannedExercise, PlannedSession, PlannedSet, SyncOp } from "@forge/engine";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SetRow } from "../src/components/SetRow.tsx";
import { type ActiveSession, openUserDb } from "../src/data/db.ts";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { setLangForTest, t } from "../src/lib/i18n.ts";
import {
  FakeAudioContext,
  fakeAudio,
  fakeWakeLock,
  mockFetch,
  renderAt,
  resetFakeAudio,
} from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };

const BENCH = "barbell-bench-press"; // external, 2.5 kg steps, 6–10 reps
const DB_BENCH = "dumbbell-bench-press";
const MACHINE = "chest-press-machine";
const PUSH_UP = "push-up"; // bodyweight
const BOX_JUMP = "box-jump"; // plyometric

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
  reasons: [{ ruleId: "rir.target", params: { rir: 2 } }],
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

async function seed(plan: PlannedSession, startedAt = "2026-10-28T01:00:00.000Z") {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  const sessionId = crypto.randomUUID();
  const active: ActiveSession = {
    sessionId,
    slotKey: plan.slotKey,
    templateKey: plan.templateKey,
    plan,
    startedAt,
    logs: [],
    swaps: {},
    nextLoads: {},
    pendingPain: null,
    restStartedAt: null,
  };
  const db = openUserDb("u1");
  await db.activeSession.put(active, "current");
  await db.cachedPlan.put({ slotKey: plan.slotKey, plan, fetchedAt: Date.now() }, "next");
  mockFetch({}); // the gym has no signal: every request fails and ops stay queued
  return { db, sessionId };
}

/** Opens the workout screen on one exercise's page (the first by default). */
async function open(
  plan: PlannedSession,
  bai: string | null = plan.exercises[0]?.itemKey ?? null,
  startedAt?: string,
) {
  const seeded = await seed(plan, startedAt);
  const rendered = renderAt(
    `/tap/${seeded.sessionId}${bai ? `?bai=${encodeURIComponent(bai)}` : ""}`,
  );
  const first = plan.exercises.find((e) => e.itemKey === bai) ?? plan.exercises[0];
  await screen.findByRole("heading", {
    name: bai && first ? nameOf(first.exerciseId) : "Thân trên A",
  });
  return { ...seeded, ...rendered };
}

const kgInput = () => screen.getByLabelText<HTMLInputElement>("Tạ (kg)");
const repsInput = () => screen.getByLabelText<HTMLInputElement>("Số lần");
const doneButton = () => screen.getByRole("button", { name: "Xong hiệp" });
const type = (input: HTMLElement, value: string) => fireEvent.change(input, { target: { value } });
const pickRir = (label: string) =>
  fireEvent.click(
    within(screen.getByRole("group", { name: "Còn làm thêm được mấy lần?" })).getByRole("button", {
      name: label,
    }),
  );

async function logSet(v: { kg?: string; reps: string; rir?: string }) {
  if (v.kg !== undefined) type(kgInput(), v.kg);
  type(repsInput(), v.reps);
  if (v.rir !== undefined) pickRir(v.rir);
  fireEvent.click(doneButton());
}

async function outboxOps(db: ReturnType<typeof openUserDb>, op: SyncOp["op"]) {
  return (await db.outbox.toArray()).map((r) => r.op).filter((o) => o.op === op);
}

async function waitForSetLogs(db: ReturnType<typeof openUserDb>, n: number) {
  let logs: SyncOp[] = [];
  await waitFor(async () => {
    logs = await outboxOps(db, "set.log");
    expect(logs).toHaveLength(n);
  });
  return logs as Extract<SyncOp, { op: "set.log" }>[];
}

beforeEach(() => {
  resetFakeAudio();
});

afterEach(() => {
  vi.useRealTimers();
});

it("logs 62,5 kg as 62.5", async () => {
  const { db, sessionId } = await open(planOf([item(BENCH, sets(2, 2, 60))]));
  expect(kgInput()).toHaveAttribute("type", "text");
  expect(kgInput()).toHaveAttribute("inputmode", "decimal");
  await logSet({ kg: "62,5", reps: "8", rir: "2" });

  const [log] = await waitForSetLogs(db, 1);
  expect(log).toMatchObject({
    sessionId,
    exerciseId: BENCH,
    setIndex: 0,
    loadKg: 62.5,
    reps: 8,
    rir: 2,
    pain: null,
    isWarmup: false,
    swappedFrom: null,
  });
  const active = await db.activeSession.get("current");
  expect(active?.logs).toMatchObject([{ id: log?.id, itemKey: "upper_a:0", loadKg: 62.5 }]);
  expect(active?.restStartedAt).toEqual(expect.any(Number));
  // The rest starts with the set and can be skipped.
  expect(await screen.findByText("Nghỉ 2:00")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Bỏ qua nghỉ" }));
  await waitFor(() => expect(screen.queryByText(/^Nghỉ /)).not.toBeInTheDocument());
});

it("keeps Xong hiệp disabled until reps and kg are valid", async () => {
  await open(planOf([item(BENCH, sets(2, 2, null))]));
  expect(
    screen.getByText("Chưa có mức tạ. Chọn mức bạn làm được 6–10 lần mà vẫn còn dư khoảng 3 lần."),
  ).toBeInTheDocument();
  expect(doneButton()).toBeDisabled();
  type(kgInput(), "abc");
  type(repsInput(), "8");
  expect(doneButton()).toBeDisabled();

  type(kgInput(), "40");
  type(repsInput(), "");
  expect(doneButton()).toBeDisabled();
  type(repsInput(), "8,5");
  expect(doneButton()).toBeDisabled();

  type(repsInput(), "8");
  expect(doneButton()).toBeDisabled(); // RIR still missing
  pickRir("2");
  expect(doneButton()).toBeEnabled();
});

const RIR_HINT = "Chọn số lần còn làm thêm được để lưu hiệp.";

it("keeps Xong hiệp disabled on a loaded set until RIR is picked, and says why", async () => {
  const { db } = await open(planOf([item(BENCH, sets(2, 2, 80))]));
  type(repsInput(), "8");
  expect(doneButton()).toBeDisabled();
  expect(doneButton()).toHaveAccessibleDescription(RIR_HINT);
  expect(screen.getByText(RIR_HINT)).toBeInTheDocument();
  pickRir("2");
  expect(doneButton()).toBeEnabled();
  expect(doneButton()).not.toHaveAttribute("aria-describedby");
  expect(screen.queryByText(RIR_HINT)).not.toBeInTheDocument();
  fireEvent.click(doneButton());
  const [log] = await waitForSetLogs(db, 1);
  expect(log).toMatchObject({ loadKg: 80, reps: 8, rir: 2 });
});

it("logs a bodyweight set without RIR", async () => {
  const { db } = await open(
    planOf([item(PUSH_UP, [{ targetReps: [8, 20], targetRir: 2, loadKg: null }])]),
  );
  type(repsInput(), "12");
  expect(doneButton()).toBeEnabled();
  expect(screen.queryByText(RIR_HINT)).not.toBeInTheDocument();
  fireEvent.click(doneButton());
  const [log] = await waitForSetLogs(db, 1);
  expect(log).toMatchObject({ exerciseId: PUSH_UP, loadKg: null, reps: 12, rir: null });
});

it("raises the next set to 85 kg after an easy set at 80 kg", async () => {
  const { db } = await open(planOf([item(BENCH, sets(2, 2, 80))]));
  expect(kgInput().value).toBe("80");
  await logSet({ reps: "8", rir: "4" });
  await waitForSetLogs(db, 1);

  expect(await screen.findByText("Đã chỉnh 80 → 85 kg")).toBeInTheDocument();
  expect(screen.getByText("85 kg · 6–10 lần · còn dư 2 lần")).toBeInTheDocument();
  expect(kgInput().value).toBe("85");
  const active = await db.activeSession.get("current");
  expect(active?.nextLoads["upper_a:0:1"]).toEqual({ loadKg: 85, from: 80, manual: false });
});

it("keeps the load on a deload set done at its own target", async () => {
  const { db } = await open(planOf([item(BENCH, sets(2, 4, 80))]));
  await logSet({ reps: "8", rir: "4" });
  await waitForSetLogs(db, 1);

  expect(await screen.findByText("80 kg · 6–10 lần · còn dư 4 lần")).toBeInTheDocument();
  expect(kgInput().value).toBe("80");
  expect(screen.queryByText(/Đã chỉnh/)).not.toBeInTheDocument();
});

it("resets the load and asks for calibration after a swap", async () => {
  const { db } = await open(
    planOf([item(BENCH, sets(3, 2, 80), { substitutes: [DB_BENCH, MACHINE] })]),
  );
  await logSet({ reps: "8", rir: "4" }); // raises set 2 to 85 kg
  await screen.findByText("Đã chỉnh 80 → 85 kg");

  fireEvent.click(screen.getByRole("button", { name: "Đổi bài" }));
  const sheet = screen.getByRole("dialog", { name: "Đổi bài" });
  fireEvent.click(within(sheet).getByRole("button", { name: nameOf(DB_BENCH) }));

  expect(
    await screen.findByText(
      "Chưa có mức tạ. Chọn mức bạn làm được 6–10 lần mà vẫn còn dư khoảng 3 lần.",
    ),
  ).toBeInTheDocument();
  expect(screen.getAllByText("6–10 lần · còn dư 3 lần")).toHaveLength(2); // both remaining sets
  expect(kgInput().value).toBe("");
  expect(screen.queryByText(/Đã chỉnh/)).not.toBeInTheDocument();
  const active = await db.activeSession.get("current");
  expect(active?.swaps).toEqual({ "upper_a:0": DB_BENCH });
  expect(active?.nextLoads).toEqual({});
});

it("keeps swappedFrom pointing at the originally planned exercise after two swaps", async () => {
  const { db } = await open(
    planOf([item(BENCH, sets(2, 2, 80), { substitutes: [DB_BENCH, MACHINE] })]),
  );
  fireEvent.click(screen.getByRole("button", { name: "Đổi bài" }));
  fireEvent.click(
    within(screen.getByRole("dialog", { name: "Đổi bài" })).getByRole("button", {
      name: nameOf(DB_BENCH),
    }),
  );
  await screen.findByRole("heading", { name: nameOf(DB_BENCH) });
  fireEvent.click(screen.getByRole("button", { name: "Đổi bài" }));
  fireEvent.click(
    within(screen.getByRole("dialog", { name: "Đổi bài" })).getByRole("button", {
      name: nameOf(MACHINE),
    }),
  );
  await screen.findByRole("heading", { name: nameOf(MACHINE) });

  await logSet({ kg: "40", reps: "8", rir: "3" });
  const [log] = await waitForSetLogs(db, 1);
  expect(log).toMatchObject({ exerciseId: MACHINE, swappedFrom: BENCH, setIndex: 0 });
});

it("lists every swap of a plyo item in a sheet that scrolls (spec §4.2)", async () => {
  const jumps = ["broad-jump", "lateral-bound", "squat-jump", "pogo-hops", "split-squat-jump"];
  await open(
    planOf([
      item(BOX_JUMP, [{ targetReps: [3, 5], targetRir: null, loadKg: null }], {
        itemKey: "lower_a:plyo:0",
        role: "plyo",
        substitutes: jumps,
      }),
    ]),
  );
  fireEvent.click(screen.getByRole("button", { name: "Đổi bài" }));
  const sheet = screen.getByRole("dialog", { name: "Đổi bài" });
  // Konsta's sheet clips what overflows it: the title and every choice sit in one scroller.
  const scroller = within(sheet)
    .getByRole("heading", { name: "Đổi bài" })
    .closest(".overflow-y-auto");
  expect(scroller?.className).toMatch(/max-h-/);
  for (const id of jumps)
    expect(scroller).toContainElement(within(sheet).getByRole("button", { name: nameOf(id) }));
});

// registerType "prompt": an old bundle can be handed a plan with a lift its catalog lacks.
it("runs a lift this bundle does not know: named by its id, logged, and swappable", async () => {
  const { db } = await open(
    planOf([
      item("medicine-ball-slam", [{ targetReps: [5, 8], targetRir: null, loadKg: null }], {
        itemKey: "pull_a:plyo:0",
        role: "plyo",
        substitutes: [BOX_JUMP],
      }),
      item("new-core-lift", sets(2, 2, null), { itemKey: "pull_a:fill:0", role: "accessory" }),
    ]),
  );
  expect(screen.getByRole("heading", { name: "medicine-ball-slam" })).toBeInTheDocument();
  await logSet({ reps: "6" });
  await waitForSetLogs(db, 1);
  fireEvent.click(screen.getByRole("button", { name: "Đổi bài" }));
  expect(
    within(screen.getByRole("dialog", { name: "Đổi bài" })).getByRole("button", {
      name: nameOf(BOX_JUMP),
    }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Đóng" }));
  // The unknown lift that is not a jump: read as a loaded one, it asks for kg and RIR.
  fireEvent.click(screen.getByRole("button", { name: "Quay lại" }));
  fireEvent.click(await screen.findByRole("button", { name: "Mở bài new-core-lift" }));
  await screen.findByRole("heading", { name: "new-core-lift" });
  await logSet({ kg: "20", reps: "10", rir: "2" });
  const logs = await waitForSetLogs(db, 2);
  expect(logs.map((l) => [l.exerciseId, l.reps])).toEqual([
    ["medicine-ball-slam", 6],
    ["new-core-lift", 10],
  ]);
});

it("logs a plank and a carry in seconds, with no RIR to pick (spec §4.7)", async () => {
  const secs = (lo: number, hi: number, loadKg: number | null): PlannedSet[] =>
    [0, 1].map(() => ({ targetReps: [lo, hi], targetRir: null, loadKg }));
  const { db } = await open(
    planOf([
      item("front-plank", secs(20, 60, null), { itemKey: "push:fill:0", reasons: [] }),
      item("farmer-carry", secs(30, 60, 20), { itemKey: "push:1", reasons: [] }),
    ]),
  );
  expect(screen.getAllByText("20–60 giây").length).toBeGreaterThan(0);
  type(screen.getByLabelText("Số giây"), "45");
  expect(
    screen.queryByRole("group", { name: "Còn làm thêm được mấy lần?" }),
  ).not.toBeInTheDocument();
  // Past the 100 s the log keeps, Xong hiệp says why it is off.
  type(screen.getByLabelText("Số giây"), "120");
  expect(doneButton()).toBeDisabled();
  expect(screen.getByText("Ghi được tối đa 100 giây.")).toBeInTheDocument();
  type(screen.getByLabelText("Số giây"), "45");
  expect(screen.queryByText("Ghi được tối đa 100 giây.")).not.toBeInTheDocument();
  fireEvent.click(doneButton());
  expect(await screen.findByText("Xong: 45 giây")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Quay lại" }));
  expect(await screen.findByText("2 hiệp · 30–60 giây · 20 kg")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: `Mở bài ${nameOf("farmer-carry")}` }));
  await screen.findByRole("heading", { name: nameOf("farmer-carry") });
  // A carry keeps its kg and saves with no RIR.
  expect(kgInput().value).toBe("20");
  type(screen.getByLabelText("Số giây"), "60");
  expect(doneButton()).toBeEnabled();
  fireEvent.click(doneButton());
  expect(await screen.findByText("Xong: 20 kg × 60 giây")).toBeInTheDocument();
  const logs = await waitForSetLogs(db, 2);
  expect(logs.map((l) => [l.exerciseId, l.loadKg, l.reps, l.rir])).toEqual([
    ["front-plank", null, 45, null],
    ["farmer-carry", 20, 60, null],
  ]);
});

it("carries a carry's typed kg to its next set when the plan has no load", async () => {
  const sets = [0, 1].map(
    (): PlannedSet => ({ targetReps: [30, 60], targetRir: null, loadKg: null }),
  );
  await open(planOf([item("farmer-carry", sets, { itemKey: "pull:1", reasons: [] })]));
  type(kgInput(), "20");
  type(screen.getByLabelText("Số giây"), "45");
  fireEvent.click(doneButton());
  expect(await screen.findByText("Xong: 20 kg × 45 giây")).toBeInTheDocument();
  // Set 2 opens on the same 20 kg, with no "no load yet" hint.
  await waitFor(() => expect(kgInput().value).toBe("20"));
  expect(screen.queryByText(/Chưa có mức tạ/)).not.toBeInTheDocument();
});

it("says so when there is nothing to swap to", async () => {
  await open(planOf([item(BENCH, sets(2, 2, 80))]));
  fireEvent.click(screen.getByRole("button", { name: "Đổi bài" }));
  expect(
    within(screen.getByRole("dialog", { name: "Đổi bài" })).getByText(
      "Không có bài thay phù hợp với dụng cụ của bạn.",
    ),
  ).toBeInTheDocument();
});

it("attaches reported pain to the set and offers Giảm 10% from 6 up", async () => {
  const { db } = await open(planOf([item(BENCH, sets(2, 2, 80))]));
  fireEvent.click(screen.getByRole("button", { name: "Báo đau" }));
  const sheet = screen.getByRole("dialog", { name: "Đau ở mức nào? (0–10)" });
  fireEvent.click(within(sheet).getByRole("button", { name: "5" }));
  await waitFor(() =>
    expect(within(sheet).getByRole("button", { name: "5" })).toHaveAttribute(
      "aria-pressed",
      "true",
    ),
  );
  expect(within(sheet).queryByText("Nên đổi bài hoặc giảm tạ")).not.toBeInTheDocument();
  fireEvent.click(within(sheet).getByRole("button", { name: "7" }));
  expect(await within(sheet).findByText("Nên đổi bài hoặc giảm tạ")).toBeInTheDocument();
  // This plan has no substitute: the sheet says so rather than open an empty list.
  expect(within(sheet).queryByRole("button", { name: "Đổi bài" })).toBeNull();
  expect(
    within(sheet).getByText("Không còn bài thay nào tránh được chỗ đau này."),
  ).toBeInTheDocument();
  await waitFor(async () => expect((await db.activeSession.get("current"))?.pendingPain).toBe(7));

  fireEvent.click(within(sheet).getByRole("button", { name: "Giảm 10%" }));
  // 80 × 0.9 = 72, rounded down to the 2.5 kg step.
  await waitFor(() => expect(kgInput().value).toBe("70"));
  await logSet({ reps: "6", rir: "2" });
  const [log] = await waitForSetLogs(db, 1);
  expect(log).toMatchObject({ loadKg: 70, pain: 7 });
  expect((await db.activeSession.get("current"))?.pendingPain).toBeNull();
});

it("PAIN: asks whether the pain is new or long-standing and logs the answer on the set", async () => {
  const { db } = await open(planOf([item(BENCH, sets(2, 2, 80))]));
  fireEvent.click(screen.getByRole("button", { name: "Báo đau" }));
  const sheet = screen.getByRole("dialog", { name: "Đau ở mức nào? (0–10)" });
  // No question before a level above 0 is picked.
  expect(within(sheet).queryByRole("group", { name: "Đau này mới hay đã lâu?" })).toBeNull();
  fireEvent.click(within(sheet).getByRole("button", { name: "4" }));
  const kind = await within(sheet).findByRole("group", { name: "Đau này mới hay đã lâu?" });

  // New pain: swap away and see a doctor or physio; no "Giảm 10%" to keep loading it.
  fireEvent.click(within(kind).getByRole("radio", { name: /Đau mới/u }));
  expect(
    await within(sheet).findByText(/bác sĩ hoặc chuyên viên vật lý trị liệu/u),
  ).toBeInTheDocument();
  // This item has no substitute at all, so the way out is to drop it.
  expect(within(sheet).getByRole("button", { name: "Bỏ bài này" })).toBeInTheDocument();
  expect(within(sheet).queryByRole("button", { name: "Đổi bài" })).toBeNull();
  expect(within(sheet).queryByRole("button", { name: "Giảm 10%" })).toBeNull();

  // Long-standing pain: modify, do not remove.
  fireEvent.click(within(kind).getByRole("radio", { name: /Đau đã lâu/u }));
  expect(await within(sheet).findByText(/biên độ ngắn hơn/u)).toBeInTheDocument();
  expect(within(sheet).getByRole("button", { name: "Giảm 10%" })).toBeInTheDocument();
  await waitFor(async () =>
    expect(await db.activeSession.get("current")).toMatchObject({
      pendingPain: 4,
      pendingPainKind: "chronic",
    }),
  );
  fireEvent.click(within(sheet).getByRole("button", { name: "Đóng" }));
  await logSet({ reps: "8", rir: "2" });
  const [log] = await waitForSetLogs(db, 1);
  expect(log).toMatchObject({ pain: 4, painKind: "chronic" });
  expect(await db.activeSession.get("current")).toMatchObject({
    pendingPain: null,
    pendingPainKind: null,
  });
});

const LAT_PULLDOWN = "lat-pulldown"; // lats: spares the chest

async function reportPain(level: string, kind: RegExp) {
  fireEvent.click(screen.getByRole("button", { name: "Báo đau" }));
  const sheet = screen.getByRole("dialog", { name: "Đau ở mức nào? (0–10)" });
  fireEvent.click(within(sheet).getByRole("button", { name: level }));
  const group = await within(sheet).findByRole("group", { name: "Đau này mới hay đã lâu?" });
  fireEvent.click(within(group).getByRole("radio", { name: kind }));
  // The answer is saved before the sheet reacts to it.
  await within(sheet).findByText(kind.source.includes("mới") ? /bác sĩ hoặc/u : /biên độ/u);
  return sheet;
}

it("PAIN: new pain offers only swaps that spare the painful muscles", async () => {
  await open(
    planOf([item(BENCH, sets(2, 2, 80), { substitutes: [DB_BENCH, MACHINE, LAT_PULLDOWN] })]),
  );
  const sheet = await reportPain("7", /Đau mới/u);
  fireEvent.click(await within(sheet).findByRole("button", { name: "Đổi bài" }));
  const swap = await screen.findByRole("dialog", { name: "Đổi bài" });
  expect(within(swap).getByRole("button", { name: nameOf(LAT_PULLDOWN) })).toBeInTheDocument();
  expect(within(swap).queryByRole("button", { name: nameOf(DB_BENCH) })).toBeNull();
  expect(within(swap).queryByRole("button", { name: nameOf(MACHINE) })).toBeNull();
});

it("PAIN: long-standing pain at 8 or more is handled as new pain", async () => {
  await open(planOf([item(BENCH, sets(2, 2, 80), { substitutes: [DB_BENCH, LAT_PULLDOWN] })]));
  fireEvent.click(screen.getByRole("button", { name: "Báo đau" }));
  const sheet = screen.getByRole("dialog", { name: "Đau ở mức nào? (0–10)" });
  fireEvent.click(within(sheet).getByRole("button", { name: "8" }));
  const group = await within(sheet).findByRole("group", { name: "Đau này mới hay đã lâu?" });
  fireEvent.click(within(group).getByRole("radio", { name: /Đau đã lâu/u }));
  expect(await within(sheet).findByText(/tính như đau mới/u)).toBeInTheDocument();
  expect(within(sheet).getByText(/bác sĩ hoặc chuyên viên/u)).toBeInTheDocument();
  expect(within(sheet).queryByRole("button", { name: "Giảm 10%" })).toBeNull();
  fireEvent.click(within(sheet).getByRole("button", { name: "Đổi bài" }));
  const swap = await screen.findByRole("dialog", { name: "Đổi bài" });
  expect(within(swap).queryByRole("button", { name: nameOf(DB_BENCH) })).toBeNull();
  expect(within(swap).getByRole("button", { name: nameOf(LAT_PULLDOWN) })).toBeInTheDocument();
});

it("PAIN: long-standing pain keeps every swap on offer", async () => {
  await open(planOf([item(BENCH, sets(2, 2, 80), { substitutes: [DB_BENCH, LAT_PULLDOWN] })]));
  const sheet = await reportPain("4", /Đau đã lâu/u);
  fireEvent.click(await within(sheet).findByRole("button", { name: "Đổi bài" }));
  const swap = await screen.findByRole("dialog", { name: "Đổi bài" });
  expect(within(swap).getByRole("button", { name: nameOf(DB_BENCH) })).toBeInTheDocument();
  expect(within(swap).getByRole("button", { name: nameOf(LAT_PULLDOWN) })).toBeInTheDocument();
});

it("PAIN: Bỏ bài này drops the exercise, logs the pain and marks the same-muscle exercises", async () => {
  const plan = planOf([
    item(BENCH, sets(2, 2, 80), { substitutes: [DB_BENCH] }),
    item(DB_BENCH, sets(2, 2, 30), { itemKey: "upper_a:1" }),
    item(LAT_PULLDOWN, sets(2, 2, 50), { itemKey: "upper_a:2" }),
  ]);
  const { db } = await open(plan);
  const sheet = await reportPain("7", /Đau mới/u);
  // Its only substitute loads the chest too: no swap, only skipping.
  expect(within(sheet).queryByRole("button", { name: "Đổi bài" })).toBeNull();
  fireEvent.click(within(sheet).getByRole("button", { name: "Bỏ bài này" }));

  // Back on the overview: the bench counts as done with no set logged, and the pain is on record.
  await screen.findByRole("heading", { name: "Thân trên A" });
  const [report] = await waitForSetLogs(db, 1);
  expect(report).toMatchObject({
    exerciseId: BENCH,
    pain: 7,
    painKind: "acute",
    isWarmup: true,
    reps: 0,
  });
  const active = await db.activeSession.get("current");
  expect(active).toMatchObject({
    logs: [],
    ticks: { "upper_a:0": true },
    pendingPain: null,
    pendingPainKind: null,
    painMuscles: ["chest", "triceps", "front_delts"],
  });
  // The other chest exercise is marked, the back one is not.
  const marked = screen.getAllByText(/Đụng chỗ đang đau/u);
  expect(marked).toHaveLength(1);
  expect(marked[0]?.closest("li")).toHaveTextContent(nameOf(DB_BENCH));
});

const SITE_LABELS = [
  "Vai",
  "Khuỷu tay",
  "Cổ tay",
  "Lưng dưới",
  "Gối",
  "Hông",
  "Cổ chân",
  "Không rõ",
];

it("PAIN: asks where it hurts from 3 up and logs the answer on the set", async () => {
  const { db } = await open(planOf([item(BENCH, sets(2, 2, 80))]));
  fireEvent.click(screen.getByRole("button", { name: "Báo đau" }));
  const sheet = screen.getByRole("dialog", { name: "Đau ở mức nào? (0–10)" });
  fireEvent.click(within(sheet).getByRole("button", { name: "2" }));
  await within(sheet).findByRole("group", { name: "Đau này mới hay đã lâu?" });
  expect(within(sheet).queryByRole("group", { name: "Đau ở đâu?" })).toBeNull();

  fireEvent.click(within(sheet).getByRole("button", { name: "3" }));
  const where = await within(sheet).findByRole("group", { name: "Đau ở đâu?" });
  expect(
    within(where)
      .getAllByRole("button")
      .map((b) => b.textContent),
  ).toEqual(SITE_LABELS);
  fireEvent.click(within(where).getByRole("button", { name: "Vai" }));
  await waitFor(() =>
    expect(within(where).getByRole("button", { name: "Vai" })).toHaveAttribute(
      "aria-pressed",
      "true",
    ),
  );
  fireEvent.click(within(sheet).getByRole("button", { name: "Đóng" }));
  await logSet({ reps: "8", rir: "2" });
  const [log] = await waitForSetLogs(db, 1);
  expect(log).toMatchObject({ pain: 3, painSite: "shoulder" });
  expect(await db.activeSession.get("current")).toMatchObject({ pendingPainSite: null });
});

it("PAIN: an answer picked at 3 is dropped when the level comes back under 3", async () => {
  const { db } = await open(planOf([item(BENCH, sets(2, 2, 80))]));
  fireEvent.click(screen.getByRole("button", { name: "Báo đau" }));
  const sheet = screen.getByRole("dialog", { name: "Đau ở mức nào? (0–10)" });
  fireEvent.click(within(sheet).getByRole("button", { name: "4" }));
  const where = await within(sheet).findByRole("group", { name: "Đau ở đâu?" });
  fireEvent.click(within(where).getByRole("button", { name: "Gối" }));
  await waitFor(async () =>
    expect((await db.activeSession.get("current"))?.pendingPainSite).toBe("knee"),
  );
  fireEvent.click(within(sheet).getByRole("button", { name: "2" }));
  await waitFor(() =>
    expect(within(sheet).queryByRole("group", { name: "Đau ở đâu?" })).toBeNull(),
  );
  fireEvent.click(within(sheet).getByRole("button", { name: "Đóng" }));
  await logSet({ reps: "8", rir: "2" });
  const [log] = await waitForSetLogs(db, 1);
  expect(log).toMatchObject({ pain: 2, painSite: null });
});

it("PAIN: Không rõ is stored as unknown and steers by muscle, not by joint", async () => {
  const { db } = await open(planOf([item(BENCH, sets(2, 2, 80))]));
  const sheet = await reportPain("5", /Đau mới/u);
  const where = await within(sheet).findByRole("group", { name: "Đau ở đâu?" });
  fireEvent.click(within(where).getByRole("button", { name: "Không rõ" }));
  await waitFor(async () =>
    expect((await db.activeSession.get("current"))?.pendingPainSite).toBe("unknown"),
  );
  fireEvent.click(within(sheet).getByRole("button", { name: "Đóng" }));
  await logSet({ reps: "8", rir: "2" });
  const [log] = await waitForSetLogs(db, 1);
  expect(log).toMatchObject({ pain: 5, painKind: "acute", painSite: "unknown" });
  const active = await db.activeSession.get("current");
  expect(active?.painMuscles).toEqual(["chest", "triceps", "front_delts"]);
  expect(active?.painJoints).toBeUndefined();
});

it("PAIN: new pain at the shoulder takes the swaps and later lifts that load it", async () => {
  const plan = planOf([
    item(BENCH, sets(2, 2, 80), { substitutes: [LAT_PULLDOWN] }),
    item("overhead-press", sets(2, 2, 40), { itemKey: "upper_a:1" }),
    item("seated-cable-row", sets(2, 2, 60), { itemKey: "upper_a:2" }),
  ]);
  const { db } = await open(plan);
  const sheet = await reportPain("6", /Đau mới/u);
  // The pulldown spares the chest, so it is a fine swap until the pain is placed at the shoulder.
  expect(await within(sheet).findByRole("button", { name: "Đổi bài" })).toBeInTheDocument();
  const where = await within(sheet).findByRole("group", { name: "Đau ở đâu?" });
  fireEvent.click(within(where).getByRole("button", { name: "Vai" }));
  await waitFor(() => expect(within(sheet).queryByRole("button", { name: "Đổi bài" })).toBeNull());
  fireEvent.click(within(sheet).getByRole("button", { name: "Bỏ bài này" }));

  await screen.findByRole("heading", { name: "Thân trên A" });
  const [report] = await waitForSetLogs(db, 1);
  expect(report).toMatchObject({
    exerciseId: BENCH,
    pain: 6,
    painSite: "shoulder",
    isWarmup: true,
  });
  const active = await db.activeSession.get("current");
  expect(active?.painJoints).toEqual(["shoulder"]);
  expect(active?.painMuscles).toBeUndefined();
  const marked = screen.getAllByText(/Đụng chỗ đang đau/u);
  expect(marked).toHaveLength(1);
  expect(marked[0]?.closest("li")).toHaveTextContent(nameOf("overhead-press"));
});

it("PAIN: pain 7, kind unanswered, at the shoulder: the same rule as the next plans", async () => {
  const plan = planOf([
    item(BENCH, sets(2, 2, 80), { substitutes: ["arnold-press", "seated-cable-row"] }),
    item("overhead-press", sets(2, 2, 40), { itemKey: "upper_a:1" }),
  ]);
  await open(plan);
  fireEvent.click(screen.getByRole("button", { name: "Báo đau" }));
  const sheet = screen.getByRole("dialog", { name: "Đau ở mức nào? (0–10)" });
  fireEvent.click(within(sheet).getByRole("button", { name: "7" }));
  const where = await within(sheet).findByRole("group", { name: "Đau ở đâu?" });
  fireEvent.click(within(where).getByRole("button", { name: "Vai" }));
  await within(sheet).findByText("Trong 7 ngày, Forge tránh mọi bài đè lên vai.");
  fireEvent.click(within(sheet).getByRole("button", { name: "Đổi bài" }));
  const swap = await screen.findByRole("dialog", { name: "Đổi bài" });
  expect(within(swap).queryByRole("button", { name: nameOf("arnold-press") })).toBeNull();
  expect(
    within(swap).getByRole("button", { name: nameOf("seated-cable-row") }),
  ).toBeInTheDocument();
});

it("PAIN: a joint named at 3 with the kind unanswered is spared; long-standing is not", async () => {
  const plan = planOf([
    item(BENCH, sets(2, 2, 80)),
    item("overhead-press", sets(2, 2, 40), { itemKey: "upper_a:1" }),
  ]);
  const { db } = await open(plan);
  fireEvent.click(screen.getByRole("button", { name: "Báo đau" }));
  const sheet = screen.getByRole("dialog", { name: "Đau ở mức nào? (0–10)" });
  fireEvent.click(within(sheet).getByRole("button", { name: "3" }));
  const where = await within(sheet).findByRole("group", { name: "Đau ở đâu?" });
  fireEvent.click(within(where).getByRole("button", { name: "Vai" }));
  await within(sheet).findByText("Trong 7 ngày, Forge tránh mọi bài đè lên vai.");
  const kinds = within(sheet).getByRole("group", { name: "Đau này mới hay đã lâu?" });
  fireEvent.click(within(kinds).getByRole("radio", { name: /Đau đã lâu/u }));
  await waitFor(() => expect(within(sheet).queryByText(/Forge tránh mọi bài/u)).toBeNull());
  fireEvent.click(within(sheet).getByRole("button", { name: "Đóng" }));
  await logSet({ reps: "8", rir: "2" });
  const [log] = await waitForSetLogs(db, 1);
  expect(log).toMatchObject({ pain: 3, painKind: "chronic", painSite: "shoulder" });
  expect((await db.activeSession.get("current"))?.painJoints).toBeUndefined();
});

it("PAIN: Vai on a row, which the table spares: the row's muscles go, and its twin is marked", async () => {
  const plan = planOf([
    item("barbell-row", sets(2, 2, 60), { substitutes: ["one-arm-dumbbell-row", "cable-curl"] }),
    item("seated-cable-row", sets(2, 2, 60), { itemKey: "upper_a:1" }),
    item("leg-press", sets(2, 2, 100), { itemKey: "upper_a:2" }),
  ]);
  const { db } = await open(plan);
  const sheet = await reportPain("5", /Đau mới/u);
  const where = await within(sheet).findByRole("group", { name: "Đau ở đâu?" });
  fireEvent.click(within(where).getByRole("button", { name: "Vai" }));
  await waitFor(async () =>
    expect((await db.activeSession.get("current"))?.pendingPainSite).toBe("shoulder"),
  );
  fireEvent.click(within(sheet).getByRole("button", { name: "Bỏ bài này" }));
  await screen.findByRole("heading", { name: "Thân trên A" });
  await waitForSetLogs(db, 1);
  const active = await db.activeSession.get("current");
  expect(active?.painJoints).toEqual(["shoulder"]);
  expect(active?.painMuscles).toEqual(["upper_back", "lats", "biceps", "rear_delts", "lower_back"]);
  const marked = screen.getAllByText(/Đụng chỗ đang đau/u);
  expect(marked).toHaveLength(1);
  expect(marked[0]?.closest("li")).toHaveTextContent(nameOf("seated-cable-row"));
});

it("PAIN: a swap later in the session also skips the muscles hurt earlier", async () => {
  const plan = planOf([
    item(BENCH, sets(2, 2, 80), { substitutes: [LAT_PULLDOWN] }),
    item(DB_BENCH, sets(2, 2, 30), {
      itemKey: "upper_a:1",
      substitutes: [MACHINE, LAT_PULLDOWN],
    }),
  ]);
  await open(plan);
  const sheet = await reportPain("7", /Đau mới/u);
  fireEvent.click(await within(sheet).findByRole("button", { name: "Đổi bài" }));
  fireEvent.click(
    within(await screen.findByRole("dialog", { name: "Đổi bài" })).getByRole("button", {
      name: nameOf(LAT_PULLDOWN),
    }),
  );
  await screen.findByRole("heading", { name: nameOf(LAT_PULLDOWN) });
  // The second chest exercise: the machine press is no way out of chest pain.
  fireEvent.click(screen.getByRole("button", { name: "Quay lại" }));
  fireEvent.click(await screen.findByRole("button", { name: `Mở bài ${nameOf(DB_BENCH)}` }));
  await screen.findByRole("heading", { name: nameOf(DB_BENCH) });
  fireEvent.click(screen.getByRole("button", { name: "Đổi bài" }));
  const swap = await screen.findByRole("dialog", { name: "Đổi bài" });
  expect(within(swap).queryByRole("button", { name: nameOf(MACHINE) })).toBeNull();
});

it("labels Giảm 10% under long-standing pain with the pain.chronic reason", async () => {
  const { db } = await open(planOf([item(BENCH, sets(2, 2, 80))]));
  const sheet = await reportPain("5", /Đau đã lâu/u);
  fireEvent.click(await within(sheet).findByRole("button", { name: "Giảm 10%" }));
  await waitFor(() => expect(kgInput().value).toBe("70"));
  const active = await db.activeSession.get("current");
  expect(active?.nextLoads["upper_a:0:0"]).toMatchObject({
    reason: { ruleId: "pain.chronic", params: { pain: 5 } },
  });
});

it("labels a Giảm 10% load with the pain reason, not autoregulation", async () => {
  const { db } = await open(planOf([item(BENCH, sets(2, 2, 80))]));
  fireEvent.click(screen.getByRole("button", { name: "Báo đau" }));
  const sheet = screen.getByRole("dialog", { name: "Đau ở mức nào? (0–10)" });
  fireEvent.click(within(sheet).getByRole("button", { name: "7" }));
  fireEvent.click(await within(sheet).findByRole("button", { name: "Giảm 10%" }));
  await waitFor(() => expect(kgInput().value).toBe("70"));
  const active = await db.activeSession.get("current");
  expect(active?.nextLoads["upper_a:0:0"]).toEqual({
    loadKg: 70,
    from: 80,
    manual: false,
    reason: { ruleId: "pain.light", params: { pain: 7 } },
  });
});

it("opens the pain reason, not autoreg.adjust, from a pain-reduced set", () => {
  const onWhy = vi.fn();
  render(
    <ul>
      <SetRow
        index={0}
        planned={{ targetReps: [6, 10], targetRir: 2, loadKg: 80 }}
        kind="external"
        loadKg={70}
        adjustedFrom={80}
        adjustReason={{ ruleId: "pain.light", params: { pain: 7 } }}
        onWhy={onWhy}
      />
    </ul>,
  );
  expect(screen.getByText("Đã chỉnh 80 → 70 kg")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Cách Forge chỉnh tạ – hiệp 1" }));
  expect(onWhy).toHaveBeenCalledWith([{ ruleId: "pain.light", params: { pain: 7 } }]);
});

it("never raises the load with Giảm 10%", async () => {
  const { db } = await open(planOf([item(BENCH, sets(2, 2, 80))]));
  // 2 × 0.9 rounds down to 0 on a 2.5 kg step: keep 2, never bump it to 2.5.
  type(kgInput(), "2");
  await waitFor(async () =>
    expect((await db.activeSession.get("current"))?.nextLoads["upper_a:0:0"]?.loadKg).toBe(2),
  );
  fireEvent.click(screen.getByRole("button", { name: "Báo đau" }));
  const sheet = screen.getByRole("dialog", { name: "Đau ở mức nào? (0–10)" });
  fireEvent.click(within(sheet).getByRole("button", { name: "7" }));
  // At the lightest step there is nothing to take off: say so instead of a button that does nothing.
  expect(await within(sheet).findByRole("button", { name: "Giảm 10%" })).toBeDisabled();
  expect(within(sheet).getByText("Đã ở mức tạ nhẹ nhất, bấm Đổi bài nhé.")).toBeInTheDocument();
  expect(kgInput().value).toBe("2");
  expect(screen.queryByText(/Đã chỉnh/)).not.toBeInTheDocument();
  expect((await db.activeSession.get("current"))?.nextLoads["upper_a:0:0"]?.loadKg).toBe(2);
});

it("logs pain on the exercise it was felt on when the pain sheet's Đổi bài is used", async () => {
  const { db } = await open(
    planOf([item(BENCH, sets(2, 2, 80), { substitutes: [DB_BENCH, LAT_PULLDOWN] })]),
  );
  fireEvent.click(screen.getByRole("button", { name: "Báo đau" }));
  const pain = screen.getByRole("dialog", { name: "Đau ở mức nào? (0–10)" });
  fireEvent.click(within(pain).getByRole("button", { name: "7" }));
  fireEvent.click(await within(pain).findByRole("button", { name: "Đổi bài" }));
  const swap = await screen.findByRole("dialog", { name: "Đổi bài" });
  // Red with the kind unanswered: the next plans flag the chest, so no chest lift is offered.
  expect(within(swap).queryByRole("button", { name: nameOf(DB_BENCH) })).toBeNull();
  fireEvent.click(within(swap).getByRole("button", { name: nameOf(LAT_PULLDOWN) }));
  await screen.findByRole("heading", { name: nameOf(LAT_PULLDOWN) });

  await logSet({ kg: "20", reps: "8", rir: "3" });
  const logs = await waitForSetLogs(db, 2);
  expect(logs[0]).toMatchObject({
    exerciseId: BENCH,
    pain: 7,
    isWarmup: true,
    reps: 0,
    loadKg: null,
    swappedFrom: null,
  });
  expect(logs[1]).toMatchObject({ exerciseId: LAT_PULLDOWN, pain: null, swappedFrom: BENCH });
  // The report is only queued: it never marks a set done on screen.
  expect((await db.activeSession.get("current"))?.logs).toHaveLength(1);
});

it("logs a pain picked just before the emergency stop ahead of the abandon", async () => {
  const { db, router } = await open(planOf([item(BENCH, sets(2, 2, 80))]));
  fireEvent.click(screen.getByRole("button", { name: "Báo đau" }));
  const pain = screen.getByRole("dialog", { name: "Đau ở mức nào? (0–10)" });
  fireEvent.click(within(pain).getByRole("button", { name: "8" }));
  await waitFor(async () => expect((await db.activeSession.get("current"))?.pendingPain).toBe(8));
  fireEvent.click(within(pain).getByRole("button", { name: "Đóng" }));

  fireEvent.click(screen.getByRole("button", { name: "Dừng khẩn cấp" }));
  fireEvent.click(screen.getByRole("button", { name: "Dừng buổi tập" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  const ops = (await db.outbox.toArray()).map((r) => r.op);
  expect(ops.map((o) => o.op)).toEqual(["set.log", "session.abandon"]);
  expect(ops[0]).toMatchObject({ exerciseId: BENCH, pain: 8, isWarmup: true });
});

it("never offers a substitute another item already uses, and offers the planned lift back", async () => {
  await open(
    planOf([
      item(BENCH, sets(1, 2, 80), { substitutes: [DB_BENCH, MACHINE] }),
      item(DB_BENCH, sets(1, 2, 30), { itemKey: "upper_a:1", substitutes: [MACHINE] }),
    ]),
  );
  fireEvent.click(screen.getByRole("button", { name: "Đổi bài" }));
  let swap = screen.getByRole("dialog", { name: "Đổi bài" });
  // Dumbbell bench is item 1's exercise, so only the machine is offered.
  expect(within(swap).queryByRole("button", { name: nameOf(DB_BENCH) })).not.toBeInTheDocument();
  fireEvent.click(within(swap).getByRole("button", { name: nameOf(MACHINE) }));
  await screen.findByRole("heading", { name: nameOf(MACHINE) });

  fireEvent.click(screen.getByRole("button", { name: "Đổi bài" }));
  swap = screen.getByRole("dialog", { name: "Đổi bài" });
  fireEvent.click(within(swap).getByRole("button", { name: `${nameOf(BENCH)} (theo kế hoạch)` }));
  // Back on the plan: the planned load returns, with no calibration prompt.
  await screen.findByRole("heading", { name: nameOf(BENCH) });
  expect(kgInput().value).toBe("80");
  expect(screen.queryByText(/Chưa có mức tạ/)).not.toBeInTheDocument();
});

it("explains a swapped item by the swap, not the planned lift's progression", async () => {
  await open(
    planOf([
      item(BENCH, sets(2, 2, 82.5), {
        substitutes: [DB_BENCH],
        reasons: [{ ruleId: "progression.double", params: { from: 80, to: 82.5 } }],
      }),
    ]),
  );
  fireEvent.click(screen.getByRole("button", { name: "Đổi bài" }));
  fireEvent.click(
    within(screen.getByRole("dialog", { name: "Đổi bài" })).getByRole("button", {
      name: nameOf(DB_BENCH),
    }),
  );
  await screen.findByRole("heading", { name: nameOf(DB_BENCH) });
  fireEvent.click(screen.getByRole("button", { name: `Cách Forge xếp bài ${nameOf(DB_BENCH)}` }));
  const why = screen.getByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(within(why).queryByText(/lên 82,5 kg/)).not.toBeInTheDocument();
  expect(within(why).getByText(/tính lại mức tạ/)).toBeInTheDocument();
  expect(within(why).getByText(/còn dư 3 lần/)).toBeInTheDocument();
});

it("explains a swapped upper-body drill by its own card, not the jump block's (spec §4.10)", async () => {
  const pass = "med-ball-chest-pass";
  const pushUp = "kneeling-plyo-push-up";
  await open(
    planOf([
      item(pass, [{ targetReps: [5, 8], targetRir: null, loadKg: null }], {
        itemKey: "push:plyo:0",
        role: "plyo",
        substitutes: [pushUp],
        reasons: [{ ruleId: "plyo.upper" }],
      }),
    ]),
  );
  fireEvent.click(screen.getByRole("button", { name: "Đổi bài" }));
  fireEvent.click(
    within(screen.getByRole("dialog", { name: "Đổi bài" })).getByRole("button", {
      name: nameOf(pushUp),
    }),
  );
  await screen.findByRole("heading", { name: nameOf(pushUp) });
  fireEvent.click(screen.getByRole("button", { name: `Cách Forge xếp bài ${nameOf(pushUp)}` }));
  const why = screen.getByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(within(why).getByText("Đẩy, ném nhanh đầu buổi")).toBeInTheDocument();
  expect(within(why).queryByText("Bật nhảy đầu buổi")).not.toBeInTheDocument();
});

it("keeps pain picked just before a fast Xong hiệp", async () => {
  const { db } = await open(planOf([item(BENCH, sets(2, 2, 80))]));
  type(repsInput(), "8");
  pickRir("2");
  fireEvent.click(screen.getByRole("button", { name: "Báo đau" }));
  const sheet = screen.getByRole("dialog", { name: "Đau ở mức nào? (0–10)" });
  // No await between the two taps: the pain save is still in flight when the set is logged.
  fireEvent.click(within(sheet).getByRole("button", { name: "4" }));
  fireEvent.click(doneButton());

  const [log] = await waitForSetLogs(db, 1);
  expect(log).toMatchObject({ loadKg: 80, reps: 8, pain: 4 });
  expect(await screen.findByText("Xong: 80 kg × 8 · còn dư 2 lần")).toBeInTheDocument();
  await waitFor(async () => {
    const active = await db.activeSession.get("current");
    expect(active?.logs).toMatchObject([{ pain: 4 }]);
    expect(active?.pendingPain).toBeNull();
  });
});

it("lists the exercises with what is done, and an exercise page marks a done set", async () => {
  // Started a quarter of an hour ago: one open for hours with nothing logged shows no minutes.
  await open(
    planOf([item(BENCH, sets(2, 2, 80)), item(DB_BENCH, sets(1, 2, 30), { itemKey: "upper_a:1" })]),
    null,
    new Date(Date.now() - 15 * 60_000).toISOString(),
  );
  expect(screen.getByText("0/2 bài xong · 15 phút")).toBeInTheDocument();
  // A large title under a transparent bar whose background is the page colour, so scrolled rows
  // fade under the scroll edge instead of showing under the clock (review RR-5).
  expect(screen.getByRole("heading", { level: 1 })).toHaveClass("t-large");
  expect(document.querySelector(".k-navbar .bg-bg")).not.toBeNull();
  // One row per exercise: what it asks, no editor and no prominent button on the overview.
  expect(screen.getByText("2 hiệp · 6–10 lần · 80 kg")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Xong hiệp" })).not.toBeInTheDocument();
  expect(screen.getByText("Bấm vào một bài để xem cách làm và ghi hiệp.")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: `Mở bài ${nameOf(BENCH)}` }));
  await screen.findByRole("heading", { name: nameOf(BENCH) });
  type(repsInput(), "8");
  pickRir("2");
  fireEvent.click(doneButton());
  const done = await screen.findByText("Xong: 80 kg × 8 · còn dư 2 lần");
  // A filled check before the text.
  expect(done.closest("button")?.querySelector("svg.text-training")).not.toBeNull();

  // Back on the overview the exercise shows its progress: 1 of 2 sets.
  fireEvent.click(screen.getByRole("button", { name: "Quay lại" }));
  expect(await screen.findByText("1/2 hiệp")).toBeInTheDocument();
});

it("ticks an exercise done from the overview, and takes the tick back", async () => {
  const { db } = await open(planOf([item(BENCH, sets(2, 2, 80))]), null);
  const tick = screen.getByRole("button", { name: `Xong bài – ${nameOf(BENCH)}` });
  expect(tick).toHaveAttribute("aria-pressed", "false");
  fireEvent.click(tick);
  await waitFor(() => expect(tick).toHaveAttribute("aria-pressed", "true"));
  // Ticked with no set logged: put aside, not done (tour finding 13).
  expect(screen.getByText(/^0\/1 bài xong/)).toBeInTheDocument();
  await waitFor(async () =>
    expect((await db.activeSession.get("current"))?.ticks).toEqual({ "upper_a:0": true }),
  );
  fireEvent.click(tick);
  await waitFor(() => expect(tick).toHaveAttribute("aria-pressed", "false"));
});

it("moves on to the next set of the same exercise when an exercise further down is logged", async () => {
  const { db } = await open(
    planOf([item(BENCH, sets(2, 2, 80)), item(DB_BENCH, sets(2, 2, 30), { itemKey: "upper_a:1" })]),
    "upper_a:1",
  );
  await logSet({ kg: "30", reps: "8", rir: "2" });
  await waitForSetLogs(db, 1);
  // Set 2 of the same exercise is the open one, not the first set of the first exercise.
  await screen.findByText("Xong: 30 kg × 8 · còn dư 2 lần");
  expect(screen.getByRole("heading", { name: nameOf(DB_BENCH) })).toBeInTheDocument();
  expect(doneButton()).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /^Hiệp 2/ })).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByRole("button", { name: /^Hiệp 1/ })).toHaveAttribute("aria-expanded", "false");
});

it("hides kg for bodyweight lifts and kg and RIR for plyometrics", async () => {
  const { db } = await open(
    planOf([
      item(BOX_JUMP, [{ targetReps: [3, 5], targetRir: null, loadKg: null }], {
        itemKey: "lower_a:plyo:0",
        role: "plyo",
        restSec: 90,
      }),
      item(PUSH_UP, [{ targetReps: [8, 20], targetRir: 2, loadKg: null }], {
        itemKey: "upper_a:1",
      }),
    ]),
  );
  expect(screen.queryByLabelText("Tạ (kg)")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("group", { name: "Còn làm thêm được mấy lần?" }),
  ).not.toBeInTheDocument();
  expect(screen.queryByText(/Chưa có mức tạ/)).not.toBeInTheDocument();
  await logSet({ reps: "5" });
  await waitForSetLogs(db, 1);

  // The next exercise, from the overview.
  fireEvent.click(screen.getByRole("button", { name: "Quay lại" }));
  fireEvent.click(await screen.findByRole("button", { name: `Mở bài ${nameOf(PUSH_UP)}` }));
  await screen.findByRole("group", { name: "Còn làm thêm được mấy lần?" });
  expect(screen.queryByLabelText("Tạ (kg)")).not.toBeInTheDocument();
  expect(screen.queryByText(/Chưa có mức tạ/)).not.toBeInTheDocument();
  await logSet({ reps: "15", rir: "2" });
  const logs = await waitForSetLogs(db, 2);
  expect(logs.map((l) => [l.exerciseId, l.loadKg, l.rir])).toEqual([
    [BOX_JUMP, null, null],
    [PUSH_UP, null, 2],
  ]);
});

it("beeps once when the rest reaches 0", async () => {
  vi.stubGlobal("AudioContext", FakeAudioContext);
  await open(planOf([item(BENCH, sets(2, 2, 80))]));
  // Only the repaint interval and the clock are faked; waitFor would stall on a faked interval,
  // so this test waits on the DOM (findBy) instead of polling Dexie.
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
  await logSet({ reps: "8", rir: "2" });
  expect(await screen.findByText("Nghỉ 2:00", {}, { timeout: 5000 })).toBeInTheDocument();
  // The repaint interval starts in a passive effect, which can trail that paint under load; time
  // advanced before it exists never repaints. Wait on real setTimeout (not faked here): RTL's
  // waitFor polls a faked setInterval and vi.waitFor would advance the faked clock. Up to 5 s: the
  // full suite runs files in parallel and 2 s was not always enough.
  for (let i = 0; i < 500 && vi.getTimerCount() === 0; i++)
    await new Promise((r) => setTimeout(r, 10));
  // At least one: under load another faked interval can already exist; the beep count is the check.
  expect(vi.getTimerCount()).toBeGreaterThan(0);

  await act(async () => {
    vi.advanceTimersByTime(119_000);
  });
  expect(screen.getByText("Nghỉ 0:01")).toBeInTheDocument();
  expect(fakeAudio.oscillators).toHaveLength(0);
  await act(async () => {
    vi.advanceTimersByTime(1_000);
  });
  expect(fakeAudio.oscillators).toHaveLength(1);
  expect(screen.queryByText(/^Nghỉ /)).not.toBeInTheDocument();
});

it("keeps the rest timer and the emergency stop in a bar fixed to the bottom", async () => {
  const { db } = await open(planOf([item(BENCH, sets(2, 2, 80))]));
  // Mid-set controls are at least 44 pt tall.
  for (const name of ["0", "5+"])
    expect(screen.getByRole("button", { name })).toHaveClass("min-h-11");
  // The top bar's glass controls are 44 pt too.
  for (const name of ["Đổi bài", "Báo đau"])
    expect(screen.getByRole("button", { name })).toHaveClass("size-11");
  await logSet({ reps: "8", rir: "2" });
  await waitForSetLogs(db, 1);

  const timer = await screen.findByRole("timer");
  const bar = timer.closest(".fixed");
  expect(bar).not.toBeNull();
  // A 56 pt capsule, the countdown at 17 pt: it never grows over the set's own buttons.
  expect(bar).toHaveClass("h-14", "rounded-full");
  expect(timer).toHaveClass("t-head");
  expect(document.querySelector("[data-editor]")?.className).toContain("scroll-mb-");
  expect(screen.getByRole("button", { name: "Dừng khẩn cấp" }).closest(".fixed")).toBe(bar);
  // The logged set's button is gone; focus lands on the countdown, not the top of the page.
  await waitFor(() => expect(timer.parentElement).toHaveFocus());
});

it("lifts the root toasts above the bar while the session screen is open", async () => {
  const { unmount } = await open(planOf([item(BENCH, sets(2, 2, 80))]));
  const offset = () => document.documentElement.style.getPropertyValue("--toast-offset");
  expect(offset()).toContain("72px");
  const toasts = screen.getByText("Dừng khẩn cấp").ownerDocument.querySelector(".z-35.fixed");
  expect(toasts?.className).toContain("bottom-[var(--toast-offset,0px)]");
  unmount();
  await waitFor(() => expect(offset()).toBe(""));
});

it("opens sheets as modal dialogs with focus inside", async () => {
  await open(planOf([item(BENCH, sets(2, 2, 80))]));
  fireEvent.click(screen.getByRole("button", { name: "Báo đau" }));
  const sheet = screen.getByRole("dialog", { name: "Đau ở mức nào? (0–10)" });
  expect(sheet).toHaveAttribute("aria-modal", "true");
  expect(sheet).toContainElement(document.activeElement as HTMLElement);
});

it("offers tel:115 in the emergency sheet", async () => {
  await open(planOf([item(BENCH, sets(2, 2, 80))]));
  expect(screen.queryByRole("link", { name: "Gọi 115" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Dừng khẩn cấp" }));
  const sheet = screen.getByRole("dialog", { name: "Dừng khẩn cấp" });
  expect(
    within(sheet).getByText("Dừng tập ngay. Nếu đau ngực, khó thở hoặc chóng mặt, gọi 115."),
  ).toBeInTheDocument();
  expect(within(sheet).getByRole("link", { name: "Gọi 115" })).toHaveAttribute("href", "tel:115");
});

it("ends the session from the emergency sheet without asking for effort", async () => {
  const { db, sessionId, router, queryClient } = await open(planOf([item(BENCH, sets(2, 2, 80))]));
  // A plan the Today screen would otherwise show again from the cache.
  queryClient.setQueryData(["sessions", "next"], {
    slotKey: "upper_a",
    plan: planOf([]),
    savedAt: null,
  });
  fireEvent.click(screen.getByRole("button", { name: "Dừng khẩn cấp" }));
  fireEvent.click(screen.getByRole("button", { name: "Dừng buổi tập" }));

  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  const [abandon] = await outboxOps(db, "session.abandon");
  expect(abandon).toMatchObject({ id: sessionId, reason: "emergency" });
  expect(await db.activeSession.get("current")).toBeUndefined();
  expect(await db.cachedPlan.get("next")).toBeUndefined();
  // Offline with no cached plan: Today asks for the network instead of the old session.
  expect(
    await screen.findByText("Chưa có kế hoạch buổi tiếp theo. Cần mạng để tải."),
  ).toBeInTheDocument();
  expect(screen.queryByText(/Buổi tiếp theo/)).not.toBeInTheDocument();
});

it("stops one left open overnight at its last set, not at the tap, as the server will", async () => {
  const plan = planOf([item(BENCH, sets(2, 2, 80))]);
  const startedAt = new Date(Date.now() - 26 * 3_600_000).toISOString();
  const last = Date.now() - 25 * 3_600_000;
  const { db, sessionId } = await seed(plan, startedAt);
  const cur = (await db.activeSession.get("current")) as ActiveSession;
  const log = {
    id: crypto.randomUUID(),
    sessionId,
    itemKey: plan.exercises[0]?.itemKey as string,
    exerciseId: BENCH,
    setIndex: 0,
    loadKg: 80,
    reps: 8,
    rir: 2,
    pain: null,
    isWarmup: false,
    swappedFrom: null,
    completedAt: new Date(last).toISOString(),
  };
  await db.activeSession.put({ ...cur, logs: [log] }, "current");
  const { router } = renderAt(`/tap/${sessionId}`);
  fireEvent.click(await screen.findByRole("button", { name: "Dừng khẩn cấp" }));
  fireEvent.click(screen.getByRole("button", { name: "Dừng buổi tập" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  const end = new Date(last + 5 * 60_000).toISOString();
  expect((await outboxOps(db, "session.abandon"))[0]).toMatchObject({ at: end });
  expect((await db.activeSession.get("last"))?.finishedAt).toBe(end);
});

it("keeps saving and still stops the session after a change throws", async () => {
  const { db, sessionId, router } = await open(planOf([item(BENCH, sets(2, 2, 80))]));
  // The set.log id is drawn inside the queued change, so this makes that change throw.
  vi.spyOn(crypto, "randomUUID").mockImplementationOnce(() => {
    throw new Error("boom");
  });
  await logSet({ kg: "80", reps: "8", rir: "2" });
  expect(await screen.findByRole("alert")).toHaveTextContent("Không lưu được hiệp. Thử lại.");
  expect(await outboxOps(db, "set.log")).toHaveLength(0);

  // The queue is not stuck: the same set saves on the next tap.
  await waitFor(() => expect(doneButton()).toBeEnabled());
  fireEvent.click(doneButton());
  await waitForSetLogs(db, 1);

  fireEvent.click(screen.getByRole("button", { name: "Dừng khẩn cấp" }));
  fireEvent.click(screen.getByRole("button", { name: "Dừng buổi tập" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  const [abandon] = await outboxOps(db, "session.abandon");
  expect(abandon).toMatchObject({ id: sessionId, reason: "emergency" });
});

const askKg = () => screen.queryByRole("dialog", { name: "Kiểm tra số ký" });

it("asks before saving a load far off the plan, and 22,5 on a 20 kg set saves without a question", async () => {
  const { db } = await open(planOf([item(BENCH, sets(2, 2, 20))]));
  await logSet({ kg: "200", reps: "8", rir: "2" });
  const ask = askKg() as HTMLElement;
  expect(
    within(ask).getByText("Bạn nhập 200 kg, khác xa mức 20 kg. Lưu đúng số này?"),
  ).toBeInTheDocument();
  // Sửa lại: back in the editor's kg field, the numbers kept, nothing queued.
  fireEvent.click(within(ask).getByRole("button", { name: "Sửa lại" }));
  expect(askKg()).not.toBeInTheDocument();
  expect(kgInput()).toHaveValue("200");
  expect(kgInput()).toHaveFocus();
  expect(repsInput()).toHaveValue("8");
  expect(await outboxOps(db, "set.log")).toEqual([]);

  type(kgInput(), "22,5");
  fireEvent.click(doneButton());
  expect(askKg()).not.toBeInTheDocument();
  const [first] = await waitForSetLogs(db, 1);
  expect(first).toMatchObject({ setIndex: 0, loadKg: 22.5, reps: 8, rir: 2 });

  // Set 2 typed at 200, kept as that set's own load before the tap: still checked against the
  // plan, and saved only once the load is confirmed.
  await screen.findByText("Xong: 22,5 kg × 8 · còn dư 2 lần");
  type(kgInput(), "200");
  await waitFor(async () =>
    expect((await db.activeSession.get("current"))?.nextLoads["upper_a:0:1"]?.loadKg).toBe(200),
  );
  pickRir("2");
  fireEvent.click(doneButton());
  expect(askKg()).toBeInTheDocument();
  expect(await outboxOps(db, "set.log")).toHaveLength(1);
  fireEvent.click(within(askKg() as HTMLElement).getByRole("button", { name: "Lưu 200 kg" }));
  const logs = await waitForSetLogs(db, 2);
  expect(logs[1]).toMatchObject({ setIndex: 1, loadKg: 200 });
  expect(askKg()).not.toBeInTheDocument();
});

it("checks an edit of a logged set against the plan: a typo asks, its fix does not", async () => {
  const { db } = await open(planOf([item(BENCH, sets(2, 2, 40))]));
  await logSet({ kg: "40", reps: "8", rir: "2" });
  await waitForSetLogs(db, 1);
  const editSet1 = (kg: string) => {
    fireEvent.click(screen.getByRole("button", { name: /^Hiệp 1/ }));
    type(kgInput(), kg);
    fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
  };
  editSet1("400");
  fireEvent.click(within(askKg() as HTMLElement).getByRole("button", { name: "Lưu 400 kg" }));
  await waitFor(async () => expect(await outboxOps(db, "set.edit")).toHaveLength(1));
  await screen.findByText("Xong: 400 kg × 8 · còn dư 2 lần");
  // Only the reps changed: the load was settled already, no second question.
  fireEvent.click(screen.getByRole("button", { name: /^Hiệp 1/ }));
  type(repsInput(), "7");
  fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
  expect(askKg()).not.toBeInTheDocument();
  await screen.findByText("Xong: 400 kg × 7 · còn dư 2 lần");
  editSet1("40");
  expect(askKg()).not.toBeInTheDocument();
  await waitFor(async () => expect(await outboxOps(db, "set.edit")).toHaveLength(3));
  expect(await outboxOps(db, "set.edit")).toMatchObject([
    { loadKg: 400, reps: 8 },
    { loadKg: 400, reps: 7 },
    { loadKg: 40, reps: 7 },
  ]);
});

it("checks a set with no planned load against the last one logged, never against itself", async () => {
  const { db } = await open(
    planOf([
      item(BENCH, sets(2, 2, null)),
      item(PUSH_UP, sets(1, 2, null), { itemKey: "upper_a:1" }),
    ]),
  );
  // A first (calibration) set has nothing to compare with.
  await logSet({ kg: "40", reps: "8", rir: "2" });
  await waitForSetLogs(db, 1);
  expect(askKg()).not.toBeInTheDocument();
  await screen.findByText("Xong: 40 kg × 8 · còn dư 2 lần");
  type(kgInput(), "400");
  pickRir("2");
  fireEvent.click(doneButton());
  expect(
    within(askKg() as HTMLElement).getByText(
      "Bạn nhập 400 kg, khác xa mức 40 kg. Lưu đúng số này?",
    ),
  ).toBeInTheDocument();
  fireEvent.click(within(askKg() as HTMLElement).getByRole("button", { name: "Sửa lại" }));
  // Set 1 edited: there is no other set to compare it with.
  fireEvent.click(screen.getByRole("button", { name: /^Hiệp 1/ }));
  type(kgInput(), "4");
  fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
  expect(askKg()).not.toBeInTheDocument();
  await waitFor(async () => expect(await outboxOps(db, "set.edit")).toHaveLength(1));

  // Bodyweight: no kg, no question.
  fireEvent.click(screen.getByRole("button", { name: "Quay lại" }));
  fireEvent.click(await screen.findByRole("button", { name: `Mở bài ${nameOf(PUSH_UP)}` }));
  await screen.findByRole("heading", { name: nameOf(PUSH_UP) });
  type(repsInput(), "30");
  fireEvent.click(doneButton());
  await waitForSetLogs(db, 2);
  expect(askKg()).not.toBeInTheDocument();
});

it("starts the next set with the reps just logged, RIR still to tap", async () => {
  const { db } = await open(planOf([item(BENCH, sets(3, 2, 80))]));
  // The first set starts at the bottom of the 6–10 range.
  expect(repsInput()).toHaveValue("6");
  await logSet({ reps: "8", rir: "2" });
  await waitForSetLogs(db, 1);
  await screen.findByText("Xong: 80 kg × 8 · còn dư 2 lần");
  expect(screen.getByRole("button", { name: /^Hiệp 2/ })).toHaveAttribute("aria-expanded", "true");
  expect(repsInput()).toHaveValue("8");
  const rir = within(screen.getByRole("group", { name: "Còn làm thêm được mấy lần?" }));
  for (const b of rir.getAllByRole("button")) expect(b).toHaveAttribute("aria-pressed", "false");
  expect(doneButton()).toBeDisabled();
  // One tap, then Xong hiệp.
  pickRir("1");
  fireEvent.click(doneButton());
  const logs = await waitForSetLogs(db, 2);
  expect(logs[1]).toMatchObject({ setIndex: 1, reps: 8, rir: 1 });
});

/** Opens "Kết thúc buổi" on the overview and returns its dialog. */
function endMenu() {
  fireEvent.click(screen.getByRole("button", { name: "Kết thúc buổi" }));
  return screen.getByRole("dialog", { name: "Kết thúc buổi tập" });
}

it("hides Huỷ buổi while an exercise is ticked, offers it once none is, and drops the session", async () => {
  // The session's own day (seed starts it at 08:00): no later-day offer on the overview.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-10-28T19:00:00+07:00") });
  const plan = planOf([item(BENCH, sets(1, 2, 80))]);
  const { db, sessionId, router } = await open(plan, null);
  const tick = screen.getByRole("button", { name: `Xong bài – ${nameOf(BENCH)}` });
  fireEvent.click(tick);
  await waitFor(() => expect(tick).toHaveAttribute("aria-pressed", "true"));
  let menu = endMenu();
  expect(within(menu).queryByRole("button", { name: "Huỷ buổi" })).not.toBeInTheDocument();
  fireEvent.click(within(menu).getByRole("button", { name: "Tập tiếp" }));
  fireEvent.click(tick);
  await waitFor(() => expect(tick).toHaveAttribute("aria-pressed", "false"));

  menu = endMenu();
  expect(screen.queryByText(/mở từ hôm trước/)).not.toBeInTheDocument();
  fireEvent.click(within(menu).getByRole("button", { name: "Huỷ buổi" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  const ops = (await db.outbox.toArray()).map((r) => r.op);
  expect(ops.filter((o) => o.op !== "session.start")).toEqual([
    { op: "session.abandon", id: sessionId, at: expect.any(String), reason: "user" },
  ]);
  // Gone from this device too: not kept for review, and the plan is still the next one.
  expect(await db.activeSession.get("current")).toBeUndefined();
  expect(await db.activeSession.get("last")).toBeUndefined();
  expect((await db.cachedPlan.get("next"))?.slotKey).toBe("upper_a");
  expect(await screen.findByRole("button", { name: "Bắt đầu" })).toBeInTheDocument();
});

it("undoes a stray Bắt đầu from the bar in its first minutes, then ends as usual", async () => {
  // Started at 08:00 (the seed), looked at 3 minutes later: the bar offers to undo it.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-10-28T08:03:00+07:00") });
  const { db, sessionId, router } = await open(planOf([item(BENCH, sets(1, 2, 80))]), null);
  expect(screen.queryByRole("button", { name: "Kết thúc buổi" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Huỷ buổi" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  expect(await outboxOps(db, "session.abandon")).toEqual([
    { op: "session.abandon", id: sessionId, at: expect.any(String), reason: "user" },
  ]);
  expect(await db.activeSession.get("current")).toBeUndefined();
});

it("ends an untouched session from the bar after its first minutes", async () => {
  // Trained without logging: after 10 minutes the bar ends it, Huỷ buổi waits in the menu.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-10-28T08:10:00+07:00") });
  await open(planOf([item(BENCH, sets(1, 2, 80))]), null);
  const menu = endMenu();
  expect(within(menu).getByRole("button", { name: "Kết thúc và lưu" })).toBeInTheDocument();
  expect(within(menu).getByRole("button", { name: "Huỷ buổi" })).toBeInTheDocument();
});

it("keeps Huỷ buổi out of the end menu once a set is logged", async () => {
  const { db } = await open(planOf([item(BENCH, sets(2, 2, 80))]));
  await logSet({ reps: "8", rir: "2" });
  await waitForSetLogs(db, 1);
  fireEvent.click(screen.getByRole("button", { name: "Quay lại" }));
  await screen.findByRole("heading", { name: "Thân trên A" });
  const menu = endMenu();
  expect(within(menu).getByRole("button", { name: "Kết thúc và lưu" })).toBeInTheDocument();
  expect(within(menu).queryByRole("button", { name: "Huỷ buổi" })).not.toBeInTheDocument();
  expect(screen.queryByText(/mở từ hôm trước/)).not.toBeInTheDocument();
});

it("keeps Huỷ buổi and the later-day offer away once a pain went out with a swap", async () => {
  // Resumed the next evening: the offer shows while nothing was sent.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-10-29T19:00:00+07:00") });
  const { db } = await open(
    planOf([item(BENCH, sets(2, 2, 80), { substitutes: [LAT_PULLDOWN] })]),
    null,
  );
  expect(screen.getByText(/mở từ hôm trước/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: `Mở bài ${nameOf(BENCH)}` }));
  await screen.findByRole("heading", { name: nameOf(BENCH) });
  // Pain 7, new or not left unanswered, then a swap.
  fireEvent.click(screen.getByRole("button", { name: "Báo đau" }));
  const pain = screen.getByRole("dialog", { name: "Đau ở mức nào? (0–10)" });
  fireEvent.click(within(pain).getByRole("button", { name: "7" }));
  fireEvent.click(await within(pain).findByRole("button", { name: "Đổi bài" }));
  fireEvent.click(
    within(await screen.findByRole("dialog", { name: "Đổi bài" })).getByRole("button", {
      name: nameOf(LAT_PULLDOWN),
    }),
  );
  await screen.findByRole("heading", { name: nameOf(LAT_PULLDOWN) });
  // The pain is on its way to the server: there the session now has a row to keep.
  const [report] = await waitForSetLogs(db, 1);
  expect(report).toMatchObject({ exerciseId: BENCH, pain: 7, isWarmup: true, reps: 0 });
  expect((await db.activeSession.get("current"))?.logs).toEqual([]);

  fireEvent.click(screen.getByRole("button", { name: "Quay lại" }));
  await screen.findByRole("heading", { name: "Thân trên A" });
  expect(screen.queryByText(/mở từ hôm trước/)).not.toBeInTheDocument();
  const menu = endMenu();
  expect(within(menu).getByRole("button", { name: "Kết thúc và lưu" })).toBeInTheDocument();
  expect(within(menu).queryByRole("button", { name: "Huỷ buổi" })).not.toBeInTheDocument();
});

it("keeps Huỷ buổi away after Bỏ bài này, even once the exercise is unticked", async () => {
  const { db } = await open(planOf([item(BENCH, sets(2, 2, 80))]));
  const sheet = await reportPain("7", /Đau mới/u);
  fireEvent.click(within(sheet).getByRole("button", { name: "Bỏ bài này" }));
  await screen.findByRole("heading", { name: "Thân trên A" });
  await waitForSetLogs(db, 1);
  // Unticked: only the new pain's muscles still tell of the report.
  const tick = screen.getByRole("button", { name: `Xong bài – ${nameOf(BENCH)}` });
  fireEvent.click(tick);
  await waitFor(() => expect(tick).toHaveAttribute("aria-pressed", "false"));
  const menu = endMenu();
  expect(within(menu).queryByRole("button", { name: "Huỷ buổi" })).not.toBeInTheDocument();
});

it("never offers the later-day cancel to a session still going past midnight", async () => {
  // Started at 23:55, nothing logged yet at 00:05: still warming up.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-10-29T00:05:00+07:00") });
  await open(
    planOf([item(BENCH, sets(2, 2, 80))]),
    null,
    new Date("2026-10-28T23:55:00+07:00").toISOString(),
  );
  expect(screen.queryByText(/mở từ hôm trước/)).not.toBeInTheDocument();
  // Its own Huỷ buổi stays in the end menu.
  expect(within(endMenu()).getByRole("button", { name: "Huỷ buổi" })).toBeInTheDocument();
});

it("offers to cancel an empty session resumed on a later day, then Hôm nay starts afresh", async () => {
  // Opened at home at 08:00 on the 28th by mistake, resumed at the gym the next evening.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-10-29T19:00:00+07:00") });
  const { db, sessionId, router } = await open(planOf([item(BENCH, sets(2, 2, 80))]), null);
  expect(
    screen.getByText(
      "Buổi này mở từ hôm trước và chưa ghi hiệp nào. Huỷ nó rồi bắt đầu buổi mới ở Hôm nay.",
    ),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Huỷ buổi" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  expect(await outboxOps(db, "session.abandon")).toEqual([
    { op: "session.abandon", id: sessionId, at: expect.any(String), reason: "user" },
  ]);
  expect(await db.activeSession.get("current")).toBeUndefined();
  expect(await screen.findByRole("button", { name: "Bắt đầu" })).toBeInTheDocument();
});

it("holds a wake lock while the session screen is open", async () => {
  const plan = planOf([item(BENCH, sets(2, 2, 80))]);
  const { sessionId } = await seed(plan);
  const wake = fakeWakeLock();
  vi.stubGlobal("navigator", { onLine: true, wakeLock: { request: wake.request } });
  const first = renderAt(`/tap/${sessionId}`);
  await screen.findByRole("heading", { name: "Thân trên A" });
  await waitFor(() => expect(wake.request).toHaveBeenCalledWith("screen"));
  first.unmount();
  await waitFor(() => expect(wake.sentinels[0]?.release).toHaveBeenCalled());

  vi.stubGlobal("navigator", {
    onLine: true,
    wakeLock: {
      request: async () => {
        throw new DOMException("no", "NotAllowedError");
      },
    },
  });
  const refused = renderAt(`/tap/${sessionId}`);
  expect(await screen.findByRole("heading", { name: "Thân trên A" })).toBeInTheDocument();
  refused.unmount();

  vi.stubGlobal("navigator", { onLine: true });
  renderAt(`/tap/${sessionId}`);
  expect(await screen.findByRole("heading", { name: "Thân trên A" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: `Mở bài ${nameOf(BENCH)}` })).toBeInTheDocument();
});

/** A Vietnamese letter with a mark: none may be left on the parts in English. */
const VI_MARK = /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;

it("speaks English on the workout screens when English is on", async () => {
  setLangForTest("en");
  try {
    const benchEn = exerciseById(BENCH)?.nameEn ?? BENCH;
    const { sessionId } = await seed(planOf([item(BENCH, sets(2, 2, 60))]));
    renderAt(`/tap/${sessionId}?bai=upper_a:0`);
    await screen.findByRole("heading", { name: benchEn });

    // The sets and the open set's editor.
    const setsCard = screen.getByRole("region", { name: "Sets" });
    expect(within(setsCard).getAllByText("60 kg · 6–10 reps · 2 reps left")).toHaveLength(2);
    expect(within(setsCard).getByText("Set 1")).toBeInTheDocument();
    expect(screen.getByLabelText("Weight (kg)")).toHaveValue("60");
    expect(screen.getByLabelText("Reps")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "How many more reps could you do?" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Log set" })).toBeDisabled();
    expect(setsCard.textContent).not.toMatch(VI_MARK);
    expect(screen.getByRole("button", { name: `How Forge planned ${benchEn}` })).toHaveTextContent(
      "How Forge planned this exercise",
    );

    // The pain sheet, with its library link.
    fireEvent.click(screen.getByRole("button", { name: "Report pain" }));
    const pain = screen.getByRole("dialog", { name: "How bad is the pain? (0–10)" });
    fireEvent.click(within(pain).getByRole("button", { name: "7" }));
    expect(await within(pain).findByText("Swap the exercise or lower the weight")).toBeVisible();
    expect(within(pain).getByRole("button", { name: "Lower by 10%" })).toBeInTheDocument();
    expect(pain.textContent).not.toMatch(VI_MARK);
    fireEvent.click(within(pain).getByRole("button", { name: "Learn more about reporting pain" }));
    // WhySheet (another screen's file) picks the card's language; either title proves the link.
    const title = await screen.findByText(
      /^(Reporting pain during a workout|Báo đau trong buổi tập)$/,
    );
    // A sibling of the pain sheet, never inside it: Konsta's sheet has no portal and its transform
    // would clip a nested fixed sheet to the pain sheet's height.
    expect(pain).not.toContainElement(title);
    const why = title.closest('[role="dialog"]') as HTMLElement;
    expect(why).not.toBeNull();
    expect(why.parentElement).toBe(pain.parentElement);
  } finally {
    setLangForTest("vi");
  }
});

it("speaks English on the overview and the end of a workout", async () => {
  setLangForTest("en");
  try {
    const benchEn = exerciseById(BENCH)?.nameEn ?? BENCH;
    const { sessionId } = await seed(
      planOf([item(BENCH, sets(2, 2, 60))]),
      new Date(Date.now() - 15 * 60_000).toISOString(),
    );
    renderAt(`/tap/${sessionId}`);
    // The plan's name is the content agent's line: whatever t() makes of it.
    await screen.findByRole("heading", { name: t("Thân trên A") });

    expect(screen.getByText(/^0\/1 exercises done · \d+ min$/)).toBeInTheDocument();
    const list = screen.getByRole("region", { name: "Exercises" });
    expect(within(list).getByText("2 sets · 6–10 reps · 60 kg")).toBeInTheDocument();
    expect(within(list).getByRole("button", { name: `Open ${benchEn}` })).toBeInTheDocument();
    expect(within(list).getByRole("button", { name: `Done – ${benchEn}` })).toBeInTheDocument();
    expect(list.textContent).not.toMatch(VI_MARK);

    // Ticked, so there is something to end (an untouched session offers Cancel instead).
    const done = within(list).getByRole("button", { name: `Done – ${benchEn}` });
    fireEvent.click(done);
    await waitFor(() => expect(done).toHaveAttribute("aria-pressed", "true"));
    fireEvent.click(screen.getByRole("button", { name: "End workout" }));
    const ask = screen.getByRole("dialog", { name: "End this workout" });
    expect(ask.textContent).not.toMatch(VI_MARK);
    fireEvent.click(within(ask).getByRole("button", { name: "End and save" }));

    const sheet = screen.getByRole("dialog", { name: "End workout" });
    expect(within(sheet).getByRole("group", { name: "How hard was it? (1–10)" })).toBeVisible();
    expect(within(sheet).getByRole("radio", { name: "Just right" })).toBeInTheDocument();
    expect(within(sheet).getByRole("group", { name: "Any joint pain?" })).toBeVisible();
    expect(within(sheet).getByText("Rate it from 1 to 10 to save the workout.")).toBeVisible();
    // Everything but the summary, whose plan name is the content agent's line.
    const summary = await within(sheet).findByRole("region", { name: "Workout summary" });
    // Ticked with no set logged: not counted as done.
    expect(within(summary).getByText("0/1 exercises done")).toBeInTheDocument();
    const rest = (sheet.textContent ?? "").replace(summary.textContent ?? "", "");
    expect(rest).not.toMatch(VI_MARK);
    expect(summary.textContent?.replace(t("Thân trên A"), "")).not.toMatch(VI_MARK);
  } finally {
    setLangForTest("vi");
  }
});
