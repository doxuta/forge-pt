import { exerciseById } from "@forge/content";
import { localDate, type PlannedSession } from "@forge/engine";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { FinishSheet } from "../src/components/FinishSheet.tsx";
import { type ActiveSession, openUserDb, type SessionRecord } from "../src/data/db.ts";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { useCountUp } from "../src/lib/countUp.ts";
import { setLangForTest, t } from "../src/lib/i18n.ts";
import { saveCopy } from "../src/lib/savedCopy.ts";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };
const BENCH = "barbell-bench-press";

/** matchMedia answering `reduce` for "prefers-reduced-motion: reduce". */
const motion = (reduce: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("reduce") ? reduce : false,
    media: query,
  }));

/** requestAnimationFrame by hand: `frame(ms)` runs what is queued at that time. */
function manualFrames() {
  let queue: Array<{ id: number; cb: FrameRequestCallback }> = [];
  let next = 1;
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    queue.push({ id: next, cb });
    return next++;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => {
    queue = queue.filter((f) => f.id !== id);
  });
  return {
    frame: (ms: number) =>
      act(() => {
        const now = queue;
        queue = [];
        for (const f of now) f.cb(ms);
      }),
    pending: () => queue.length,
  };
}

it("shows the final figure at once under Reduce Motion", () => {
  motion(true);
  manualFrames();
  const { result } = renderHook(() => useCountUp(2580));
  expect(result.current).toBe(2580);
});

it("shows the final figure at once where the page cannot ask about motion", () => {
  // jsdom has no matchMedia: as an old engine, the figure is never left at 0.
  expect(typeof window.matchMedia).toBe("undefined");
  const { result } = renderHook(() => useCountUp(45));
  expect(result.current).toBe(45);
});

it("counts up once over 600 ms, easing out, and lands exactly on the figure", () => {
  motion(false);
  const raf = manualFrames();
  const { result, rerender } = renderHook(({ to }) => useCountUp(to), {
    initialProps: { to: 1000 },
  });
  expect(result.current).toBe(0);
  raf.frame(0);
  expect(result.current).toBe(0);
  raf.frame(300); // halfway in time, 1 − 0,5³ of the way
  expect(result.current).toBe(875);
  raf.frame(600);
  expect(result.current).toBe(1000);
  expect(raf.pending()).toBe(0); // nothing loops

  // A new figure counts on from the one on screen, never from 0 again.
  rerender({ to: 1200 });
  raf.frame(1000);
  expect(result.current).toBe(1000);
  raf.frame(1300);
  expect(result.current).toBe(1175);
  raf.frame(1600);
  expect(result.current).toBe(1200);
  expect(raf.pending()).toBe(0);
});

const PLAN: PlannedSession = {
  templateKey: "ul4",
  slotKey: "upper_a",
  nameVi: "Thân trên A",
  exercises: [
    {
      itemKey: "upper_a:0",
      exerciseId: BENCH,
      role: "main",
      sets: Array.from({ length: 3 }, () => ({ targetReps: [6, 10], targetRir: 2, loadKg: 60 })),
      restSec: 120,
      substitutes: [],
      reasons: [],
    },
  ],
  estimatedMinutes: 55,
  deload: false,
  reasons: [],
};

/** A session started 45 minutes ago with three 60 kg × 8 sets of bench press logged. */
async function seedSession() {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  const sessionId = crypto.randomUUID();
  const active: ActiveSession = {
    sessionId,
    slotKey: "upper_a",
    templateKey: "ul4",
    plan: PLAN,
    startedAt: new Date(Date.now() - 45 * 60_000).toISOString(),
    logs: [0, 1, 2].map((setIndex) => ({
      id: crypto.randomUUID(),
      sessionId,
      exerciseId: BENCH,
      setIndex,
      loadKg: 60,
      reps: 8,
      rir: 2,
      pain: null,
      isWarmup: false,
      completedAt: new Date().toISOString(),
      itemKey: "upper_a:0",
      swappedFrom: null,
    })),
    swaps: {},
    nextLoads: {},
    pendingPain: null,
    restStartedAt: null,
  };
  await openUserDb("u1").activeSession.put(active, "current");
}

const RECORD: SessionRecord = { exerciseId: BENCH, kind: "load", value: 60, previous: 55 };

const sheet = (records: SessionRecord[] = [], onSave = vi.fn()) =>
  render(<FinishSheet records={records} onSave={onSave} onClose={vi.fn()} />);

/** Hôm nay's copy of today: 2 sessions done of the 4 planned. */
const seedStats = () =>
  saveCopy("stats", {
    day: localDate(new Date()),
    stats: { streakWeeks: 1, thisWeekDone: 2, weekTarget: 3, totalDone: 9, planned: 4, days: [] },
  });

it("sums the session up at the top: time, sets, kg lifted and the week's ring", async () => {
  await seedSession();
  seedStats(); // this session not counted yet
  sheet([RECORD]);

  const summary = await screen.findByRole("region", { name: "Tóm tắt buổi tập" });
  const s = within(summary);
  expect(s.getByText("Thân trên A")).toBeInTheDocument();
  expect(s.getByText("1/1 bài xong")).toBeInTheDocument();
  // What VoiceOver reads, and the big figures beside their units.
  expect(s.getByText("45 phút")).toBeInTheDocument();
  expect(s.getByText("3 hiệp")).toBeInTheDocument();
  expect(s.getByText("1.440 kg")).toBeInTheDocument();
  expect(s.getByText("3 trên 4 buổi")).toBeInTheDocument();
  expect(s.getByText("1.440")).toHaveClass("t-metric-xl");
  expect(s.getByText("1.440").closest("dd")).toHaveClass("text-training-text");
  expect(s.getByText("3/4")).toBeInTheDocument();
  // Units are large text (20px bold): training blue on the sheet's grey passes 3:1, not 4.5:1.
  expect(s.getByText("kg")).toHaveClass("t-title3", "font-bold");
  expect(s.getByText("buổi")).toHaveClass("t-title3", "font-bold");
  // The ring fills three quarters of the way.
  expect(summary.querySelector("[data-fill]")).toHaveStyle({ strokeDashoffset: "25" });

  // Records follow, each with a trophy, in the record's own words.
  const records = screen.getByRole("region", { name: "Kỷ lục buổi này" });
  const name = exerciseById(BENCH)?.nameVi ?? BENCH;
  const line = within(records).getByText(`${name} — 60 kg (trước 55 kg)`);
  expect(line.tagName).toBe("LI");
  expect(line.querySelector("svg")).not.toBeNull();
});

it("counts the week in workouts, one or many, when English is on", async () => {
  setLangForTest("en");
  try {
    await seedSession();
    // A weekly goal of 1: this session makes it 1 of 1, so the unit is singular.
    saveCopy("stats", {
      day: localDate(new Date()),
      stats: { streakWeeks: 0, thisWeekDone: 0, weekTarget: 1, totalDone: 0, planned: 1, days: [] },
    });
    sheet();
    const summary = await screen.findByRole("region", { name: "Workout summary" });
    const s = within(summary);
    expect(s.getByText("This week")).toBeInTheDocument();
    expect(s.getByText("1 of 1 workout")).toBeInTheDocument();
    expect(s.getByText("1/1")).toBeInTheDocument();
    expect(s.getByText("workout")).toHaveClass("t-title3", "font-bold");
    expect(s.getByText("1/1 exercises done")).toBeInTheDocument();
    // The plan's name is the content agent's line; the rest of the summary is ours.
    expect(summary.textContent?.replace(t("Thân trên A"), "")).not.toMatch(
      /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i,
    );
  } finally {
    setLangForTest("vi");
  }
});

it("leaves the week out without today's copy, and kg out for a session with no load", async () => {
  await seedSession();
  const db = openUserDb("u1");
  const cur = (await db.activeSession.get("current")) as ActiveSession;
  await db.activeSession.put(
    { ...cur, logs: cur.logs.map((l) => ({ ...l, loadKg: null })) },
    "current",
  );
  sheet();

  const summary = await screen.findByRole("region", { name: "Tóm tắt buổi tập" });
  expect(within(summary).getByText("3 hiệp")).toBeInTheDocument();
  expect(within(summary).queryByText("Đã nâng")).not.toBeInTheDocument();
  expect(within(summary).queryByText("Tuần này")).not.toBeInTheDocument();
  expect(screen.queryByText("Kỷ lục buổi này")).not.toBeInTheDocument();
});

it("keeps the questions without a session on this device", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  const db = openUserDb("u1");
  sheet();
  // The sheet's own read is queued before this one, so it has answered (none) by now.
  await act(async () => {
    await db.activeSession.get("current");
  });
  expect(screen.getByRole("group", { name: "Buổi tập nặng cỡ nào? (1–10)" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Lưu buổi tập" })).toBeDisabled();
  expect(screen.queryByRole("region", { name: "Tóm tắt buổi tập" })).not.toBeInTheDocument();
});

it("gives a reopened session no week ring, as Hôm nay's copy may count it already", async () => {
  await seedSession();
  seedStats();
  const onSave = vi.fn().mockResolvedValue(undefined);
  const first = sheet([], onSave);
  const summary = await screen.findByRole("region", { name: "Tóm tắt buổi tập" });
  expect(within(summary).getByText("3 trên 4 buổi")).toBeInTheDocument();
  fireEvent.click(
    within(screen.getByRole("group", { name: "Buổi tập nặng cỡ nào? (1–10)" })).getByRole(
      "button",
      { name: "6" },
    ),
  );
  fireEvent.click(screen.getByRole("button", { name: "Lưu buổi tập" }));
  await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
  first.unmount();

  // Reopened from Buổi tập and ended again: the copy (2 done) may hold it, so no "3 trên 4".
  sheet();
  const again = await screen.findByRole("region", { name: "Tóm tắt buổi tập" });
  expect(within(again).getByText("3 hiệp")).toBeInTheDocument();
  expect(within(again).queryByText("Tuần này")).not.toBeInTheDocument();
});
