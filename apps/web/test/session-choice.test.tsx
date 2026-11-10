import type { PlannedExercise, PlannedSession, SyncOp, WeekOverview } from "@forge/engine";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { openUserDb } from "../src/data/db.ts";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { mockFetch, renderAt } from "./utils.tsx";

// Choosing a session (tour 2026-11-11, flows finding 5): a row of Tuần này opens that session and
// starts it; the offered one can be skipped, and the skip taken back.

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };
const SLOTS = [
  ["upper_a", "Thân trên A", "barbell-bench-press"],
  ["lower_a", "Thân dưới A", "barbell-back-squat"],
  ["upper_b", "Thân trên B", "dumbbell-bench-press"],
  ["lower_b", "Thân dưới B", "romanian-deadlift"],
] as const;
type Slot = (typeof SLOTS)[number][0];
const nameOf = (slot: string) => SLOTS.find(([key]) => key === slot)?.[1] ?? slot;

const exercise = (slot: string, exerciseId: string): PlannedExercise => ({
  itemKey: `${slot}:0`,
  exerciseId,
  role: "main",
  sets: Array.from({ length: 3 }, () => ({ targetReps: [6, 10], targetRir: 2, loadKg: 40 })),
  restSec: 120,
  substitutes: [],
  reasons: [],
});

const planOf = (slot: string): PlannedSession => ({
  templateKey: "ul4",
  slotKey: slot,
  nameVi: nameOf(slot),
  exercises: [exercise(slot, SLOTS.find(([key]) => key === slot)?.[2] ?? "barbell-bench-press")],
  estimatedMinutes: 45,
  deload: false,
  reasons: [],
});

/** The week as the server lists it: upper_a done on Monday, then the queue from `from`. */
function weekFrom(from: Slot, offered: Slot): WeekOverview {
  const at = SLOTS.findIndex(([key]) => key === from);
  const queue = [...SLOTS.slice(at), ...SLOTS.slice(0, at)].slice(0, 3);
  return {
    weekStart: "2026-11-09",
    templateKey: "ul4",
    offered,
    sessions: [
      {
        id: "11111111-1111-4111-8111-111111111111",
        slotKey: "upper_a",
        nameVi: "Thân trên A",
        status: "done",
        day: "2026-11-09",
        minutes: 58,
      },
      ...queue.map(([slotKey, nameVi]) => ({
        slotKey,
        nameVi,
        status: "planned" as const,
        day: null,
        minutes: 45,
      })),
    ],
    volume: [],
    deload: null,
    weekTarget: 3,
    templateSlots: 4,
    stalls: [],
  };
}

/**
 * A server whose queue offers lower_a: /api/week and /api/sessions/next answer for the ?slot= and
 * ?from= they are asked with, as the API does. `asked` keeps every such request.
 */
function server(offered: Slot = "lower_a") {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  const asked: string[] = [];
  const chosen = (url: URL): Slot => {
    const slot = url.searchParams.get("slot") as Slot | null;
    const from = url.searchParams.get("from");
    return slot && (from === null || from === offered) ? slot : offered;
  };
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: { sex: "male" } }],
  });
  const plain = fetchMock.getMockImplementation();
  fetchMock.mockImplementation(async (input, init) => {
    const url = new URL(String(input), "http://localhost");
    const json = (body: unknown) =>
      new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
    if (url.pathname === "/api/week") {
      asked.push(`${url.pathname}${url.search}`);
      return json(weekFrom(chosen(url), offered));
    }
    if (url.pathname === "/api/sessions/next") {
      asked.push(`${url.pathname}${url.search}`);
      const slot = chosen(url);
      return json({ slotKey: slot, offered, plan: planOf(slot), readiness: null });
    }
    return (plain as NonNullable<typeof plain>)(input, init);
  });
  return { asked, db: openUserDb("u1") };
}

const sessionRows = async () =>
  within(await screen.findByRole("region", { name: "Buổi tập" })).getAllByRole("listitem");
const rowTexts = async () => (await sessionRows()).map((li) => li.textContent);
const starts = async (db: ReturnType<typeof openUserDb>) =>
  (await db.outbox.toArray())
    .map((r) => r.op)
    .filter((o): o is Extract<SyncOp, { op: "session.start" }> => o.op === "session.start");

it("marks the next session, keeps the done one a link, and makes every planned row a button", async () => {
  server();
  renderAt("/tuan-nay");
  expect(await rowTexts()).toEqual([
    "Thân trên AĐã tập thứ Hai · 58 phút",
    "Tiếp theoThân dưới ASắp tới · khoảng 45 phút",
    "Thân trên BSắp tới · khoảng 45 phút",
    "Thân dưới BSắp tới · khoảng 45 phút",
  ]);
  const [done, next, later] = await sessionRows();
  expect(within(done as HTMLElement).getByRole("link")).toHaveAttribute(
    "href",
    "/buoi/11111111-1111-4111-8111-111111111111",
  );
  // The done mark: the training tick on the photo's corner.
  expect((done as HTMLElement).querySelector("svg.text-training")).not.toBeNull();
  for (const row of [next, later]) {
    const button = within(row as HTMLElement).getByRole("button");
    expect(button).toHaveAttribute("aria-haspopup", "dialog");
    expect(button).toHaveClass("press-dim", "min-h-11");
  }
});

it("opens the session of a later row and starts that one", async () => {
  const { asked, db } = server();
  const { router } = renderAt("/tuan-nay");
  const [, , later] = await sessionRows();
  fireEvent.click(within(later as HTMLElement).getByRole("button"));
  const sheet = await screen.findByRole("dialog", { name: "Thân trên B" });
  expect(await within(sheet).findByText("1 bài · khoảng 45 phút")).toBeInTheDocument();
  expect(within(sheet).getByText("Đẩy ngực tạ đơn ghế phẳng")).toBeInTheDocument();
  expect(within(sheet).getByText("3 hiệp · 6–10 lần · 40 kg")).toBeInTheDocument();
  // What jumping the queue does to the session it passes over.
  expect(
    within(sheet).getByText(
      "Tập buổi này trước thì Forge xếp tiếp từ đây, Thân dưới A quay lại ở vòng sau.",
    ),
  ).toBeInTheDocument();
  // Skipping is for the session that is next, not for one picked ahead of it.
  expect(within(sheet).queryByRole("button", { name: "Bỏ qua buổi này" })).not.toBeInTheDocument();
  expect(asked).toContain("/api/sessions/next?slot=upper_b");

  fireEvent.click(within(sheet).getByRole("button", { name: "Bắt đầu buổi này" }));
  await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/tap\//));
  const [start] = await starts(db);
  expect(start).toMatchObject({ slotKey: "upper_b", plan: { slotKey: "upper_b" } });
  expect((await db.activeSession.get("current"))?.plan.nameVi).toBe("Thân trên B");
});

it("skips the next session from its row and takes the skip back", async () => {
  const { asked } = server();
  renderAt("/tuan-nay");
  const [, next] = await sessionRows();
  fireEvent.click(within(next as HTMLElement).getByRole("button"));
  const sheet = await screen.findByRole("dialog", { name: "Thân dưới A" });
  expect(within(sheet).queryByText(/quay lại ở vòng sau/)).not.toBeInTheDocument();
  fireEvent.click(await within(sheet).findByRole("button", { name: "Bỏ qua buổi này" }));

  // The queue moves on: the week is asked for again from the session after it.
  await waitFor(() => expect(asked).toContain("/api/week?slot=upper_b&from=lower_a"));
  await waitFor(async () =>
    expect(await rowTexts()).toEqual([
      "Thân trên AĐã tập thứ Hai · 58 phút",
      "Tiếp theoThân trên BSắp tới · khoảng 45 phút",
      "Thân dưới BSắp tới · khoảng 45 phút",
      "Thân trên ASắp tới · khoảng 45 phút",
    ]),
  );
  expect(screen.queryByRole("dialog", { name: "Thân dưới A" })).not.toBeInTheDocument();
  // Above the rows it changed (under four rows it sat below the tab bar, out of sight).
  const skipped = screen.getByText("Đã bỏ qua Thân dưới A.");
  const list = screen.getByRole("list", { name: "Buổi tập" });
  expect(skipped.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);

  fireEvent.click(screen.getByRole("button", { name: "Hoàn tác bỏ qua" }));
  await waitFor(async () =>
    expect((await rowTexts())[1]).toBe("Tiếp theoThân dưới ASắp tới · khoảng 45 phút"),
  );
  expect(screen.queryByText(/^Đã bỏ qua/)).not.toBeInTheDocument();
  expect(asked.at(-1)).toBe("/api/week");
});

it("skips the offered session on Hôm nay, shows the one after it, and undoes it", async () => {
  const { asked } = server();
  renderAt("/");
  expect(await screen.findByRole("heading", { name: "Buổi tiếp theo: Thân dưới A" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Bỏ qua buổi này" }));
  expect(await screen.findByRole("heading", { name: "Buổi tiếp theo: Thân trên B" })).toBeVisible();
  expect(asked).toContain("/api/sessions/next?slot=upper_b&from=lower_a");
  // The 25-minute plan kept beside it is that session's too.
  expect(asked).toContain("/api/sessions/next?slot=upper_b&from=lower_a&minutes=25");
  expect(screen.getByText("Đã bỏ qua Thân dưới A.")).toBeInTheDocument();

  // A second skip goes one further and still names where it started.
  fireEvent.click(screen.getByRole("button", { name: "Bỏ qua buổi này" }));
  expect(await screen.findByRole("heading", { name: "Buổi tiếp theo: Thân dưới B" })).toBeVisible();
  expect(screen.getByText("Đã bỏ qua Thân dưới A, Thân trên B.")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Hoàn tác bỏ qua" }));
  expect(await screen.findByRole("heading", { name: "Buổi tiếp theo: Thân dưới A" })).toBeVisible();
  expect(screen.queryByText(/^Đã bỏ qua/)).not.toBeInTheDocument();
});

it("starts the session skipped to, and the skip ends there", async () => {
  const { db } = server();
  const { router } = renderAt("/");
  fireEvent.click(await screen.findByRole("button", { name: "Bỏ qua buổi này" }));
  await screen.findByRole("heading", { name: "Buổi tiếp theo: Thân trên B" });
  expect(localStorage.getItem("forge.saved.u1.skip")).toContain("lower_a");
  fireEvent.click(screen.getByRole("button", { name: "Bắt đầu" }));
  await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/tap\//));
  expect((await starts(db))[0]).toMatchObject({ slotKey: "upper_b" });
  expect(localStorage.getItem("forge.saved.u1.skip")).toBe("null");
});

it("drops a skip once the queue has moved on without it", async () => {
  // Skipped lower_a for upper_b on this phone; since then lower_a was trained elsewhere.
  localStorage.setItem("forge.saved.u1.skip", JSON.stringify({ from: "lower_a", to: "upper_b" }));
  server("upper_b");
  renderAt("/");
  expect(await screen.findByRole("heading", { name: "Buổi tiếp theo: Thân trên B" })).toBeVisible();
  await waitFor(() => expect(localStorage.getItem("forge.saved.u1.skip")).toBe("null"));
  expect(screen.queryByText(/^Đã bỏ qua/)).not.toBeInTheDocument();
});

it("offers no start from Tuần này while a session is in progress", async () => {
  const { db } = server();
  const plan = planOf("upper_a");
  await db.activeSession.put(
    {
      sessionId: crypto.randomUUID(),
      slotKey: plan.slotKey,
      templateKey: plan.templateKey,
      plan,
      startedAt: new Date().toISOString(),
      logs: [],
      swaps: {},
      nextLoads: {},
      pendingPain: null,
      restStartedAt: null,
    },
    "current",
  );
  renderAt("/tuan-nay");
  const [, next] = await sessionRows();
  fireEvent.click(within(next as HTMLElement).getByRole("button"));
  const sheet = await screen.findByRole("dialog", { name: "Thân dưới A" });
  expect(
    await within(sheet).findByText(
      "Bạn đang tập dở buổi Thân trên A. Kết thúc buổi đó ở Hôm nay rồi mới bắt đầu buổi này.",
    ),
  ).toBeInTheDocument();
  expect(within(sheet).queryByRole("button", { name: "Bắt đầu buổi này" })).not.toBeInTheDocument();
});
