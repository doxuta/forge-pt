import { foodById } from "@forge/content/foods";
import {
  type AssistantAction,
  type AssistantReply,
  addDays,
  type FoodToday,
  localDate,
  nutrientsFor,
  type PlannedSession,
  type RecentFood,
  type SyncOp,
  type TodayTargets,
} from "@forge/engine";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AI_FAILED } from "../src/components/AssistantSheet.tsx";
import { type ActiveSession, openUserDb } from "../src/data/db.ts";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { HIDE_NUMBERS_KEY } from "../src/lib/hideNumbers.ts";
import { setLangForTest } from "../src/lib/i18n.ts";
import { bodiesOf, mockFetch, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: true };
const TODAY = localDate(new Date());
const EMPTY_DAY: FoodToday = {
  day: TODAY,
  items: [],
  totals: { kcal: 0, proteinG: 0, fatG: 0, carbG: 0, approx: false },
};

type Reply = [number, unknown] | ((init?: RequestInit) => [number, unknown]);

const reply = (actions: AssistantAction[], text = "Bấm Áp dụng để lưu."): AssistantReply => ({
  reply: text,
  actions,
});

/** Hôm nay for a returning owner; /api/sync is left out, so queued ops stay queued. */
function openToday(routes: Record<string, Reply>, user = OWNER) {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(user));
  localStorage.setItem("forge.hasProfile.u1", "1");
  const fetchMock = mockFetch({
    "/api/me": [200, { user }],
    "/api/profile": [200, { profile: { sex: "male" } }],
    "/api/food/today": [200, EMPTY_DAY],
    "/api/food/recent": [200, { items: [] }],
    ...routes,
  });
  return { fetchMock, ...renderAt("/") };
}

async function openChat() {
  fireEvent.click(await screen.findByRole("button", { name: "Hỏi Forge" }));
  return screen.findByRole("dialog", { name: "Hỏi Forge" });
}

function ask(sheet: HTMLElement, text: string) {
  fireEvent.change(within(sheet).getByLabelText("Hỏi hoặc nhờ Forge ghi"), {
    target: { value: text },
  });
  fireEvent.click(within(sheet).getByRole("button", { name: "Gửi" }));
}

const queued = async (): Promise<SyncOp[]> =>
  (await openUserDb("u1").outbox.toArray()).map((row) => row.op);

const weighIn = (kg: number, status: "ok" | "excluded") => ({
  weighIn: { day: TODAY, kg, status },
  refKg: 68.6,
});

it("opens from Hôm nay, shows the card and saves a weigh-in only on Áp dụng", async () => {
  const { fetchMock } = openToday({
    "/api/assistant": [200, reply([{ type: "weigh_in", kg: 55.2 }], "Cân nặng sáng nay 55,2 kg.")],
    "/api/weigh-ins": [200, weighIn(55.2, "ok")],
  });
  const sheet = await openChat();
  ask(sheet, "sáng nay cân 55,2");

  expect(await within(sheet).findByText("Cân nặng sáng nay 55,2 kg.")).toBeInTheDocument();
  expect(within(sheet).getByText("Cân nặng hôm nay 55,2 kg")).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "POST", "/api/assistant")).toEqual([
    { messages: [{ role: "user", text: "sáng nay cân 55,2" }], lang: "vi" },
  ]);
  // Nothing saved before the tap.
  expect(bodiesOf(fetchMock, "POST", "/api/weigh-ins")).toEqual([]);

  fireEvent.click(within(sheet).getByRole("button", { name: "Áp dụng" }));
  expect(await within(sheet).findByText("Đã lưu")).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "POST", "/api/weigh-ins")).toEqual([{ kg: 55.2 }]);
  expect(within(sheet).queryByRole("button", { name: "Áp dụng" })).toBeNull();
});

// What PUT /api/day-marks answers: today's targets, the marks in them.
const MARKED: TodayTargets = {
  day: TODAY,
  sportKcal: 0,
  dayFlag: null,
  recentDayFlags: [],
  sleepMinutes: null,
  targetKcal: 2360,
  maintenanceKcal: 2200,
  status: "on_track",
  macros: {
    proteinG: 160,
    proteinGPerKg: 1.6,
    proteinPerMealG: 32,
    fatG: 71,
    carbG: 270,
    fiberG: 33,
    fiberMinG: 21,
  },
  weekChange: null,
  undoable: false,
  hasEstimate: true,
  warnings: [],
  weighIn: null,
  lastWeighIn: null,
  recentWeighIns: [],
  trendKg: null,
  rateKgPerWeek: null,
  intake: null,
  reasons: [],
};

it("marks the days he did not log as eaten and slept enough on one Áp dụng, logging nothing", async () => {
  // As the server sends "từ ngày 11 đến giờ": up to yesterday, today not being over.
  const days = [1, 2, 3, 4, 5, 6].map((i) => addDays(TODAY, -i));
  const { fetchMock } = openToday({
    "/api/assistant": [
      200,
      reply(
        [{ type: "day_mark", days, food: true, sleep: true }],
        "Mình đánh dấu 6 ngày ăn đủ, ngủ đủ. Bấm Áp dụng để lưu.",
      ),
    ],
    "/api/day-marks": [200, MARKED],
  });
  const sheet = await openChat();
  ask(sheet, "từ ngày 11 tôi ăn đủ ngủ đủ, tự fill cho tôi đi");
  const start = await within(sheet).findByText(/: Ăn đủ, ngủ đủ$/);
  expect(start.textContent).toMatch(/^.+ – Hôm qua: Ăn đủ, ngủ đủ$/);
  expect(
    within(sheet).getByText("Chỉ đánh dấu là đã xong, không ghi món hay giờ ngủ."),
  ).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "PUT", "/api/day-marks")).toEqual([]);
  fireEvent.click(within(sheet).getByRole("button", { name: "Áp dụng" }));
  expect(await within(sheet).findByText("Đã lưu")).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "PUT", "/api/day-marks")).toEqual([{ days, food: true, sleep: true }]);
  // No dish and no night: nothing goes through the outbox or the sleep endpoint.
  expect(bodiesOf(fetchMock, "POST", "/api/sleep")).toEqual([]);
  expect(bodiesOf(fetchMock, "POST", "/api/sync")).toEqual([]);
});

it("asks the far-off question before a weigh-in counts as saved", async () => {
  const { fetchMock } = openToday({
    "/api/assistant": [200, reply([{ type: "weigh_in", kg: 56 }])],
    "/api/weigh-ins": (init) =>
      JSON.parse(String(init?.body)).confirm
        ? [200, weighIn(56, "ok")]
        : [200, weighIn(56, "excluded")],
  });
  const sheet = await openChat();
  ask(sheet, "cân 56");
  fireEvent.click(await within(sheet).findByRole("button", { name: "Áp dụng" }));
  const yes = await within(sheet).findByRole("button", { name: "Đúng, lưu 56 kg" });
  expect(within(sheet).getByText(/56 kg khác khá xa các lần cân gần đây/)).toBeInTheDocument();
  expect(within(sheet).queryByText("Đã lưu")).toBeNull();
  fireEvent.click(yes);
  expect(await within(sheet).findByText("Đã lưu")).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "POST", "/api/weigh-ins")).toEqual([
    { kg: 56 },
    { kg: 56, confirm: true },
  ]);
});

it("queues one food.log per line at the meal's time, and never twice after reopening", async () => {
  const pho = foodById("pho-bo")!;
  const line: RecentFood = {
    foodId: "pho-bo",
    name: pho.nameVi,
    size: "M",
    quantity: 1,
    ...nutrientsFor(pho, "M", 1),
    estimate: !pho.verified,
  };
  // A time already past today, whenever the test runs.
  const at = "00:00";
  openToday({
    "/api/assistant": [
      200,
      reply([{ type: "food", text: "phở bò", day: TODAY, at, lines: [line], guessed: false }]),
    ],
  });
  let sheet = await openChat();
  ask(sheet, "ăn phở bò lúc 0h");
  expect(
    await within(sheet).findByText(`${pho.nameVi} · M × 1 · ${line.kcal} kcal · ${at}`),
  ).toBeInTheDocument();
  fireEvent.click(within(sheet).getByRole("button", { name: "Áp dụng" }));
  expect(await within(sheet).findByText("Đã lưu")).toBeInTheDocument();

  const ops = (await queued()).filter((op) => op.op === "food.log");
  expect(ops).toHaveLength(1);
  expect(ops[0]).toMatchObject({
    foodId: "pho-bo",
    size: "M",
    quantity: 1,
    day: TODAY,
    loggedAt: new Date(`${TODAY}T${at}:00+07:00`).toISOString(),
  });

  // Closed and opened again: today's chat is back, the card still saved.
  fireEvent.click(within(sheet).getByRole("button", { name: "Đóng" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Hỏi Forge" })).toBeNull());
  sheet = await openChat();
  expect(within(sheet).getByText("ăn phở bò lúc 0h")).toBeInTheDocument();
  expect(within(sheet).getByText("Đã lưu")).toBeInTheDocument();
  expect(within(sheet).queryByRole("button", { name: "Áp dụng" })).toBeNull();
});

it("reopens today's chat saved before cards carried a day, its meal and match on today", async () => {
  const pho = foodById("pho-bo")!;
  const line: RecentFood = {
    foodId: "pho-bo",
    name: pho.nameVi,
    size: "M",
    quantity: 1,
    ...nutrientsFor(pho, "M", 1),
    estimate: !pho.verified,
  };
  // As the last version saved it in this tab: no `day` on the meal or the match.
  sessionStorage.setItem(
    "forge.chat.u1",
    JSON.stringify({
      day: TODAY,
      turns: [
        { role: "user", text: "ăn phở bò lúc 0h, chạy bộ 30 phút nặng 6" },
        {
          role: "assistant",
          text: "Bấm Áp dụng để lưu.",
          cards: [
            {
              action: { type: "food", text: "phở bò", at: "00:00", lines: [line], guessed: false },
              saved: false,
            },
            {
              action: { type: "sport", kind: "run", durationMin: 30, srpe: 6, endedAt: null },
              saved: false,
            },
          ],
        },
      ],
    }),
  );
  openToday({});
  const sheet = await openChat();
  expect(
    within(sheet).getByText(`${pho.nameVi} · M × 1 · ${line.kcal} kcal · 00:00`),
  ).toBeInTheDocument();
  expect(within(sheet).getByText("Chạy bộ · 30 phút · nặng 6/10")).toBeInTheDocument();
  fireEvent.click(within(sheet).getByRole("button", { name: "Áp dụng tất cả" }));
  await waitFor(() => expect(within(sheet).getAllByText("Đã lưu")).toHaveLength(2));
  expect(await queued()).toEqual([
    expect.objectContaining({
      op: "food.log",
      day: TODAY,
      loggedAt: new Date(`${TODAY}T00:00:00+07:00`).toISOString(),
    }),
    expect.objectContaining({ op: "sport.log", kind: "run", durationMin: 30, srpe: 6 }),
  ]);
});

/** Runs `body` with only Date faked, from `now`: the chat's own timers stay real. */
async function withClock(now: string, body: () => Promise<void>) {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(now) });
  try {
    await body();
  } finally {
    vi.useRealTimers();
  }
}

const bunBo = (): RecentFood => {
  const bun = foodById("bun-bo-hue")!;
  return {
    foodId: bun.id,
    name: bun.nameVi,
    size: "M",
    quantity: 1,
    ...nutrientsFor(bun, "M", 1),
    estimate: !bun.verified,
  };
};

it("logs a meal and a match answered before midnight on that evening, applied after it", () =>
  withClock("2026-11-03T23:58:00+07:00", async () => {
    const line = bunBo();
    openToday({
      "/api/assistant": [
        200,
        reply([
          {
            type: "food",
            text: "bún bò",
            day: "2026-11-03",
            at: "23:30",
            lines: [line],
            guessed: false,
          },
          {
            type: "sport",
            kind: "football",
            durationMin: 90,
            srpe: 7,
            day: "2026-11-03",
            endedAt: "23:00",
          },
        ]),
      ],
    });
    const sheet = await openChat();
    ask(sheet, "ăn bún bò lúc 23h30, đá bóng 90 phút xong lúc 23h");
    expect(
      await within(sheet).findByText(`${line.name} · M × 1 · ${line.kcal} kcal · 23:30`),
    ).toBeInTheDocument();

    // Tapped at 00:02: the card still means last evening, never 23:30 of the new day.
    vi.setSystemTime(new Date("2026-11-04T00:02:00+07:00"));
    fireEvent.click(within(sheet).getByRole("button", { name: "Áp dụng tất cả" }));
    await waitFor(() => expect(within(sheet).getAllByText("Đã lưu")).toHaveLength(2));
    expect(await queued()).toEqual([
      expect.objectContaining({
        op: "food.log",
        day: "2026-11-03",
        loggedAt: new Date("2026-11-03T23:30:00+07:00").toISOString(),
      }),
      expect.objectContaining({
        op: "sport.log",
        kind: "football",
        startedAt: new Date("2026-11-03T21:30:00+07:00").toISOString(),
      }),
    ]);
    // Now it is the day before, and the cards say so.
    expect(
      within(sheet).getByText(`${line.name} · M × 1 · ${line.kcal} kcal · Hôm qua 23:30`),
    ).toBeInTheDocument();
    expect(
      within(sheet).getByText("Đá bóng · 90 phút · Hôm qua · xong lúc 23:00 · nặng 7/10"),
    ).toBeInTheDocument();
  }));

it("never says Đã lưu for a meal or a match whose time has not come", () =>
  withClock("2026-11-03T10:00:00+07:00", async () => {
    // A phone clock an hour behind the server's: the server judged 11:00 as past.
    openToday({
      "/api/assistant": [
        200,
        reply([
          {
            type: "food",
            text: "bún bò",
            day: "2026-11-03",
            at: "11:00",
            lines: [bunBo()],
            guessed: false,
          },
          {
            type: "sport",
            kind: "run",
            durationMin: 30,
            srpe: 6,
            day: "2026-11-03",
            endedAt: "11:00",
          },
        ]),
      ],
    });
    const sheet = await openChat();
    ask(sheet, "ăn bún bò lúc 11h, chạy bộ 30 phút xong lúc 11h");
    const [food, sport] = await within(sheet).findAllByRole("button", { name: "Áp dụng" });
    fireEvent.click(food!);
    // The card has no time field: the line says what is wrong, not to pick a time.
    expect(await within(sheet).findByText("Giờ ăn này chưa tới.")).toBeInTheDocument();
    fireEvent.click(sport!);
    expect(
      await within(sheet).findByText("Giờ kết thúc không được ở tương lai."),
    ).toBeInTheDocument();
    expect(within(sheet).queryByText("Đã lưu")).toBeNull();
    expect(within(sheet).getAllByRole("button", { name: "Áp dụng" })).toHaveLength(2);
    expect(await queued()).toEqual([]);
  }));

it("nor for one more than a week old, a card left open past midnight", () =>
  withClock("2026-11-03T23:58:00+07:00", async () => {
    // Six days back when Forge answered; past the week the server keeps once it is tapped.
    openToday({
      "/api/assistant": [
        200,
        reply([
          {
            type: "food",
            text: "bún bò",
            day: "2026-10-28",
            at: "07:00",
            lines: [bunBo()],
            guessed: false,
          },
          {
            type: "sport",
            kind: "run",
            durationMin: 30,
            srpe: 6,
            day: "2026-10-28",
            endedAt: "07:30",
          },
        ]),
      ],
    });
    const sheet = await openChat();
    ask(sheet, "thứ tư tuần trước ăn bún bò lúc 7h, chạy bộ 30 phút xong lúc 7h30");
    const [food, sport] = await within(sheet).findAllByRole("button", { name: "Áp dụng" });
    vi.setSystemTime(new Date("2026-11-04T08:00:00+07:00"));
    fireEvent.click(food!);
    fireEvent.click(sport!);
    await waitFor(() =>
      expect(within(sheet).getAllByText("Đã quá một tuần nên không ghi được nữa.")).toHaveLength(2),
    );
    expect(within(sheet).queryByText("Đã lưu")).toBeNull();
    expect(await queued()).toEqual([]);
  }));

it("asks for the effort of a sport the sentence did not grade before applying it", async () => {
  openToday({
    "/api/assistant": [
      200,
      reply([
        { type: "sport", kind: "football", durationMin: 90, srpe: null, day: TODAY, endedAt: null },
        { type: "steps", steps: 7500 },
      ]),
    ],
    "/api/steps": [200, { day: TODAY, steps: 7500 }],
  });
  const sheet = await openChat();
  ask(sheet, "đá banh 90 phút, bước chân 7500");
  expect(await within(sheet).findByText("Đá bóng · 90 phút")).toBeInTheDocument();
  const [sport] = within(sheet).getAllByRole("button", { name: "Áp dụng" });
  expect(sport).toBeDisabled();
  // "Áp dụng tất cả" stops at the card waiting for him.
  fireEvent.click(within(sheet).getByRole("button", { name: "Áp dụng tất cả" }));
  await waitFor(async () => expect(await queued()).toEqual([]));
  fireEvent.click(within(sheet).getByRole("button", { name: "7" }));
  fireEvent.click(within(sheet).getByRole("button", { name: "Áp dụng tất cả" }));
  await waitFor(() => expect(within(sheet).getAllByText("Đã lưu")).toHaveLength(2));
  const ops = await queued();
  expect(ops).toEqual([
    expect.objectContaining({ op: "sport.log", kind: "football", durationMin: 90, srpe: 7 }),
  ]);
});

it("says plainly when the AI cannot be reached, and saves nothing", async () => {
  openToday({});
  const sheet = await openChat();
  ask(sheet, "cân 55");
  expect(await within(sheet).findByText(AI_FAILED)).toBeInTheDocument();
  expect(within(sheet).queryByRole("button", { name: "Áp dụng" })).toBeNull();
});

it("explains that AI is off instead of sending", async () => {
  const { fetchMock } = openToday({}, { ...OWNER, aiEnabled: false });
  const sheet = await openChat();
  expect(within(sheet).getByRole("alert")).toHaveTextContent("AI đang tắt cho tài khoản này");
  expect(within(sheet).getByRole("button", { name: "Gửi" })).toBeDisabled();
  expect(bodiesOf(fetchMock, "POST", "/api/assistant")).toEqual([]);
});

it("logs a set told mid-workout through the player's own path", async () => {
  const BENCH = "barbell-bench-press";
  const plan: PlannedSession = {
    templateKey: "ul4",
    slotKey: "upper_a",
    nameVi: "Thân trên A",
    exercises: [
      {
        itemKey: "upper_a:0",
        exerciseId: BENCH,
        role: "main",
        sets: [0, 1, 2].map(() => ({ targetReps: [6, 10], targetRir: 2, loadKg: 40 })),
        restSec: 120,
        substitutes: [],
        reasons: [],
      },
    ],
    estimatedMinutes: 55,
    deload: false,
    reasons: [],
  };
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  const sessionId = crypto.randomUUID();
  const active: ActiveSession = {
    sessionId,
    slotKey: plan.slotKey,
    templateKey: plan.templateKey,
    plan,
    startedAt: new Date().toISOString(),
    logs: [],
    swaps: {},
    nextLoads: {},
    pendingPain: null,
    restStartedAt: null,
  };
  await openUserDb("u1").activeSession.put(active, "current");
  const fetchMock = mockFetch({
    "/api/assistant": [
      200,
      reply([{ type: "set", exerciseId: BENCH, loadKg: 40, reps: 8, rir: 2 }]),
    ],
  });
  renderAt(`/tap/${sessionId}?bai=upper_a%3A0`);
  const sheet = await openChat();
  ask(sheet, "bench 40 ký 8 lần còn 2");
  expect(await within(sheet).findByText(/40 kg × 8 lần, còn dư 2$/)).toBeInTheDocument();
  // The model was told what the session holds.
  expect(bodiesOf(fetchMock, "POST", "/api/assistant")[0].activeSession.exercises).toEqual([
    expect.objectContaining({
      exerciseId: BENCH,
      done: 0,
      sets: 3,
      next: { loadKg: 40, reps: [6, 10] },
    }),
  ]);
  fireEvent.click(within(sheet).getByRole("button", { name: "Áp dụng" }));
  expect(await within(sheet).findByText("Đã lưu")).toBeInTheDocument();
  const sets = (await queued()).filter((op) => op.op === "set.log");
  expect(sets).toEqual([
    expect.objectContaining({
      sessionId,
      exerciseId: BENCH,
      setIndex: 0,
      loadKg: 40,
      reps: 8,
      rir: 2,
    }),
  ]);
  const saved = await openUserDb("u1").activeSession.get("current");
  expect(saved?.logs).toHaveLength(1);
});

it("logs a carry told to Hỏi Forge in seconds, with no reps-left picker (spec §4.7)", async () => {
  const CARRY = "farmer-carry";
  const plan: PlannedSession = {
    templateKey: "ulppl5",
    slotKey: "push",
    nameVi: "Đẩy",
    exercises: [
      {
        itemKey: "push:fill:0",
        exerciseId: CARRY,
        role: "accessory",
        sets: [0, 1].map(() => ({ targetReps: [30, 60], targetRir: null, loadKg: 20 })),
        restSec: 90,
        substitutes: [],
        reasons: [],
      },
    ],
    estimatedMinutes: 55,
    deload: false,
    reasons: [],
  };
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  const sessionId = crypto.randomUUID();
  await openUserDb("u1").activeSession.put(
    {
      sessionId,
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
  const fetchMock = mockFetch({
    "/api/assistant": [
      200,
      reply([{ type: "set", exerciseId: CARRY, loadKg: 20, reps: 60, rir: null }]),
    ],
  });
  renderAt(`/tap/${sessionId}?bai=push%3Afill%3A0`);
  const sheet = await openChat();
  ask(sheet, "farmer 20 ký 60 giây");
  expect(await within(sheet).findByText(/20 kg × 60 giây$/)).toBeInTheDocument();
  expect(
    within(sheet).queryByRole("group", { name: "Còn làm thêm được mấy lần?" }),
  ).not.toBeInTheDocument();
  // A 60 s top goes out as it is: the route takes up to 100.
  expect(bodiesOf(fetchMock, "POST", "/api/assistant")[0].activeSession.exercises).toEqual([
    expect.objectContaining({ exerciseId: CARRY, next: { loadKg: 20, reps: [30, 60] } }),
  ]);
  fireEvent.click(within(sheet).getByRole("button", { name: "Áp dụng" }));
  expect(await within(sheet).findByText("Đã lưu")).toBeInTheDocument();
  expect((await queued()).filter((op) => op.op === "set.log")).toEqual([
    expect.objectContaining({ exerciseId: CARRY, loadKg: 20, reps: 60, rir: null }),
  ]);
});

it("asks about a set told to Hỏi Forge far from the planned load before it logs it, as the form does", async () => {
  const BENCH = "barbell-bench-press";
  const plan: PlannedSession = {
    templateKey: "ul4",
    slotKey: "upper_a",
    nameVi: "Thân trên A",
    exercises: [
      {
        itemKey: "upper_a:0",
        exerciseId: BENCH,
        role: "main",
        sets: [0, 1, 2].map(() => ({ targetReps: [6, 10], targetRir: 2, loadKg: 20 })),
        restSec: 120,
        substitutes: [],
        reasons: [],
      },
    ],
    estimatedMinutes: 55,
    deload: false,
    reasons: [],
  };
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  const sessionId = crypto.randomUUID();
  await openUserDb("u1").activeSession.put(
    {
      sessionId,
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
  mockFetch({
    "/api/assistant": [
      200,
      reply([{ type: "set", exerciseId: BENCH, loadKg: 200, reps: 8, rir: 2 }]),
    ],
  });
  renderAt(`/tap/${sessionId}?bai=upper_a%3A0`);
  const sheet = await openChat();
  ask(sheet, "bench 200 ký 8 lần còn 2");
  fireEvent.click(await within(sheet).findByRole("button", { name: "Áp dụng" }));
  expect(
    await within(sheet).findByText("Bạn nhập 200 kg, khác xa mức 20 kg. Lưu đúng số này?"),
  ).toBeInTheDocument();
  expect((await queued()).filter((op) => op.op === "set.log")).toEqual([]);
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu 200 kg" }));
  expect(await within(sheet).findByText("Đã lưu")).toBeInTheDocument();
  expect((await queued()).filter((op) => op.op === "set.log")).toEqual([
    expect.objectContaining({ exerciseId: BENCH, loadKg: 200, reps: 8, rir: 2 }),
  ]);
});

it("closes the chat when it points to the session to start", async () => {
  openToday({
    "/api/assistant": [200, reply([{ type: "start_session" }], "Mở buổi tập rồi nói lại nhé.")],
  });
  const sheet = await openChat();
  ask(sheet, "bench 40 ký 8 lần");
  fireEvent.click(await within(sheet).findByRole("button", { name: "Mở buổi tập" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Hỏi Forge" })).toBeNull());
});

it("sets the chat button in the middle of the tab bar on the root tabs, not in the top bar", async () => {
  openToday({});
  const chat = await screen.findByRole("button", { name: "Hỏi Forge" });
  const tabs = screen.getByRole("navigation", { name: "Các màn chính" });
  // One bar: Hôm nay, Tuần, then the chat, then Tiến độ, InBody.
  const order = [...tabs.querySelectorAll("a, button")].map(
    (el) => el.getAttribute("aria-label") ?? el.textContent,
  );
  expect(order).toEqual(["Hôm nay", "Tuần", "Hỏi Forge", "Tiến độ", "InBody"]);
  const log = screen.getByRole("button", { name: "Ghi" });
  expect(log.parentElement?.contains(chat)).toBe(false);
});

it("never asks a kidney user what protein is still missing (owner ruling)", async () => {
  // The saved copy of today's targets, as Hôm nay leaves it: protein is a 0.8 g/kg ceiling.
  localStorage.setItem(
    "forge.saved.u1.targets",
    JSON.stringify({ day: TODAY, macros: { proteinG: 56, proteinGPerKg: 0.8 } }),
  );
  openToday({});
  const sheet = await openChat();
  const guide = within(sheet).getByRole("region", { name: "Cách dùng Hỏi Forge" });
  expect(within(guide).queryByText(/còn thiếu bao nhiêu đạm/)).toBeNull();
  expect(
    within(guide).getByRole("button", { name: "Hôm nay đã ăn bao nhiêu đạm?" }),
  ).toBeInTheDocument();
});

it("opens an empty chat on a guide to what Forge does: a question goes out, a line waits", async () => {
  openToday({ "/api/assistant": [200, reply([], "Còn 88 g đạm.")] });
  const sheet = await openChat();
  const field = within(sheet).getByLabelText("Hỏi hoặc nhờ Forge ghi");
  let guide = within(sheet).getByRole("region", { name: "Cách dùng Hỏi Forge" });
  expect(within(guide).getByText("Ghi bữa ăn, Forge tự tra calo")).toBeInTheDocument();
  expect(within(guide).queryByText("Ghi hiệp đang tập")).toBeNull();
  fireEvent.click(within(guide).getByRole("button", { name: "Sáng nay cân …" }));
  expect(field).toHaveValue("Sáng nay cân ");
  fireEvent.change(field, { target: { value: "" } });
  fireEvent.click(within(guide).getByRole("button", { name: "Hôm nay còn thiếu bao nhiêu đạm?" }));
  expect(await within(sheet).findByText("Còn 88 g đạm.")).toBeInTheDocument();
  // Under way: the guide steps aside, quick lines sit over the field, and "Cách dùng" brings it back.
  expect(within(sheet).queryByRole("region", { name: "Cách dùng Hỏi Forge" })).toBeNull();
  const quick = within(sheet).getByRole("list", { name: "Gợi ý nhanh" });
  fireEvent.click(within(quick).getByRole("button", { name: "Sáng nay cân …" }));
  expect(field).toHaveValue("Sáng nay cân ");
  expect(within(sheet).queryByRole("list", { name: "Gợi ý nhanh" })).toBeNull();
  fireEvent.click(within(sheet).getByRole("button", { name: "Cách dùng" }));
  guide = within(sheet).getByRole("region", { name: "Cách dùng Hỏi Forge" });
  expect(within(sheet).queryByText("Còn 88 g đạm.")).toBeNull();
  fireEvent.click(within(sheet).getByRole("button", { name: "Cách dùng" }));
  expect(within(sheet).getByText("Còn 88 g đạm.")).toBeInTheDocument();
});

// Letters only Vietnamese spelling uses: none may be left in the chat in English.
const VI_MARKS = /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;

it("speaks English when the app is in English, and asks the server to answer in it", async () => {
  setLangForTest("en");
  try {
    const { fetchMock } = openToday(
      {
        "/api/assistant": [
          200,
          reply(
            [
              { type: "sleep", bedTime: "23:00", wakeTime: "06:30" },
              {
                type: "sport",
                kind: "football",
                durationMin: 90,
                srpe: null,
                day: TODAY,
                endedAt: null,
              },
              { type: "day_flag", kind: "sick", day: addDays(TODAY, -3) },
            ],
            "Tap Apply to save.",
          ),
        ],
      },
      { ...OWNER, displayName: "Tai" },
    );
    fireEvent.click(await screen.findByRole("button", { name: "Ask Forge" }));
    const sheet = await screen.findByRole("dialog", { name: "Ask Forge" });
    expect(within(sheet).getByText("Hi Tai!")).toBeInTheDocument();
    const guide = within(sheet).getByRole("region", { name: "How to use Ask Forge" });
    expect(within(guide).getByText("Log a meal, Forge looks up the calories")).toBeInTheDocument();
    expect(
      within(guide).getByRole("button", { name: "Learn more about Ask Forge" }),
    ).toBeInTheDocument();
    expect(sheet.textContent).not.toMatch(VI_MARKS);

    // A started line waits in the field with its trailing space; a question goes out at once.
    const field = within(sheet).getByLabelText("Ask, or have Forge log something");
    fireEvent.click(within(guide).getByRole("button", { name: "This morning I weighed …" }));
    expect(field).toHaveValue("This morning I weighed ");
    fireEvent.change(field, { target: { value: "" } });
    fireEvent.click(
      within(guide).getByRole("button", { name: "How much protein do I still need today?" }),
    );
    expect(await within(sheet).findByText("Tap Apply to save.")).toBeInTheDocument();
    expect(bodiesOf(fetchMock, "POST", "/api/assistant")).toEqual([
      {
        messages: [{ role: "user", text: "How much protein do I still need today?" }],
        lang: "en",
      },
    ]);
    expect(within(sheet).getByText(/^Sleep 23:00 – 06:30 · 7h 30m$/)).toBeInTheDocument();
    expect(within(sheet).getByText("Football · 90 min")).toBeInTheDocument();
    expect(
      within(sheet).getByRole("group", { name: "How hard was it? (1–10)" }),
    ).toBeInTheDocument();
    // A date the en-US way round ("Oct 31"), as the weight card writes it.
    const day = new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    }).format(new Date(`${addDays(TODAY, -3)}T00:00:00Z`));
    expect(within(sheet).getByText(`${day}: Sick`)).toBeInTheDocument();
    expect(within(sheet).getAllByRole("button", { name: "Apply" })).toHaveLength(3);
    expect(within(sheet).getByRole("button", { name: "Apply all" })).toBeInTheDocument();
    expect(within(sheet).getByRole("list", { name: "Quick suggestions" })).toBeInTheDocument();
    expect(sheet.textContent).not.toMatch(VI_MARKS);
  } finally {
    setLangForTest("vi");
  }
});

it("does not call a sport saved over the hours of one already logged", async () => {
  openToday({
    "/api/assistant": [
      200,
      reply([{ type: "sport", kind: "run", durationMin: 30, srpe: 6, day: TODAY, endedAt: null }]),
    ],
    "/api/sports": [
      200,
      {
        sports: [
          {
            id: crypto.randomUUID(),
            kind: "football",
            startedAt: new Date(Date.now() - 3_600_000).toISOString(),
            durationMin: 120,
          },
        ],
      },
    ],
  });
  const sheet = await openChat();
  ask(sheet, "chạy bộ 30 phút");
  fireEvent.click(await within(sheet).findByRole("button", { name: "Áp dụng" }));
  expect(
    await within(sheet).findByText("Trùng giờ với buổi đã ghi. Xoá buổi đó hoặc đổi giờ kết thúc."),
  ).toBeInTheDocument();
  expect(within(sheet).queryByText("Đã lưu")).toBeNull();
  expect(await queued()).toEqual([]);
});

it("marks a weigh-in Forge read itself, the AI being out, and not one the AI read", async () => {
  openToday({
    "/api/assistant": [
      200,
      reply([
        { type: "weigh_in", kg: 55.2, guessed: true },
        { type: "weigh_in", kg: 55.3 },
      ]),
    ],
  });
  const sheet = await openChat();
  ask(sheet, "cân 55,2");
  await within(sheet).findByText("Cân nặng hôm nay 55,2 kg");
  expect(
    within(sheet).getAllByText(
      "AI chưa đọc câu này, đây là số Forge tự đọc. Xem lại trước khi lưu.",
    ),
  ).toHaveLength(1);
});

it("offers lines that mean what they log: a week's average of steps, a match already played", async () => {
  openToday({});
  const sheet = await openChat();
  const guide = within(sheet).getByRole("region", { name: "Cách dùng Hỏi Forge" });
  within(guide).getByRole("button", { name: "Tuần qua trung bình 8000 bước mỗi ngày" });
  within(guide).getByRole("button", { name: "Vừa đá bóng 90 phút" });
  expect(within(guide).queryByText("Hôm nay đi 8000 bước")).toBeNull();
  expect(within(guide).queryByText("Chiều nay đá bóng 90 phút")).toBeNull();
});

describe("under Ẩn số", () => {
  const pho = foodById("pho-bo")!;
  const n = nutrientsFor(pho, "M", 1);
  const food: AssistantAction = {
    type: "food",
    text: "phở bò",
    day: TODAY,
    at: "07:30",
    guessed: false,
    lines: [
      { foodId: pho.id, name: pho.nameVi, size: "M", quantity: 1, ...n, estimate: !pho.verified },
    ],
  };
  const cards: AssistantAction[] = [
    { type: "weigh_in", kg: 60.8 },
    food,
    { type: "steps", steps: 8000 },
    { type: "measure", entries: [{ site: "waist", cm: 78 }] },
  ];

  it("shows no figure of his on a card or in a reply, and asks the server for words", async () => {
    localStorage.setItem(HIDE_NUMBERS_KEY, "1");
    const { fetchMock } = openToday({
      "/api/assistant": [
        200,
        reply(cards, "Cân sáng nay 60,8 kg, BMI 24,6. Bạn đang ở mức ổn. Bấm Áp dụng để lưu."),
      ],
    });
    const sheet = await openChat();
    ask(sheet, "sáng nay ăn phở");
    expect(
      await within(sheet).findByText("Bạn đang ở mức ổn. Bấm Áp dụng để lưu."),
    ).toBeInTheDocument();
    within(sheet).getByText("Cân nặng hôm nay ••• kg");
    within(sheet).getByText(`${pho.nameVi} · M × 1 · ••• kcal · 07:30`);
    within(sheet).getByText("Bước chân ••• mỗi ngày");
    within(sheet).getByText(/Vòng eo ••• cm|Eo ••• cm/);
    expect(sheet.textContent).not.toMatch(/60,8|24,6|8\.000/);
    expect(sheet.textContent).not.toContain(`${n.kcal}`);
    expect(bodiesOf(fetchMock, "POST", "/api/assistant")).toEqual([
      { messages: [{ role: "user", text: "sáng nay ăn phở" }], lang: "vi", hidden: true },
    ]);
  });

  it("says so when the whole reply was figures", async () => {
    localStorage.setItem(HIDE_NUMBERS_KEY, "1");
    openToday({ "/api/assistant": [200, reply([], "BMI 24,6.")] });
    const sheet = await openChat();
    ask(sheet, "BMI tôi bao nhiêu?");
    expect(
      await within(sheet).findByText("Câu trả lời có số nên đang ẩn. Tắt Ẩn số để xem."),
    ).toBeInTheDocument();
  });

  it("shows them all again with Ẩn số off", async () => {
    openToday({ "/api/assistant": [200, reply([cards[0]!], "Cân sáng nay 60,8 kg.")] });
    const sheet = await openChat();
    ask(sheet, "cân 60,8");
    expect(await within(sheet).findByText("Cân sáng nay 60,8 kg.")).toBeInTheDocument();
    within(sheet).getByText("Cân nặng hôm nay 60,8 kg");
  });
});
