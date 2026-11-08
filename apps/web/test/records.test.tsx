import { exerciseById } from "@forge/content";
import type {
  PersonalBest,
  PlannedExercise,
  PlannedSession,
  PlannedSet,
  SyncOp,
} from "@forge/engine";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Dexie } from "dexie";
import { afterEach, expect, it, vi } from "vitest";
import { RecordCelebration, recordLine } from "../src/components/RecordCelebration.tsx";
import { doneText } from "../src/components/SetRow.tsx";
import { type ActiveSession, openUserDb } from "../src/data/db.ts";
import { getRecord, refreshRecords } from "../src/data/records.ts";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { setLangForTest } from "../src/lib/i18n.ts";
import { mockFetch, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };

const BENCH = "barbell-bench-press"; // external, e1RM
const PUSH_UP = "push-up"; // bodyweight: most reps
const PEC_DECK = "pec-deck"; // external, not e1RM: heaviest load at >= 10 reps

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

const planOf = (exercises: PlannedExercise[]): PlannedSession => ({
  templateKey: "ul4",
  slotKey: "upper_a",
  nameVi: "Thân trên A",
  exercises,
  estimatedMinutes: 55,
  deload: false,
  reasons: [],
});

const activeOf = (plan: PlannedSession): ActiveSession => ({
  sessionId: crypto.randomUUID(),
  slotKey: plan.slotKey,
  templateKey: plan.templateKey,
  plan,
  startedAt: "2026-10-28T01:00:00.000Z",
  logs: [],
  swaps: {},
  nextLoads: {},
  pendingPain: null,
  restStartedAt: null,
});

async function open(plan: PlannedSession, records: PersonalBest[]) {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  const active = activeOf(plan);
  const db = openUserDb("u1");
  await db.activeSession.put(active, "current");
  await db.records.bulkPut(records);
  const fetchMock = mockFetch({}); // the gym has no signal: every request fails
  const first = plan.exercises[0];
  renderAt(`/tap/${active.sessionId}?bai=${encodeURIComponent(first?.itemKey ?? "")}`);
  await screen.findByRole("heading", { name: exerciseById(first?.exerciseId ?? "")?.nameVi });
  return { db, fetchMock };
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

/** Back to the overview of the session: the one place with Kết thúc. */
const toOverview = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Quay lại" }));
  await screen.findByRole("heading", { name: "Thân trên A" });
};

async function logSet(
  db: ReturnType<typeof openUserDb>,
  v: { kg?: string; reps: string; ex?: string },
) {
  if (v.ex) {
    await toOverview();
    fireEvent.click(await screen.findByRole("button", { name: `Mở bài ${nameOf(v.ex)}` }));
    await screen.findByRole("heading", { name: nameOf(v.ex) });
  }
  const before = (await db.activeSession.get("current"))?.logs.length ?? 0;
  if (v.kg !== undefined) type("Tạ (kg)", v.kg);
  type("Số lần", v.reps);
  fireEvent.click(
    within(screen.getByRole("group", { name: "Còn làm thêm được mấy lần?" })).getByRole("button", {
      name: "2",
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Xong hiệp" }));
  await waitFor(async () =>
    expect((await db.activeSession.get("current"))?.logs).toHaveLength(before + 1),
  );
}

const card = () => screen.queryByText(/^Kỷ lục mới:/);

/** Finishes the session through the FinishSheet and waits until it is gone. */
async function finish(db: ReturnType<typeof openUserDb>) {
  await toOverview();
  fireEvent.click(screen.getByRole("button", { name: "Kết thúc buổi" }));
  // Asked first, so a stray tap never ends the session.
  fireEvent.click(screen.getByRole("button", { name: "Kết thúc và lưu" }));
  const sheet = screen.getByRole("dialog", { name: "Kết thúc buổi" });
  fireEvent.click(
    within(within(sheet).getByRole("group", { name: "Buổi tập nặng cỡ nào? (1–10)" })).getByRole(
      "button",
      { name: "6" },
    ),
  );
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu buổi tập" }));
  await waitFor(async () => expect(await db.activeSession.get("current")).toBeUndefined());
}

const recordsCalls = (fetchMock: ReturnType<typeof mockFetch>) =>
  fetchMock.mock.calls.filter(([input]) => String(input).includes("/api/records"));

afterEach(() => {
  vi.useRealTimers();
});

it("celebrates a new e1RM offline, once, lists it when finishing and keeps it", async () => {
  const { db, fetchMock } = await open(planOf([item("upper_a:0", BENCH, sets(3, 70))]), [
    { exerciseId: BENCH, kind: "e1rm", value: 80 },
  ]);
  // The app's own refresh on opening is not part of the celebration: wait for it, then watch.
  await waitFor(() => expect(recordsCalls(fetchMock)).not.toHaveLength(0));
  fetchMock.mockClear();
  // 70 kg × 8 with 2 in reserve: Epley over 10 reps to failure = 93,3 kg.
  await logSet(db, { kg: "70", reps: "8" });
  const text = `Kỷ lục mới: ${nameOf(BENCH)} — sức mạnh ước tính 93,3 kg (trước 80 kg)`;
  expect(await screen.findByText(text)).toBeInTheDocument();
  // Measured against the stored record only: no request for records.
  expect(recordsCalls(fetchMock)).toEqual([]);
  expect(screen.getByText(text).closest('[role="status"]')).not.toBeNull();
  const active = await db.activeSession.get("current");
  expect(active?.newRecords).toEqual([
    { exerciseId: BENCH, kind: "e1rm", value: (70 * 40) / 30, previous: 80 },
  ]);

  // The same set again beats the stored record but not the one just celebrated.
  fireEvent.click(screen.getByRole("button", { name: "Đóng" }));
  expect(card()).not.toBeInTheDocument();
  await logSet(db, { kg: "70", reps: "8" });
  expect(card()).not.toBeInTheDocument();
  expect((await db.activeSession.get("current"))?.newRecords).toHaveLength(1);

  await toOverview();
  fireEvent.click(screen.getByRole("button", { name: "Kết thúc buổi" }));
  // Asked first, so a stray tap never ends the session.
  fireEvent.click(screen.getByRole("button", { name: "Kết thúc và lưu" }));
  const sheet = screen.getByRole("dialog", { name: "Kết thúc buổi" });
  expect(within(sheet).getByRole("heading", { name: "Kỷ lục buổi này" })).toBeInTheDocument();
  expect(
    within(sheet).getByText(`${nameOf(BENCH)} — sức mạnh ước tính 93,3 kg (trước 80 kg)`),
  ).toBeInTheDocument();

  // Still offline after finishing: the next session measures against 93,3, not 80.
  fireEvent.click(
    within(within(sheet).getByRole("group", { name: "Buổi tập nặng cỡ nào? (1–10)" })).getByRole(
      "button",
      { name: "6" },
    ),
  );
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu buổi tập" }));
  await waitFor(async () => expect(await db.activeSession.get("current")).toBeUndefined());
  await waitFor(async () =>
    expect(await getRecord(BENCH)).toEqual({
      exerciseId: BENCH,
      kind: "e1rm",
      value: (70 * 40) / 30,
    }),
  );
});

it("stores every exercise's session best when finishing offline, celebrated or not", async () => {
  const { db } = await open(
    planOf([item("upper_a:0", BENCH, sets(2, 70)), item("upper_a:1", PUSH_UP, sets(1, null))]),
    [{ exerciseId: BENCH, kind: "e1rm", value: 90 }],
  );
  await logSet(db, { kg: "70", reps: "8" }); // 93,3: celebrated
  expect(await screen.findByText(/^Kỷ lục mới:/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Đóng" }));
  await logSet(db, { kg: "70,25", reps: "8" }); // 93,67: under 0,5 kg more, not celebrated
  await logSet(db, { reps: "12", ex: PUSH_UP }); // push-ups, no stored record: a first time
  expect(card()).not.toBeInTheDocument();
  await finish(db);
  await waitFor(async () =>
    expect(await getRecord(BENCH)).toEqual({
      exerciseId: BENCH,
      kind: "e1rm",
      value: 70.25 * (1 + 10 / 30),
    }),
  );
  expect(await getRecord(PUSH_UP)).toEqual({ exerciseId: PUSH_UP, kind: "reps", value: 12 });
});

it("keeps the stored records while sets are still queued for the server", async () => {
  const db = openUserDb("u1");
  await db.records.put({ exerciseId: BENCH, kind: "e1rm", value: 93 });
  const op: SyncOp = {
    op: "session.abandon",
    id: crypto.randomUUID(),
    at: "2026-10-28T02:00:00.000Z",
    reason: "user",
  };
  await db.outbox.add({ op, createdAt: 1 });
  // The sync fails (no route), the records request works: its 90 lacks the queued sets.
  mockFetch({
    "/api/records": [200, { records: [{ exerciseId: BENCH, kind: "e1rm", value: 90 }] }],
  });
  await refreshRecords();
  expect(await getRecord(BENCH)).toEqual({ exerciseId: BENCH, kind: "e1rm", value: 93 });

  // Once the outbox is through, the server's records win, lower or not.
  mockFetch({
    "/api/sync": [200, { applied: 1, duplicates: 0, rejected: [] }],
    "/api/records": [200, { records: [{ exerciseId: BENCH, kind: "e1rm", value: 90 }] }],
  });
  await refreshRecords();
  expect(await db.outbox.count()).toBe(0);
  expect(await getRecord(BENCH)).toEqual({ exerciseId: BENCH, kind: "e1rm", value: 90 });
});

it("fetches the records when the app opens online", async () => {
  // Nothing opens the DB here: the app itself must, before the refresh runs.
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  mockFetch({
    "/api/records": [200, { records: [{ exerciseId: BENCH, kind: "e1rm", value: 90 }] }],
  });
  renderAt("/");
  await waitFor(async () =>
    expect(await openUserDb("u1").records.get(BENCH)).toEqual({
      exerciseId: BENCH,
      kind: "e1rm",
      value: 90,
    }),
  );
});

it("celebrates again only above the level just celebrated", async () => {
  const { db } = await open(planOf([item("upper_a:0", BENCH, sets(3, 70))]), [
    { exerciseId: BENCH, kind: "e1rm", value: 80 },
  ]);
  await logSet(db, { kg: "70", reps: "8" });
  expect(await screen.findByText(/^Kỷ lục mới:/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Đóng" }));
  await logSet(db, { kg: "75", reps: "8" });
  expect(
    await screen.findByText(
      `Kỷ lục mới: ${nameOf(BENCH)} — sức mạnh ước tính 100 kg (trước 93,3 kg)`,
    ),
  ).toBeInTheDocument();
  // One entry per exercise, still measured against the record the session started with.
  expect((await db.activeSession.get("current"))?.newRecords).toEqual([
    { exerciseId: BENCH, kind: "e1rm", value: 100, previous: 80 },
  ]);
});

it("does not celebrate an exercise without a stored record", async () => {
  const { db } = await open(planOf([item("upper_a:0", BENCH, sets(2, 70))]), []);
  await logSet(db, { kg: "70", reps: "8" });
  await logSet(db, { kg: "80", reps: "8" });
  expect(card()).not.toBeInTheDocument();
  expect((await db.activeSession.get("current"))?.newRecords ?? []).toEqual([]);

  await toOverview();
  fireEvent.click(screen.getByRole("button", { name: "Kết thúc buổi" }));
  // Asked first, so a stray tap never ends the session.
  fireEvent.click(screen.getByRole("button", { name: "Kết thúc và lưu" }));
  const sheet = screen.getByRole("dialog", { name: "Kết thúc buổi" });
  expect(within(sheet).queryByText("Kỷ lục buổi này")).not.toBeInTheDocument();
});

it("words load and reps records in kg and lần", async () => {
  const { db } = await open(
    planOf([item("upper_a:0", PEC_DECK, sets(1, 40)), item("upper_a:1", PUSH_UP, sets(1, null))]),
    [
      { exerciseId: PEC_DECK, kind: "load", value: 40 },
      { exerciseId: PUSH_UP, kind: "reps", value: 10 },
    ],
  );
  await logSet(db, { kg: "42,5", reps: "12" });
  expect(
    await screen.findByText(`Kỷ lục mới: ${nameOf(PEC_DECK)} — 42,5 kg (trước 40 kg)`),
  ).toBeInTheDocument();
  await logSet(db, { reps: "12", ex: PUSH_UP });
  expect(
    await screen.findByText(`Kỷ lục mới: ${nameOf(PUSH_UP)} — 12 lần (trước 10 lần)`),
  ).toBeInTheDocument();
});

it("hides the card by itself after 6 seconds", () => {
  vi.useFakeTimers();
  const onClose = vi.fn();
  render(<RecordCelebration text="Kỷ lục mới: X — 12 lần (trước 10 lần)" onClose={onClose} />);
  expect(screen.getByRole("status")).toHaveTextContent("Kỷ lục mới: X");
  act(() => vi.advanceTimersByTime(5999));
  expect(onClose).not.toHaveBeenCalled();
  act(() => vi.advanceTimersByTime(1));
  expect(onClose).toHaveBeenCalledTimes(1);
});

it("lets taps through to the workout, except on Đóng, and stays under the bar", () => {
  render(<RecordCelebration text="Kỷ lục mới: X — 12 lần (trước 10 lần)" onClose={() => {}} />);
  const status = screen.getByRole("status");
  // jsdom has no layout: these classes are the guard. The bar is z-30, its sheets z-40.
  expect(status).toHaveClass("pointer-events-none", "z-20");
  expect([...status.querySelectorAll(".pointer-events-auto")]).toEqual([
    screen.getByRole("button", { name: "Đóng" }),
  ]);
});

it("keeps every decimal of a lifted load, while the estimate rounds to 0,1 kg", () => {
  // A 31,25 kg load (KG_PATTERN takes two decimals) must not read 31,3 anywhere it is shown.
  expect(recordLine({ exerciseId: PEC_DECK, kind: "load", value: 31.25, previous: 30 })).toBe(
    `${nameOf(PEC_DECK)} — 31,25 kg (trước 30 kg)`,
  );
  expect(doneText({ loadKg: 31.25, reps: 8, rir: null })).toBe("31,25 kg × 8");
  expect(recordLine({ exerciseId: BENCH, kind: "e1rm", value: 93.333, previous: 80 })).toBe(
    `${nameOf(BENCH)} — sức mạnh ước tính 93,3 kg (trước 80 kg)`,
  );
  // A hold's record is in seconds (spec §4.7).
  expect(recordLine({ exerciseId: "front-plank", kind: "seconds", value: 60, previous: 45 })).toBe(
    `${nameOf("front-plank")} — 60 giây (trước 45 giây)`,
  );
});

it("names records in English when English is on", () => {
  setLangForTest("en");
  try {
    const bench = exerciseById(BENCH)?.nameEn;
    const pushUp = exerciseById(PUSH_UP)?.nameEn;
    // numberVi keeps the page's language from load (a switch reloads), so the decimal mark may vary.
    expect(recordLine({ exerciseId: BENCH, kind: "e1rm", value: 93.333, previous: 80 })).toMatch(
      new RegExp(`^${bench} — estimated max 93[.,]3 kg \\(was 80 kg\\)$`),
    );
    expect(recordLine({ exerciseId: PUSH_UP, kind: "reps", value: 12, previous: 10 })).toBe(
      `${pushUp} — 12 reps (was 10)`,
    );
    expect(
      recordLine({ exerciseId: "front-plank", kind: "seconds", value: 60, previous: 45 }),
    ).toBe(`${exerciseById("front-plank")?.nameEn} — 60 s (was 45 s)`);
    render(<RecordCelebration text="New record: X" onClose={() => {}} />);
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
  } finally {
    setLangForTest("vi");
  }
});

it("refreshes the stored records from the server", async () => {
  const db = openUserDb("u1");
  await db.records.bulkPut([
    { exerciseId: BENCH, kind: "e1rm", value: 80 },
    { exerciseId: PUSH_UP, kind: "reps", value: 10 },
  ]);
  mockFetch({
    "/api/records": [200, { records: [{ exerciseId: BENCH, kind: "e1rm", value: 90 }] }],
  });
  await refreshRecords();
  expect(await db.records.toArray()).toEqual([{ exerciseId: BENCH, kind: "e1rm", value: 90 }]);
  expect(await getRecord(BENCH)).toEqual({ exerciseId: BENCH, kind: "e1rm", value: 90 });

  // Offline it keeps what it has and does not throw.
  mockFetch({});
  await refreshRecords();
  expect(await getRecord(BENCH)).toEqual({ exerciseId: BENCH, kind: "e1rm", value: 90 });
});

it("keeps the outbox and the active session when upgrading from version 1", async () => {
  const old = new Dexie("forge-u1");
  old
    .version(1)
    .stores({ cachedPlan: "", activeSession: "", outbox: "++seq", deadLetter: "++seq" });
  const active = activeOf(planOf([item("upper_a:0", BENCH, sets(1, 70))]));
  const op = { op: "session.abandon", id: active.sessionId, at: "2026-10-28T02:00:00.000Z" };
  await old.table("activeSession").put(active, "current");
  await old.table("outbox").add({ op, createdAt: 1 });
  old.close();

  const db = openUserDb("u1");
  expect(await db.activeSession.get("current")).toEqual(active);
  expect(await db.outbox.toArray()).toEqual([{ seq: 1, op, createdAt: 1 }]);
  await db.records.put({ exerciseId: BENCH, kind: "e1rm", value: 80 });
  expect(await db.records.count()).toBe(1);
});
