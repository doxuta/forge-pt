import { exerciseById } from "@forge/content";
import type {
  PlannedExercise,
  PlannedSession,
  PlannedSet,
  SessionDetail,
  SyncOp,
  WeekOverview,
} from "@forge/engine";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { expect, it, onTestFinished, vi } from "vitest";
import { SetRow } from "../src/components/SetRow.tsx";
import { useTodayDone } from "../src/components/TodayDone.tsx";
import { type ActiveSession, openUserDb } from "../src/data/db.ts";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { mockFetch, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };
const BENCH = "barbell-bench-press";
const ROW = "barbell-row";
const nameOf = (id: string) => exerciseById(id)?.nameVi ?? id;

const sets = (n: number, loadKg: number | null): PlannedSet[] =>
  Array.from({ length: n }, () => ({ targetReps: [6, 10], targetRir: 2, loadKg }));

const item = (itemKey: string, exerciseId: string, s: PlannedSet[]): PlannedExercise => ({
  itemKey,
  exerciseId,
  role: "main",
  sets: s,
  restSec: 120,
  substitutes: [],
  reasons: [],
});

const PLAN: PlannedSession = {
  templateKey: "ul4",
  slotKey: "upper_a",
  nameVi: "Thân trên A",
  exercises: [item("upper_a:0", BENCH, sets(2, 80)), item("upper_a:1", ROW, sets(2, 60))],
  estimatedMinutes: 55,
  deload: false,
  reasons: [],
};

const NOW = new Date().toISOString();
type Log = ActiveSession["logs"][number];
const logged = (sessionId: string, itemKey: string, exerciseId: string, i: number, kg: number) =>
  ({
    id: crypto.randomUUID(),
    sessionId,
    exerciseId,
    setIndex: i,
    loadKg: kg,
    reps: 8,
    rir: 2,
    pain: null,
    isWarmup: false,
    completedAt: NOW,
    swappedFrom: null,
    itemKey,
  }) satisfies Log;

function sessionOf(sessionId: string, logs: Log[] = []): ActiveSession {
  return {
    sessionId,
    slotKey: PLAN.slotKey,
    templateKey: PLAN.templateKey,
    plan: PLAN,
    startedAt: NOW,
    logs,
    swaps: {},
    nextLoads: {},
    pendingPain: null,
    restStartedAt: null,
  };
}

async function openLive(logs: (id: string) => Log[] = () => []) {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  const sessionId = crypto.randomUUID();
  const db = openUserDb("u1");
  await db.activeSession.put(sessionOf(sessionId, logs(sessionId)), "current");
  mockFetch({}); // offline: every op stays queued
  renderAt(`/tap/${sessionId}`);
  await screen.findByRole("heading", { name: "Thân trên A" });
  return { db, sessionId };
}

const opsOf = async <K extends SyncOp["op"]>(db: ReturnType<typeof openUserDb>, op: K) =>
  (await db.outbox.toArray()).map((r) => r.op).filter((o) => o.op === op) as Extract<
    SyncOp,
    { op: K }
  >[];
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const setButton = (n: number) => screen.getByRole("button", { name: new RegExp(`^Hiệp ${n}`) });
/** From the overview into one exercise's page. */
async function openEx(exerciseId: string) {
  fireEvent.click(await screen.findByRole("button", { name: `Mở bài ${nameOf(exerciseId)}` }));
  await screen.findByRole("heading", { name: nameOf(exerciseId) });
}
const backToOverview = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Quay lại" }));
  await screen.findByRole("heading", { name: "Thân trên A" });
};

it("opens a logged set's numbers for editing in SetRow", () => {
  const onOpen = () => {};
  render(
    <ul>
      <SetRow
        index={0}
        planned={{ targetReps: [6, 10], targetRir: 2, loadKg: 80 }}
        kind="external"
        loadKg={80}
        adjustedFrom={null}
        done={{ loadKg: 80, reps: 8, rir: 2 }}
        onOpen={onOpen}
        form={{
          value: { kg: "80", reps: "8", rir: 2 },
          onChange: () => {},
          onSave: () => {},
          canSave: true,
          onDelete: () => {},
        }}
      />
    </ul>,
  );
  expect(screen.getByRole("button", { name: /^Hiệp 1/ })).toHaveAttribute("aria-expanded", "true");
  expect(screen.getByLabelText<HTMLInputElement>("Tạ (kg)").value).toBe("80");
  expect(screen.getByRole("button", { name: "Lưu thay đổi" })).toBeEnabled();
  expect(screen.getByRole("button", { name: "Xoá hiệp 1" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Xong hiệp" })).not.toBeInTheDocument();
});

it("edits a logged set's kg, reps and RIR during the workout and queues set.edit", async () => {
  const { db } = await openLive((id) => [logged(id, "upper_a:0", BENCH, 0, 80)]);
  await openEx(BENCH);
  fireEvent.click(setButton(1));
  expect(screen.getByLabelText<HTMLInputElement>("Tạ (kg)").value).toBe("80");
  type("Tạ (kg)", "72,5");
  type("Số lần", "6");
  fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
  await waitFor(async () => expect(await opsOf(db, "set.edit")).toHaveLength(1));
  const [edit] = await opsOf(db, "set.edit");
  const active = await db.activeSession.get("current");
  expect(edit).toMatchObject({ setId: active?.logs[0]?.id, loadKg: 72.5, reps: 6, rir: 2 });
  expect(active?.logs[0]).toMatchObject({ loadKg: 72.5, reps: 6 });
  expect(await screen.findByText("Xong: 72,5 kg × 6 · còn dư 2 lần")).toBeInTheDocument();
  // The set after it follows the corrected numbers, as if they had been logged.
  expect(active?.nextLoads["upper_a:0:1"]).toBeDefined();
});

it("logs sets in any order: the second exercise's second set first", async () => {
  const { db } = await openLive();
  await openEx(ROW);
  fireEvent.click(setButton(2));
  expect(screen.getByLabelText<HTMLInputElement>("Tạ (kg)").value).toBe("60");
  type("Số lần", "9");
  fireEvent.click(
    within(screen.getByRole("group", { name: "Còn làm thêm được mấy lần?" })).getByRole("button", {
      name: "2",
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Xong hiệp" }));
  await waitFor(async () => expect(await opsOf(db, "set.log")).toHaveLength(1));
  expect((await opsOf(db, "set.log"))[0]).toMatchObject({ exerciseId: ROW, setIndex: 1, reps: 9 });
  // Then on to the first set of this exercise still to do, not off to another exercise.
  await waitFor(() => expect(setButton(1)).toHaveAttribute("aria-expanded", "true"));
  expect(screen.getByRole("heading", { name: nameOf(ROW) })).toBeInTheDocument();
});

it("deletes a wrongly logged set and puts it back with Hoàn tác", async () => {
  const { db } = await openLive((id) => [logged(id, "upper_a:0", BENCH, 0, 80)]);
  const before = (await db.activeSession.get("current"))?.logs[0] as Log;
  await openEx(BENCH);
  fireEvent.click(setButton(1));
  fireEvent.click(screen.getByRole("button", { name: "Xoá hiệp 1" }));
  await waitFor(async () => expect(await opsOf(db, "set.delete")).toHaveLength(1));
  expect((await opsOf(db, "set.delete"))[0]).toMatchObject({ setId: before.id });
  expect((await db.activeSession.get("current"))?.logs).toEqual([]);
  expect(screen.getByText(`Đã xoá hiệp 1 – ${nameOf(BENCH)}.`)).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Hoàn tác" }));
  await waitFor(async () => expect(await opsOf(db, "set.log")).toHaveLength(1));
  const { itemKey: _, ...sent } = before;
  expect((await opsOf(db, "set.log"))[0]).toEqual({ op: "set.log", ...sent });
  expect((await db.activeSession.get("current"))?.logs).toEqual([before]);
});

it("ticks an exercise done by hand, unticks it, and counts x/y bài", async () => {
  // One of the bench's sets is logged: a tick with none logged is a skip, not a done exercise.
  const { db } = await openLive((id) => [logged(id, "upper_a:0", BENCH, 0, 80)]);
  expect(screen.getByText(/^0\/2 bài xong/)).toBeInTheDocument();
  const tick = screen.getByRole("button", { name: `Xong bài – ${nameOf(BENCH)}` });
  expect(tick).toHaveAttribute("aria-pressed", "false");
  fireEvent.click(tick);
  expect(await screen.findByText(/^1\/2 bài xong/)).toBeInTheDocument();
  expect(tick).toHaveAttribute("aria-pressed", "true");
  expect((await db.activeSession.get("current"))?.ticks).toEqual({ "upper_a:0": true });
  fireEvent.click(tick);
  expect(await screen.findByText(/^0\/2 bài xong/)).toBeInTheDocument();
});

it("marks an exercise done on its own once every set is logged", async () => {
  await openLive((id) => [
    logged(id, "upper_a:0", BENCH, 0, 80),
    logged(id, "upper_a:0", BENCH, 1, 80),
  ]);
  expect(screen.getByText(/^1\/2 bài xong/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: `Xong bài – ${nameOf(BENCH)}` })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

it("asks before ending: Tập tiếp keeps going, Kết thúc và lưu opens the questions", async () => {
  const { db } = await openLive((id) => [logged(id, "upper_a:0", BENCH, 0, 80)]);
  fireEvent.click(screen.getByRole("button", { name: "Kết thúc buổi" }));
  const ask = screen.getByRole("dialog", { name: "Kết thúc buổi tập" });
  // Only the choices: no list of unlogged sets above them (the owner found it cut off).
  expect(within(ask).queryByText(/hiệp chưa ghi số/)).not.toBeInTheDocument();
  expect(screen.queryByRole("dialog", { name: "Kết thúc buổi" })).not.toBeInTheDocument();
  fireEvent.click(within(ask).getByRole("button", { name: "Tập tiếp" }));
  expect(screen.queryByRole("dialog", { name: "Kết thúc buổi tập" })).not.toBeInTheDocument();
  expect(await opsOf(db, "session.finish")).toEqual([]);

  fireEvent.click(screen.getByRole("button", { name: "Kết thúc buổi" }));
  fireEvent.click(screen.getByRole("button", { name: "Kết thúc và lưu" }));
  expect(screen.getByRole("dialog", { name: "Kết thúc buổi" })).toBeInTheDocument();
});

/** Finishes the open session through both steps and waits for Hôm nay. */
async function finish(db: ReturnType<typeof openUserDb>) {
  fireEvent.click(screen.getByRole("button", { name: "Kết thúc buổi" }));
  fireEvent.click(screen.getByRole("button", { name: "Kết thúc và lưu" }));
  const sheet = screen.getByRole("dialog", { name: "Kết thúc buổi" });
  fireEvent.click(
    within(within(sheet).getByRole("group", { name: "Buổi tập nặng cỡ nào? (1–10)" })).getByRole(
      "button",
      { name: "7" },
    ),
  );
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu buổi tập" }));
  await waitFor(async () => expect(await opsOf(db, "session.finish")).toHaveLength(1));
}

it("keeps a finished session on the device, shows it on Hôm nay and edits it after the end", async () => {
  const { db, sessionId } = await openLive((id) => [logged(id, "upper_a:0", BENCH, 0, 80)]);
  await finish(db);
  const last = await db.activeSession.get("last");
  expect(last).toMatchObject({ sessionId, status: "done", finishedAt: expect.any(String) });
  expect(await db.activeSession.get("current")).toBeUndefined();

  // Hôm nay links to it.
  const today = await screen.findByRole("region", { name: "Buổi hôm nay" });
  fireEvent.click(within(today).getByRole("link", { name: /Thân trên A/ }));
  await screen.findByText(/^Đã kết thúc lúc/);
  expect(screen.getByText("1 hiệp · đã nâng tổng 640 kg")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Kết thúc buổi" })).not.toBeInTheDocument();

  // Fix the weight after finishing.
  await openEx(BENCH);
  fireEvent.click(setButton(1));
  type("Tạ (kg)", "75");
  fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
  await waitFor(async () => expect(await opsOf(db, "set.edit")).toHaveLength(1));
  expect((await opsOf(db, "set.edit"))[0]).toMatchObject({ loadKg: 75, reps: 8 });
  expect((await db.activeSession.get("last"))?.logs[0]?.loadKg).toBe(75);
  expect(await screen.findByText("Xong: 75 kg × 8 · còn dư 2 lần")).toBeInTheDocument();

  // And add a set that was never logged.
  await backToOverview();
  await openEx(ROW);
  fireEvent.click(setButton(1));
  type("Số lần", "10");
  fireEvent.click(
    within(screen.getByRole("group", { name: "Còn làm thêm được mấy lần?" })).getByRole("button", {
      name: "1",
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Xong hiệp" }));
  await waitFor(async () => expect(await opsOf(db, "set.log")).toHaveLength(1));
  expect((await opsOf(db, "set.log"))[0]).toMatchObject({ sessionId, exerciseId: ROW, reps: 10 });
  expect((await db.activeSession.get("last"))?.logs).toHaveLength(2);
});

it("reopens a session finished by mistake, back to the workout screen", async () => {
  // Midday, so "three hours ago" is still today: reopening is a same-day action. Only Date is
  // faked; the real timers keep Dexie and the queries running.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-10-30T12:00:00+07:00") });
  onTestFinished(() => {
    vi.useRealTimers();
  });
  const { db, sessionId } = await openLive((id) => [logged(id, "upper_a:0", BENCH, 0, 80)]);
  await finish(db);
  // Trained for an hour, finished two hours ago.
  const hour = 3_600_000;
  const last = await db.activeSession.get("last");
  if (!last) throw new Error("no finished session");
  await db.activeSession.put(
    {
      ...last,
      startedAt: new Date(Date.now() - 3 * hour).toISOString(),
      finishedAt: new Date(Date.now() - 2 * hour).toISOString(),
    },
    "last",
  );
  renderAt(`/buoi/${sessionId}`);
  fireEvent.click(await screen.findByRole("button", { name: "Mở lại buổi" }));
  await waitFor(async () => expect(await opsOf(db, "session.reopen")).toHaveLength(1));
  const current = await db.activeSession.get("current");
  // The clock picks up at the hour trained, not the three hours since the start: the two hours it
  // sat finished are kept apart (as the server keeps them), the start and its day stay.
  const ran =
    (Date.now() - Date.parse(current?.startedAt ?? "") - (current?.pausedMs ?? 0)) / 60_000;
  expect(ran).toBeGreaterThan(59);
  expect(ran).toBeLessThan(62);
  expect(Date.now() - Date.parse(current?.startedAt ?? "")).toBe(3 * hour);
  expect(current).toMatchObject({ sessionId, logs: [expect.objectContaining({ loadKg: 80 })] });
  expect(current?.status).toBeUndefined();
  expect(await db.activeSession.get("last")).toBeUndefined();
  expect(await screen.findByRole("button", { name: "Kết thúc buổi" })).toBeInTheDocument();
});

it("fixes a logged set of a 2-day-old session, but adds no set and offers no Mở lại buổi", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  const db = openUserDb("u1");
  const id = crypto.randomUUID();
  const day = 86_400_000;
  // Finished two days ago and kept on this device.
  await db.activeSession.put(
    {
      // 8 kg typed for 80.
      ...sessionOf(id, [logged(id, "upper_a:0", BENCH, 0, 8)]),
      startedAt: new Date(Date.now() - 2 * day - 3_600_000).toISOString(),
      status: "done",
      finishedAt: new Date(Date.now() - 2 * day).toISOString(),
    },
    "last",
  );
  mockFetch({}); // offline: the device's copy is the one shown
  renderAt(`/buoi/${id}`);
  expect(
    await screen.findByText(
      "Buổi đã qua ngày. Bạn vẫn sửa hoặc xoá được hiệp đã ghi trong 7 ngày.",
    ),
  ).toBeInTheDocument();
  expect(screen.queryByText("Buổi đã qua ngày, chỉ xem được.")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Mở lại buổi" })).not.toBeInTheDocument();
  // No ticking either: that is adding to the session.
  expect(
    screen.queryByRole("button", { name: `Xong bài – ${nameOf(ROW)}` }),
  ).not.toBeInTheDocument();

  await openEx(BENCH);
  // Set 2 was never logged: it stays as planned.
  expect(screen.queryByRole("button", { name: /^Hiệp 2/ })).not.toBeInTheDocument();
  fireEvent.click(setButton(1));
  expect(screen.getByRole("button", { name: "Xoá hiệp 1" })).toBeInTheDocument();
  type("Tạ (kg)", "80");
  fireEvent.click(screen.getByRole("button", { name: "Lưu thay đổi" }));
  await waitFor(async () => expect(await opsOf(db, "set.edit")).toHaveLength(1));
  expect((await opsOf(db, "set.edit"))[0]).toMatchObject({ loadKg: 80, reps: 8 });
  expect((await db.activeSession.get("last"))?.logs[0]?.loadKg).toBe(80);
  expect(await screen.findByText("Xong: 80 kg × 8 · còn dư 2 lần")).toBeInTheDocument();
});

// registerType "prompt": an old bundle can finish, and later open, a session holding a lift its
// catalog lacks. It must not crash on the finish sheet or the session's page.
const SLAM = "medicine-ball-slam";

it("finishes and reopens a session holding a lift this bundle does not know", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  const sessionId = crypto.randomUUID();
  const db = openUserDb("u1");
  await db.activeSession.put(
    {
      ...sessionOf(sessionId, [
        { ...logged(sessionId, "upper_a:0", SLAM, 0, 0), loadKg: null, rir: null, reps: 6 },
        logged(sessionId, "upper_a:1", ROW, 0, 60),
      ]),
      plan: {
        ...PLAN,
        exercises: [
          { ...item("upper_a:0", SLAM, sets(1, null)), role: "plyo" },
          item("upper_a:1", ROW, sets(2, 60)),
        ],
      },
    },
    "current",
  );
  mockFetch({});
  renderAt(`/tap/${sessionId}`);
  await screen.findByRole("heading", { name: "Thân trên A" });
  await finish(db);
  const today = await screen.findByRole("region", { name: "Buổi hôm nay" });
  fireEvent.click(within(today).getByRole("link", { name: /Thân trên A/ }));
  await screen.findByText(/^Đã kết thúc lúc/);
  await openEx(SLAM);
  expect(screen.getByRole("heading", { name: SLAM })).toBeInTheDocument();

  // The server's copy, as another device would open it.
  cleanup();
  const id = crypto.randomUUID();
  const detail: SessionDetail = {
    id,
    slotKey: "upper_a",
    templateKey: "ul4",
    status: "done",
    startedAt: new Date(Date.now() - 86_400_000).toISOString(),
    finishedAt: new Date(Date.now() - 86_400_000 + 3_600_000).toISOString(),
    plan: { ...PLAN, exercises: [{ ...item("upper_a:0", SLAM, sets(1, null)), role: "plyo" }] },
    logs: [
      {
        ...logged(id, "x", SLAM, 0, 0),
        loadKg: null,
        rir: null,
        reps: 6,
        itemKey: undefined,
      } as unknown as Log,
    ],
    records: [],
    editable: false,
    setsEditable: false,
  };
  mockFetch({ [`/api/sessions/${id}`]: [200, detail] });
  renderAt(`/buoi/${id}`);
  await openEx(SLAM);
  expect(screen.getByRole("heading", { name: SLAM })).toBeInTheDocument();
});

// The same for seconds (spec §4.7): an old bundle meets holds it does not know, and this one must
// finish and reopen a session holding a hold, a carry and a hold from a later catalog, and read a
// record of a kind it has never seen as nothing rather than crash.
const FUTURE_HOLD = "future-hold";

it("finishes and reopens a session holding holds and a carry, one from a later catalog", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  const sessionId = crypto.randomUUID();
  const secs = (n: number, loadKg: number | null): PlannedSet[] =>
    Array.from({ length: n }, () => ({ targetReps: [20, 60], targetRir: null, loadKg }));
  const held = (id: string, key: string, exerciseId: string, reps: number, kg: number | null) => ({
    ...logged(id, key, exerciseId, 0, 0),
    loadKg: kg,
    rir: null,
    reps,
  });
  const exercises = [
    item("upper_a:0", "front-plank", secs(1, null)),
    item("upper_a:1", "farmer-carry", secs(1, 20)),
    item("upper_a:2", FUTURE_HOLD, secs(1, null)),
    item("upper_a:3", ROW, sets(1, 60)),
  ];
  const db = openUserDb("u1");
  await db.activeSession.put(
    {
      ...sessionOf(sessionId, [
        held(sessionId, "upper_a:0", "front-plank", 45, null),
        held(sessionId, "upper_a:1", "farmer-carry", 60, 20),
        held(sessionId, "upper_a:2", FUTURE_HOLD, 45, null),
        logged(sessionId, "upper_a:3", ROW, 0, 60),
      ]),
      plan: { ...PLAN, exercises },
    },
    "current",
  );
  mockFetch({});
  renderAt(`/tap/${sessionId}`);
  await screen.findByRole("heading", { name: "Thân trên A" });
  await finish(db);
  const today = await screen.findByRole("region", { name: "Buổi hôm nay" });
  fireEvent.click(within(today).getByRole("link", { name: /Thân trên A/ }));
  await screen.findByText(/^Đã kết thúc lúc/);
  // 60 kg × 8 only: the carry's 20 kg × 60 s is no kg moved.
  expect(screen.getByText("4 hiệp · đã nâng tổng 480 kg")).toBeInTheDocument();
  await openEx("front-plank");
  expect(screen.getByText("Xong: 45 giây")).toBeInTheDocument();
  await backToOverview();
  await openEx(FUTURE_HOLD);
  expect(screen.getByRole("heading", { name: FUTURE_HOLD })).toBeInTheDocument();

  // The server's copy, records included, as another device would open it.
  cleanup();
  const id = crypto.randomUUID();
  const detail: SessionDetail = {
    id,
    slotKey: "upper_a",
    templateKey: "ul4",
    status: "done",
    startedAt: new Date(Date.now() - 86_400_000).toISOString(),
    finishedAt: new Date(Date.now() - 86_400_000 + 3_600_000).toISOString(),
    plan: { ...PLAN, exercises },
    logs: [
      { ...held(id, "x", "front-plank", 60, null), itemKey: undefined } as unknown as Log,
      { ...held(id, "x", FUTURE_HOLD, 45, null), itemKey: undefined } as unknown as Log,
    ],
    records: [
      { exerciseId: "front-plank", kind: "seconds", value: 60, previous: 45 },
      // A kind from a later server than this bundle.
      {
        exerciseId: FUTURE_HOLD,
        kind: "later",
        value: 1,
        previous: 0,
      } as unknown as SessionDetail["records"][number],
    ],
    editable: false,
    setsEditable: false,
  };
  mockFetch({ [`/api/sessions/${id}`]: [200, detail] });
  renderAt(`/buoi/${id}`);
  expect(
    await screen.findByText(`${nameOf("front-plank")} — 60 giây (trước 45 giây)`),
  ).toBeInTheDocument();
  await openEx(FUTURE_HOLD);
  expect(screen.getByRole("heading", { name: FUTURE_HOLD })).toBeInTheDocument();
});

it("follows the server's setsEditable for a session this device does not have", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  openUserDb("u1");
  const id = crypto.randomUUID();
  const detail: SessionDetail = {
    id,
    slotKey: "upper_a",
    templateKey: "ul4",
    status: "done",
    startedAt: new Date(Date.now() - 3 * 86_400_000).toISOString(),
    finishedAt: new Date(Date.now() - 3 * 86_400_000 + 3_600_000).toISOString(),
    plan: PLAN,
    logs: [{ ...logged(id, "x", BENCH, 0, 80), itemKey: undefined } as unknown as Log],
    records: [],
    editable: false,
    setsEditable: true,
  };
  mockFetch({ [`/api/sessions/${id}`]: [200, detail] });
  renderAt(`/buoi/${id}`);
  await screen.findByText("Buổi đã qua ngày. Bạn vẫn sửa hoặc xoá được hiệp đã ghi trong 7 ngày.");
  expect(screen.queryByRole("button", { name: "Mở lại buổi" })).not.toBeInTheDocument();
  await openEx(BENCH);
  fireEvent.click(setButton(1));
  expect(screen.getByRole("button", { name: "Lưu thay đổi" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^Hiệp 2/ })).not.toBeInTheDocument();
});

it("keeps the device's last session on Hôm nay for 6 hours after it ran past midnight", async () => {
  // 00:50 on the 29th; the session ran from 23:30 on the 28th to 00:45.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-10-29T00:50:00+07:00") });
  onTestFinished(() => {
    vi.useRealTimers();
  });
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  const db = openUserDb("u1");
  const id = crypto.randomUUID();
  await db.activeSession.put(
    {
      ...sessionOf(id),
      startedAt: "2026-10-28T16:30:00.000Z",
      status: "done",
      finishedAt: "2026-10-28T17:45:00.000Z",
    },
    "last",
  );
  mockFetch({ "/api/sessions/today": [200, []] });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { result, rerender } = renderHook(() => useTodayDone(), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  });
  await waitFor(() =>
    expect(result.current).toEqual([{ id, nameVi: "Thân trên A", abandoned: false }]),
  );
  vi.setSystemTime(new Date("2026-10-29T06:45:00+07:00"));
  rerender();
  expect(result.current).toHaveLength(1);
  // 07:00: the day's own session is offered again.
  vi.setSystemTime(new Date("2026-10-29T07:00:00+07:00"));
  rerender();
  expect(result.current).toEqual([]);
});

it("shows a session read from the server, read only once its week is over", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  openUserDb("u1");
  const id = crypto.randomUUID();
  const detail: SessionDetail = {
    id,
    slotKey: "upper_a",
    templateKey: "ul4",
    status: "done",
    startedAt: "2026-10-26T11:00:00.000Z",
    finishedAt: "2026-10-26T12:00:00.000Z",
    plan: PLAN,
    logs: [
      { ...logged(id, "x", BENCH, 0, 82.5), itemKey: undefined } as unknown as Log,
      { ...logged(id, "x", ROW, 0, 60), itemKey: undefined } as unknown as Log,
    ],
    records: [{ exerciseId: BENCH, kind: "e1rm", value: 110, previous: 106.7 }],
    editable: false,
    setsEditable: false,
  };
  mockFetch({ [`/api/sessions/${id}`]: [200, detail] });
  renderAt(`/buoi/${id}`);
  expect(await screen.findByRole("heading", { name: "Kỷ lục buổi này" })).toBeInTheDocument();
  expect(screen.getByText("Buổi đã qua ngày, chỉ xem được.")).toBeInTheDocument();
  await openEx(BENCH);
  expect(screen.getByText("Xong: 82,5 kg × 8 · còn dư 2 lần")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^Hiệp 1/ })).not.toBeInTheDocument();
  await backToOverview();
  await openEx(ROW);
  expect(screen.getByText("Xong: 60 kg × 8 · còn dư 2 lần")).toBeInTheDocument();
  await backToOverview();
  expect(screen.queryByRole("button", { name: "Mở lại buổi" })).not.toBeInTheDocument();
});

it("links Tuần's done sessions to their detail page", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  openUserDb("u1");
  const id = crypto.randomUUID();
  const week: WeekOverview = {
    weekStart: "2026-10-26",
    sessions: [
      {
        id,
        slotKey: "upper_a",
        nameVi: "Thân trên A",
        status: "done",
        day: "2026-10-26",
        minutes: 58,
      },
      { slotKey: "lower_a", nameVi: "Thân dưới A", status: "planned", day: null, minutes: 60 },
    ],
    volume: [],
    deload: null,
    stalls: [],
    weekTarget: 3,
    templateSlots: 4,
  };
  mockFetch({ "/api/week": [200, week] });
  renderAt("/tuan-nay");
  const link = await screen.findByRole("link", { name: /Thân trên A/ });
  expect(link).toHaveAttribute("href", `/buoi/${id}`);
  expect(screen.queryByRole("link", { name: /Thân dưới A/ })).not.toBeInTheDocument();
});

it("names a ticked exercise that still lacks its numbers when ending", async () => {
  // Bench with one of its sets logged, then both exercises ticked done by hand.
  await openLive((id) => [logged(id, "upper_a:0", BENCH, 2, 40)]);
  for (const tick of screen.getAllByRole("button", { name: /^Xong bài – / }))
    if (tick.getAttribute("aria-pressed") === "false") fireEvent.click(tick);
  // The bench counts (a set is logged); the other one, ticked with none, was skipped.
  expect(await screen.findByText(/^1\/2 bài xong/)).toBeInTheDocument();
  await waitFor(() => expect(screen.getByText("Bỏ qua, chưa ghi hiệp nào")).toBeInTheDocument());
  fireEvent.click(screen.getByRole("button", { name: "Kết thúc buổi" }));
  const ask = screen.getByRole("dialog", { name: "Kết thúc buổi tập" });
  expect(within(ask).getByRole("button", { name: "Kết thúc và lưu" })).toBeInTheDocument();
});
