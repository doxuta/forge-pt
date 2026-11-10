import { exerciseById, imagesFor, videoFor } from "@forge/content";
import type { HabitStatus, PlannedExercise, PlannedSession, WeekStreak } from "@forge/engine";
import { onlineManager } from "@tanstack/react-query";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { streakLine } from "../src/components/Highlights.tsx";
import { type ActiveSession, openUserDb } from "../src/data/db.ts";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { mockFetch, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };
const cacheOwner = () => localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));

const BENCH = "barbell-bench-press";
const DB_BENCH = "dumbbell-bench-press";
const ROW = "barbell-row";
const NO_PHOTO = "pike-push-up"; // no upstream photo and no near one

const nameOf = (id: string) => exerciseById(id)?.nameVi ?? id;

const item = (
  itemKey: string,
  exerciseId: string,
  substitutes: string[] = [],
): PlannedExercise => ({
  itemKey,
  exerciseId,
  role: "main",
  sets: [{ targetReps: [6, 10], targetRir: 2, loadKg: 60 }],
  restSec: 120,
  substitutes,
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

async function openSession(
  plan: PlannedSession,
  bai: string | null = plan.exercises[0]?.itemKey ?? null,
) {
  cacheOwner();
  const sessionId = crypto.randomUUID();
  const active: ActiveSession = {
    sessionId,
    slotKey: plan.slotKey,
    templateKey: plan.templateKey,
    plan,
    startedAt: "2026-10-28T01:00:00.000Z",
    logs: [],
    swaps: {},
    nextLoads: {},
    pendingPain: null,
    restStartedAt: null,
  };
  await openUserDb("u1").activeSession.put(active, "current");
  mockFetch({}); // the gym has no signal
  const first = plan.exercises.find((e) => e.itemKey === bai);
  const rendered = renderAt(`/tap/${sessionId}${bai ? `?bai=${encodeURIComponent(bai)}` : ""}`);
  await screen.findByRole("heading", { name: first ? nameOf(first.exerciseId) : "Thân trên A" });
  return rendered;
}

/** An exercise's page holds its guide inline: this is the page. */
const openGuide = (_id: string) => document.body;

it("gives every exercise a guide with its video, loaded only on tap, and follows a swap", async () => {
  await openSession(planOf([item("upper_a:0", BENCH, [DB_BENCH]), item("upper_a:1", ROW)]));
  const sheet = openGuide(BENCH);
  const link = within(sheet).getByRole("link", { name: `Mở trên YouTube – ${nameOf(BENCH)}` });
  expect(link).toHaveAttribute("href", videoFor(BENCH).url);
  expect(link).toHaveAttribute("target", "_blank");
  expect(link).toHaveAttribute("rel", "noopener noreferrer");
  // Nothing from YouTube loads until the video is tapped.
  expect(sheet.querySelector("iframe")).toBeNull();
  fireEvent.click(within(sheet).getByRole("button", { name: "Xem video mẫu" }));
  const frame = within(sheet).getByTitle(`Video mẫu – ${nameOf(BENCH)}`);
  expect(frame).toHaveAttribute("src", videoFor(BENCH).embedUrl);
  expect(frame.getAttribute("src")).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\//);

  fireEvent.click(screen.getByRole("button", { name: "Đổi bài" }));
  const swap = screen.getByRole("dialog", { name: "Đổi bài" });
  fireEvent.click(within(swap).getByRole("button", { name: nameOf(DB_BENCH) }));
  await screen.findByRole("heading", { name: nameOf(DB_BENCH) });
  const after = openGuide(DB_BENCH);
  expect(within(after).getByRole("link", { name: /^Mở trên YouTube/ })).toHaveAttribute(
    "href",
    videoFor(DB_BENCH).url,
  );
});

it("says the video needs the network while offline", async () => {
  onlineManager.setOnline(false);
  await openSession(planOf([item("upper_a:0", BENCH)]));
  const sheet = openGuide(BENCH);
  expect(within(sheet).getByRole("button", { name: "Xem video mẫu (cần mạng)" })).toBeDisabled();
  expect(within(sheet).getByRole("link", { name: /^Mở trên YouTube/ })).toHaveTextContent(
    "Mở trên YouTube (cần mạng)",
  );
});

it("shows the guide: cues, set-up, mistakes, breathing and safety", async () => {
  await openSession(planOf([item("upper_a:0", BENCH)]));
  const sheet = openGuide(BENCH);
  for (const h of ["Cách làm", "Chuẩn bị", "Lỗi hay gặp", "Thở", "An toàn"])
    expect(within(sheet).getByRole("heading", { name: h })).toBeInTheDocument();
  expect(within(sheet).getByText(exerciseById(BENCH)?.cuesVi[0] as string)).toBeInTheDocument();
  expect(within(sheet).getByText(/Báo đau/)).toBeInTheDocument();
});

it("shows the start and end photos of every exercise, taking turns", async () => {
  await openSession(planOf([item("upper_a:0", BENCH), item("upper_a:1", ROW)]));
  const imgs = screen.getAllByRole("img");
  expect(imgs.map((i) => i.getAttribute("src"))).toEqual(imagesFor(BENCH));
  expect(imgs[0]?.getAttribute("src")).toMatch(
    /^https:\/\/cdn\.jsdelivr\.net\/gh\/yuhonas\/free-exercise-db@/,
  );
  expect(imgs[0]).toHaveAccessibleName(`${nameOf(BENCH)} — tư thế đầu`);
  expect(imgs[1]).toHaveAccessibleName(`${nameOf(BENCH)} — tư thế cuối`);
  expect(imgs[0]).toHaveAttribute("loading", "lazy");
  // CORS, so the service worker caches a readable response rather than an opaque one.
  expect(imgs[0]).toHaveAttribute("crossorigin", "anonymous");
  // The CSS crossfade (side by side under Reduce Motion) lives on this wrapper.
  expect(imgs[0]?.parentElement).toHaveClass("pose-loop");

  // A photo that fails to load is hidden, not shown broken.
  fireEvent.error(imgs[0] as HTMLElement);
  expect(screen.getAllByRole("img")).toHaveLength(1);
});

it("captions a borrowed photo of a near variant", async () => {
  await openSession(planOf([item("upper_a:0", "dumbbell-romanian-deadlift")]));
  expect(screen.getByText("ảnh biến thể gần giống")).toBeInTheDocument();
});

it("renders no photo for an exercise without one", async () => {
  expect(imagesFor(NO_PHOTO)).toEqual([]);
  await openSession(planOf([item("upper_a:0", NO_PHOTO)]));
  expect(screen.queryAllByRole("img")).toHaveLength(0);
});

it("keeps swap choices named by the exercise alone, with thumbnails beside them", async () => {
  await openSession(planOf([item("upper_a:0", BENCH, [DB_BENCH])]));
  fireEvent.click(screen.getByRole("button", { name: "Đổi bài" }));
  const sheet = screen.getByRole("dialog", { name: "Đổi bài" });
  const choice = within(sheet).getByRole("button", { name: nameOf(DB_BENCH) });
  const thumbs = choice.querySelectorAll("img");
  expect([...thumbs].map((i) => i.getAttribute("src"))).toEqual(imagesFor(DB_BENCH));
});

const NO_MISS: HabitStatus = {
  expectedToday: false,
  trainedToday: false,
  missState: "none",
  reasons: [],
};
const ONCE: HabitStatus = {
  expectedToday: true,
  trainedToday: false,
  missState: "once",
  reasons: [{ ruleId: "habit.missed_once" }, { ruleId: "habit.minimum_session" }],
};
const stats = (s: WeekStreak, habit: HabitStatus | null = NO_MISS) => ({
  "/api/stats": [200, { ...s, habit, days: [] }] as [number, unknown],
});
const streakTile = () => screen.findByRole("region", { name: "Chuỗi tuần" });

it("shows the streak and this week's count on Hôm nay", async () => {
  cacheOwner();
  mockFetch(stats({ streakWeeks: 2, thisWeekDone: 1, weekTarget: 3, totalDone: 9 }));
  renderAt("/");
  const tile = await streakTile();
  expect(within(tile).getByText("2")).toBeInTheDocument();
  expect(within(tile).getByText("tuần")).toBeInTheDocument();
  expect(within(tile).getByText("cần 3 buổi mỗi tuần")).toBeInTheDocument();
  expect(await screen.findByText("Còn 2 buổi theo kế hoạch")).toBeInTheDocument();
  expect(screen.queryByText("Tuần này đã đủ buổi")).not.toBeInTheDocument();
});

it("shows only this week's count when there is no streak yet", async () => {
  cacheOwner();
  mockFetch(stats({ streakWeeks: 0, thisWeekDone: 0, weekTarget: 3, totalDone: 0 }));
  renderAt("/");
  // No streak yet is never a broken one: the tile reads 0 tuần and what it takes.
  const tile = await streakTile();
  expect(within(tile).getByText("0")).toBeInTheDocument();
  expect(within(tile).getByText("Tập 3 buổi tuần này để bắt đầu chuỗi")).toBeInTheDocument();
  expect(await screen.findByText("Còn 3 buổi theo kế hoạch")).toBeInTheDocument();
  expect(screen.queryByText("Tuần này đã đủ buổi")).not.toBeInTheDocument();
});

it("celebrates a week that already met its target", async () => {
  cacheOwner();
  mockFetch(stats({ streakWeeks: 3, thisWeekDone: 3, weekTarget: 3, totalDone: 12 }));
  renderAt("/");
  const tile = await streakTile();
  expect(within(tile).getByText("Tuần này đã đủ buổi")).toBeInTheDocument();
  expect(within(tile).getByText("3")).toBeInTheDocument();
  expect(await screen.findByText("Đủ buổi tuần này")).toBeInTheDocument();
});

it("says the streak's rule in the ring's own numbers, and ticks only a week that is met", () => {
  const week = { streakWeeks: 2, thisWeekDone: 1, weekTarget: 4, planned: 5 };
  // "đủ 4 buổi/tuần" beside a ring reading "/ 5 buổi" looked like two widgets disagreeing.
  expect(streakLine(week)).toBe("cần 4 trong 5 buổi mỗi tuần");
  expect(streakLine({ ...week, planned: 4 })).toBe("cần 4 buổi mỗi tuần");
  // A copy saved before `planned` existed has the streak line only.
  expect(streakLine({ ...week, planned: undefined })).toBe("cần 4 buổi mỗi tuần");
  expect(streakLine({ ...week, streakWeeks: 0 })).toBe("Tập 4 buổi tuần này để bắt đầu chuỗi");
  expect(streakLine({ ...week, thisWeekDone: 4 })).toBe("Tuần này đã đủ buổi");
});

it("wears the calendar on the streak tile until this week's sessions are enough", async () => {
  // The tick's two strokes against the calendar's frame: told apart by the frame's <rect>.
  const glyph = async () => (await streakTile()).querySelector("svg") as SVGElement;
  cacheOwner();
  mockFetch(stats({ streakWeeks: 0, thisWeekDone: 0, weekTarget: 3, totalDone: 0 }));
  const short = renderAt("/");
  expect((await glyph()).querySelector("rect")).not.toBeNull();
  short.unmount();
  mockFetch(stats({ streakWeeks: 3, thisWeekDone: 3, weekTarget: 3, totalDone: 12 }));
  renderAt("/");
  await within(await streakTile()).findByText("Tuần này đã đủ buổi");
  expect((await glyph()).querySelector("rect")).toBeNull();
});

const NEXT = {
  "/api/sessions/next": [200, { slotKey: "upper_a", plan: planOf([item("upper_a:0", BENCH)]) }],
  "/api/plans": [
    200,
    { action: { ifText: "tan làm", thenText: "đi thẳng tới phòng tập" }, coping: null },
  ],
} as Record<string, [number, unknown]>;

it("hides the streak card when stats cannot be fetched", async () => {
  cacheOwner();
  mockFetch({ "/api/stats": [500, { error: "internal" }], ...NEXT });
  const { queryClient } = renderAt("/");
  await waitFor(() => expect(queryClient.getQueryState(["stats"])?.status).toBe("error"));
  // The if-then plan and the short-session button are up; no week tiles without the numbers.
  expect(await screen.findByText("Nếu tan làm thì đi thẳng tới phòng tập.")).toBeInTheDocument();
  expect(await screen.findByRole("button", { name: "Bận? Buổi ngắn 25 phút" })).toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "Chuỗi tuần" })).not.toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "Tuần này" })).not.toBeInTheDocument();
});

it("keeps the return line apart from this week's numbers", async () => {
  cacheOwner();
  mockFetch({
    ...stats({ streakWeeks: 0, thisWeekDone: 1, weekTarget: 3, totalDone: 1 }, ONCE),
    ...NEXT,
  });
  renderAt("/");
  const line = await screen.findByText(
    "Hôm nay tập lại là giữ được nhịp. Buổi ngắn 25 phút cũng được tính.",
  );
  // A state, never a count: the line sits with the plan, and says no number at all.
  expect(line).not.toHaveTextContent(/Tuần này|\d\/\d/);
  const habits = screen.getByRole("region", { name: "Giữ nhịp tập" });
  expect(within(habits).getByText("Nếu tan làm thì đi thẳng tới phòng tập.")).toBeInTheDocument();
  expect(await screen.findByRole("button", { name: "Bận? Buổi ngắn 25 phút" })).toBeInTheDocument();
  expect(await screen.findByText("Còn 2 buổi theo kế hoạch")).toBeInTheDocument();
});
