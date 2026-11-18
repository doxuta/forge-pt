import { exerciseById, explain, imagesFor } from "@forge/content";
import { NOTE_FALLBACK, NOTE_HIDDEN, type TodayTargets, type WeekOverview } from "@forge/engine";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { NO_KCAL_TARGET } from "../src/components/TargetCard.tsx";
import { openUserDb } from "../src/data/db.ts";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { HIDE_NUMBERS_KEY } from "../src/lib/hideNumbers.ts";
import { setLangForTest } from "../src/lib/i18n.ts";
import { bodiesOf, calledPaths, mockFetch, pathOf, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };

const WEEK: WeekOverview = {
  weekStart: "2026-10-26",
  sessions: [
    { slotKey: "upper_a", nameVi: "Thân trên A", status: "done", day: "2026-10-26", minutes: 58 },
    {
      slotKey: "lower_a",
      nameVi: "Thân dưới A",
      status: "abandoned",
      day: "2026-11-01",
      minutes: 20,
    },
    { slotKey: "lower_a", nameVi: "Thân dưới A", status: "planned", day: null, minutes: 62 },
  ],
  volume: [{ muscle: "chest", done: 4.5, planned: 6, min: 10, max: 16 }],
  deload: null,
  weekTarget: 3,
  templateSlots: 4,
  stalls: [],
};

const TARGETS: TodayTargets = {
  day: "2026-11-23",
  sportKcal: 0,
  dayFlag: null,
  recentDayFlags: [],
  sleepMinutes: null,
  targetKcal: 2240,
  maintenanceKcal: 2700,
  status: "adjusted",
  macros: {
    proteinG: 160,
    proteinGPerKg: 2,
    proteinPerMealG: 32,
    fatG: 67,
    carbG: 249,
    fiberG: 31,
    fiberMinG: 21,
  },
  weekChange: { fromKcal: 2360, toKcal: 2240, undone: false },
  undoable: true,
  hasEstimate: true,
  warnings: [],
  weighIn: null,
  lastWeighIn: null,
  recentWeighIns: [],
  trendKg: 79.2,
  rateKgPerWeek: -0.4,
  intake: null,
  reasons: [
    { ruleId: "energy.maintenance", params: { kcal: 2700, prior: 2801 } },
    {
      ruleId: "checkin.weekly_adjust",
      params: { from: 2360, to: 2240, points: 21, maintenance: 2700 },
    },
  ],
};

type Reply = [number, unknown];
type Route = Reply | ((init?: RequestInit) => Reply);

function openWeek(routes: Record<string, Route> = {}) {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: { sex: "male" } }],
    "/api/week": [200, WEEK],
    "/api/targets/today": [200, TARGETS],
    ...routes,
  });
  renderAt("/tuan-nay");
  return fetchMock;
}

const checkin = () => screen.getByRole("region", { name: "Calo tuần này" });
const QUESTION = "Tuần qua bạn ăn thế nào so với chỉ tiêu?";
const INVITE = 'hãy chọn "Gần đúng"';
const BENCH_VI = "Đẩy ngực thanh đòn ghế phẳng";

it("lists done and planned sessions with minutes", async () => {
  openWeek();
  expect(await screen.findByRole("heading", { name: "Tuần này" })).toBeInTheDocument();
  const list = await screen.findByRole("region", { name: "Buổi tập" });
  const rows = within(list)
    .getAllByRole("listitem")
    .map((li) => li.textContent);
  expect(rows).toEqual([
    "Thân trên AĐã tập thứ Hai · 58 phút",
    "Thân dưới AĐã dừng Chủ nhật",
    // The first planned session wears the "Tiếp theo" mark.
    "Tiếp theoThân dưới ASắp tới · khoảng 62 phút",
  ]);
  expect(screen.getByRole("link", { name: "Hôm nay" })).toHaveAttribute("href", "/");
});

const nameOf = (id: string) => exerciseById(id)?.nameVi ?? id;

it("names each session's plyo and core lifts and the week's jumps (spec §4.1)", async () => {
  openWeek({
    "/api/week": [
      200,
      {
        ...WEEK,
        sessions: [
          WEEK.sessions[0],
          WEEK.sessions[1],
          // medicine-ball-slam: a lift this bundle's catalog lacks (an old PWA on a new server).
          {
            ...WEEK.sessions[2],
            firstExerciseId: "medicine-ball-slam",
            plyoIds: ["box-jump", "medicine-ball-slam"],
            coreIds: ["cable-crunch"],
          },
        ],
        plyoContacts: [30, 50],
      },
    ],
  });
  const list = await screen.findByRole("list", { name: "Buổi tập" });
  const rows = within(list)
    .getAllByRole("listitem")
    .map((li) => li.textContent);
  expect(rows).toEqual([
    "Thân trên AĐã tập thứ Hai · 58 phút",
    "Thân dưới AĐã dừng Chủ nhật",
    `Tiếp theoThân dưới ASắp tới · khoảng 62 phút${[
      `Bật nhảy: ${nameOf("box-jump")}, medicine-ball-slam`,
      `Bụng: ${nameOf("cable-crunch")}`,
    ].join("")}`,
  ]);
  expect(screen.getByText("Bật nhảy cả tuần: 30–50 lần")).toBeInTheDocument();
});

it("says the week's jumps as one number once none is left to plan, and nothing at 0", async () => {
  openWeek({ "/api/week": [200, { ...WEEK, plyoContacts: [24, 24] }] });
  expect(await screen.findByText("Bật nhảy cả tuần: 24 lần")).toBeInTheDocument();
  cleanup();
  // A copy saved before the count existed, or a week with no jumps: no line.
  openWeek({ "/api/week": [200, { ...WEEK, plyoContacts: [0, 0] }] });
  await screen.findByRole("list", { name: "Buổi tập" });
  expect(screen.queryByText(/Bật nhảy cả tuần/)).toBeNull();
});

it("speaks English on the rows and the jump count", async () => {
  setLangForTest("en");
  try {
    openWeek({
      "/api/week": [
        200,
        {
          ...WEEK,
          sessions: [{ ...WEEK.sessions[2], plyoIds: ["box-jump"], coreIds: ["cable-crunch"] }],
          plyoContacts: [12, 20],
        },
      ],
    });
    expect(
      await screen.findByText(`Plyometrics: ${exerciseById("box-jump")?.nameEn}`),
    ).toBeInTheDocument();
    expect(screen.getByText(`Core: ${exerciseById("cable-crunch")?.nameEn}`)).toBeInTheDocument();
    expect(screen.getByText("Plyometrics this week: 12–20 jumps")).toBeInTheDocument();
  } finally {
    setLangForTest("vi");
  }
});

it("leads each session with its first lift's photo, the tick on a done one", async () => {
  const src = imagesFor("barbell-bench-press")[0];
  expect(src).toBeTruthy();
  openWeek({
    "/api/week": [
      200,
      {
        ...WEEK,
        sessions: [
          { ...WEEK.sessions[0], id: "s1", firstExerciseId: "barbell-bench-press" },
          { ...WEEK.sessions[2], firstExerciseId: "barbell-bench-press" },
          WEEK.sessions[2],
        ],
      },
    ],
  });
  const list = await screen.findByRole("list", { name: "Buổi tập" });
  const [done, planned, bare] = within(list).getAllByRole("listitem");
  // The pictures add no words: the rows read as before.
  expect([done, planned, bare].map((li) => li.textContent)).toEqual([
    "Thân trên AĐã tập thứ Hai · 58 phút",
    "Tiếp theoThân dưới ASắp tới · khoảng 62 phút",
    "Thân dưới ASắp tới · khoảng 62 phút",
  ]);
  for (const li of [done, planned]) {
    expect(li.querySelector("img")).toHaveAttribute("src", src);
    expect(li.querySelector("img")).toHaveAttribute("alt", "");
  }
  // Done: the training tick and the way into what was done.
  expect(done.querySelector('svg.text-training[aria-hidden="true"]')).not.toBeNull();
  expect(within(done).getByRole("link")).toHaveAttribute("href", "/buoi/s1");
  // Planned: plain, no tick and no link.
  expect(planned.querySelector("svg.text-training")).toBeNull();
  expect(within(planned).queryByRole("link")).toBeNull();
  // A plan with no exercise: the dumbbell tile in the training tint, no photo.
  expect(bare.querySelector("img")).toBeNull();
  expect(bare.querySelector('span[aria-hidden="true"].bg-training\\/15')).not.toBeNull();
});

it("names a priority muscle's own weekly goal beside the band", async () => {
  openWeek({
    "/api/week": [
      200,
      {
        ...WEEK,
        volume: [
          { muscle: "chest", done: 4.5, planned: 7.5, min: 10, max: 16, focus: { target: 14 } },
        ],
      },
    ],
  });
  expect(await screen.findByText("Ngực")).toBeInTheDocument();
  expect(
    screen.getByText((_, el) => el?.textContent === "12 hiệp (đã tập 5) · nên 10–16 · ưu tiên 14"),
  ).toBeInTheDocument();
  // The priority has a way to the page that explains it (addendum §12).
  fireEvent.click(screen.getByRole("button", { name: "Xem phân tích đầy đủ" }));
  expect(await screen.findByRole("heading", { name: "Phân tích cơ thể" })).toBeInTheDocument();
});

it("lists the first six muscle groups and every priority one, the rest behind one row", async () => {
  const muscles = [
    "chest",
    "lats",
    "upper_back",
    "quads",
    "hamstrings",
    "glutes",
    "biceps",
    "triceps",
    "calves",
  ] as const;
  openWeek({
    "/api/week": [
      200,
      {
        ...WEEK,
        volume: muscles.map((muscle) => ({
          muscle,
          done: 2,
          planned: 6,
          min: 10,
          max: 16,
          // A priority muscle past the first six still shows.
          ...(muscle === "triceps" && { focus: { target: 12 } }),
        })),
      },
    ],
  });
  const volume = await screen.findByRole("region", { name: "Số hiệp mỗi nhóm cơ" });
  const rows = () => within(volume).getAllByRole("listitem");
  expect(rows()).toHaveLength(7);
  expect(within(volume).getByText("Tay sau")).toBeInTheDocument();
  expect(within(volume).queryByText("Bắp chân")).toBeNull();
  fireEvent.click(within(volume).getByRole("button", { name: "Xem cả 9 nhóm" }));
  expect(rows()).toHaveLength(9);
  expect(within(volume).getByText("Bắp chân")).toBeInTheDocument();
  expect(within(volume).queryByRole("button", { name: /^Xem cả/ })).toBeNull();
});

it("shows fractional sets against the band", async () => {
  openWeek();
  expect(await screen.findByText("Ngực")).toBeInTheDocument();
  expect(
    screen.getByText((_, el) => el?.textContent === "11 hiệp (đã tập 5) · nên 10–16"),
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Xem phân tích đầy đủ" })).toBeNull();
  // The legend leads the list (it came after sixteen rows), each mark beside its word; how to
  // read the bars is a library card in the same sheet.
  const volume = screen.getByRole("region", { name: "Số hiệp mỗi nhóm cơ" });
  const legend = within(volume).getByText("Đã tập").closest("p") as HTMLElement;
  expect(legend.textContent).toBe("Đã tậpCòn lạiKhoảng nên tập");
  const row = within(volume).getByText("Ngực").closest("li") as HTMLElement;
  expect(legend.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  // The eye reads done over planned and the band; the band is two ticks on the track.
  expect(within(row).getByText("5/11")).toHaveClass("text-text", "num");
  expect(within(row).getByText("nên 10–16")).toHaveClass("text-text-2");
  expect(row.querySelectorAll("[data-tick]")).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "Cách Forge đếm số hiệp" }));
  const sheet = within(await screen.findByRole("dialog", { name: "Tìm hiểu thêm" }));
  expect(sheet.getByText(explain({ ruleId: "volume.band" }).titleVi)).toBeInTheDocument();
  expect(sheet.getByText("Đọc thanh số hiệp mỗi nhóm cơ")).toBeInTheDocument();
});

it.each([
  ["lose", "Đi bộ, cardio khi đang giảm mỡ"],
  ["gain", "Có nên chạy, đá bóng khi đang tăng cơ?"],
  ["recomp", "Có nên chạy, đá bóng khi đang tăng cơ?"],
] as const)(
  "EVIDENCE-2: gives goal %s the WHO aerobic baseline in one line and its own library card",
  async (goal, card) => {
    const fetchMock = openWeek({ "/api/profile": [200, { profile: { sex: "male", goal } }] });
    const box = await screen.findByRole("region", { name: "Vận động thêm" });
    expect(
      within(box).getByText(
        "Ngoài buổi tạ, mỗi tuần nên có thêm 150–300 phút vận động vừa, đi bộ nhanh cũng tính.",
      ),
    ).toBeInTheDocument();
    // The long goal paragraphs moved into the library.
    expect(within(box).queryByText(/Muốn giảm mỡ nhanh hơn|không cản tăng cơ/)).toBeNull();
    await waitFor(() => expect(calledPaths(fetchMock)).toContain("/api/profile"));
    fireEvent.click(within(box).getByRole("button", { name: "Tìm hiểu thêm về vận động thêm" }));
    const sheet = within(await screen.findByRole("dialog", { name: "Tìm hiểu thêm" }));
    expect(await sheet.findByText(card)).toBeInTheDocument();
  },
);

it("does not repeat the week's sessions as a strip of seven days", async () => {
  openWeek();
  await screen.findByRole("region", { name: "Buổi tập" });
  expect(screen.queryByRole("region", { name: "Tuần này" })).toBeNull();
});

it("puts the sessions first, then the calories, the note and the sets", async () => {
  openWeek();
  await screen.findByRole("region", { name: "Buổi tập" });
  await screen.findByRole("region", { name: "Calo tuần này" });
  await screen.findByRole("region", { name: "Số hiệp mỗi nhóm cơ" });
  const order = [...document.querySelectorAll("section[aria-labelledby] > div > h2")].map(
    (h) => h.textContent,
  );
  const at = (t: string) => order.indexOf(t);
  expect(at("Buổi tập")).toBeGreaterThanOrEqual(0);
  expect(at("Buổi tập")).toBeLessThan(at("Calo tuần này"));
  expect(at("Calo tuần này")).toBeLessThan(at("Số hiệp mỗi nhóm cơ"));
});

it("explains the streak target next to the template count", async () => {
  openWeek();
  expect(
    await screen.findByText("Tập đủ 3 trong 4 buổi là giữ được chuỗi tuần."),
  ).toBeInTheDocument();
});

/**
 * The real POST /api/targets/undo answer for the adjustedOn1123 API fixture (USER_A, 21 daily
 * weigh-ins), dumped from the PGlite app after the final-review fix: the undone row's status, no
 * check-in reason, maintenance and hasEstimate back at the calibrating values.
 */
const UNDONE: TodayTargets = {
  sportKcal: 0,
  dayFlag: null,
  recentDayFlags: [],
  sleepMinutes: null,
  targetKcal: 2360,
  maintenanceKcal: 2801,
  status: "adjusted",
  macros: {
    proteinG: 160,
    proteinGPerKg: 2,
    proteinPerMealG: 32,
    fatG: 71,
    carbG: 270,
    fiberG: 33,
    fiberMinG: 21,
  },
  weekChange: { fromKcal: 2360, toKcal: 2240, undone: true },
  undoable: false,
  hasEstimate: false,
  warnings: [],
  reasons: [
    {
      ruleId: "energy.maintenance",
      params: { kcal: 2801, prior: 2799, rmr: 1749, pal: 1.6, low: 2710, high: 2800 },
    },
    {
      ruleId: "energy.rate",
      params: { direction: "giảm", ratePct: 0.5, kgPerWeek: 0.4, eat: "ít hơn", balance: 439 },
    },
    { ruleId: "protein.target", params: { gPerKg: 2, grams: 160, perMeal: 32 } },
    { ruleId: "macros.split", params: { fat: 71, carb: 270, fiber: 33, fiberMin: 21 } },
    { ruleId: "weight.trend", params: { trendKg: 79.8, direction: "giảm", rateKg: 0.09 } },
  ],
  day: "2026-11-23",
  weighIn: null,
  lastWeighIn: null,
  recentWeighIns: [],
  trendKg: 79.8,
  rateKgPerWeek: -0.09,
  intake: { week: "2026-11-16", answer: null, fromLogs: null },
};

it("shows this week's calorie change and undoes it", async () => {
  const fetchMock = openWeek({ "/api/targets/undo": [200, UNDONE] });
  expect(
    await screen.findByText("Chỉ tiêu calo tuần này: 2.240 kcal (trước 2.360 kcal)."),
  ).toBeInTheDocument();
  fireEvent.click(within(checkin()).getByRole("button", { name: "Hoàn tác" }));
  expect(await screen.findByText("Đã giữ chỉ tiêu cũ: 2.360 kcal.")).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "POST", "/api/targets/undo")).toEqual([{}]);
  expect(screen.queryByRole("button", { name: "Hoàn tác" })).not.toBeInTheDocument();
  // AWC-1/RC-1: no "Đang hiệu chỉnh", no "gần như không đổi" from last week's row
  expect(checkin().textContent).not.toMatch(/Đang hiệu chỉnh|gần như không đổi|Kiểm tra lại/);
  fireEvent.click(
    within(checkin()).getByRole("button", { name: "Tìm hiểu thêm về calo tuần này" }),
  );
  const dialog = await screen.findByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(dialog.textContent).not.toMatch(/chưa đủ dữ liệu cân|23\/11/);
  fireEvent.click(within(dialog).getByRole("button", { name: "Đóng" }));
  for (const b of within(checkin()).getAllByRole("button")) {
    expect(b).toHaveAttribute("type", "button");
    expect(b.className).toMatch(/min-h-11/);
  }
});

it("refreshes instead of blaming the server when there is nothing to undo", async () => {
  const fetchMock = openWeek({
    "/api/targets/undo": [
      409,
      { error: "http_error", message: "Không có thay đổi nào để hoàn tác" },
    ],
  });
  fireEvent.click(await screen.findByRole("button", { name: "Hoàn tác" }));
  expect(await screen.findByText("Không còn thay đổi nào để hoàn tác.")).toBeInTheDocument();
  expect(screen.queryByText(/Máy chủ đang lỗi/)).not.toBeInTheDocument();
  await waitFor(() =>
    expect(calledPaths(fetchMock).filter((p) => p === "/api/targets/today")).toHaveLength(2),
  );
});

it("says why the undo failed on another error", async () => {
  openWeek({ "/api/targets/undo": [500, { error: "http_error" }] });
  fireEvent.click(await screen.findByRole("button", { name: "Hoàn tác" }));
  expect(
    await screen.findByText("Không hoàn tác được. Máy chủ đang lỗi, thử lại sau."),
  ).toBeInTheDocument();
});

it("asks how last week's eating compared with the target and sends one tap", async () => {
  const asked = { ...TARGETS, intake: { week: "2026-11-16", answer: null, fromLogs: null } };
  const fetchMock = openWeek({
    "/api/targets/today": [200, asked],
    "/api/intake": [
      200,
      {
        ...TARGETS,
        status: "intake_off",
        targetKcal: 2360,
        weekChange: null,
        undoable: false,
        intake: { week: "2026-11-16", answer: "more", fromLogs: null },
      },
    ],
  });
  const group = await screen.findByRole("group", { name: QUESTION });
  expect(
    screen.getByText("Chưa trả lời thì Forge coi như bạn ăn gần đúng chỉ tiêu."),
  ).toBeInTheDocument();
  for (const name of ["Ít hơn", "Gần đúng", "Nhiều hơn"]) {
    const b = within(group).getByRole("button", { name });
    expect(b).toHaveAttribute("aria-pressed", "false");
    expect(b).toHaveAttribute("type", "button");
    expect(b.className).toMatch(/min-h-11/);
  }
  // Unanswered, the control does not look switched off: the answer Forge assumes sits on a
  // fainter thumb (seg-assumed), picked for the eye and still not pressed.
  const track = group.querySelector(".k-segmented") as HTMLElement;
  expect(track).toHaveClass("seg-assumed");
  expect(within(group).getByRole("button", { name: "Gần đúng" })).toHaveClass(
    "k-segmented-strong-button-active",
  );
  fireEvent.click(within(group).getByRole("button", { name: "Nhiều hơn" }));
  expect(
    await screen.findByText(
      "Cảm ơn bạn đã cho biết. Forge giữ chỉ tiêu 2.360 kcal tuần này. Tuần nào bạn ăn gần đúng chỉ tiêu, Forge sẽ chỉnh tiếp.",
    ),
  ).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "PUT", "/api/intake")).toEqual([{ answer: "more" }]);
  expect(screen.getByRole("button", { name: "Nhiều hơn" })).toHaveAttribute("aria-pressed", "true");
  expect(screen.queryByRole("button", { name: "Hoàn tác" })).not.toBeInTheDocument();
  expect(
    screen.queryByText("Chưa trả lời thì Forge coi như bạn ăn gần đúng chỉ tiêu."),
  ).not.toBeInTheDocument();
  // Answered: the full thumb, on the answer given.
  expect(document.querySelector(".k-segmented")).not.toHaveClass("seg-assumed");
  expect(screen.getByRole("button", { name: "Gần đúng" })).not.toHaveClass(
    "k-segmented-strong-button-active",
  );
});

it("thanks a 'less' answer and keeps the target", async () => {
  openWeek({
    "/api/targets/today": [
      200,
      {
        ...TARGETS,
        status: "intake_off",
        targetKcal: 2360,
        weekChange: null,
        undoable: false,
        intake: { week: "2026-11-16", answer: "less", fromLogs: null },
        reasons: [{ ruleId: "checkin.intake", params: { intake: "ít hơn" } }],
      },
    ],
  });
  expect(
    await screen.findByText(
      "Cảm ơn bạn đã cho biết. Forge giữ chỉ tiêu 2.360 kcal tuần này. Ăn đủ chỉ tiêu giúp giữ cơ và sức tập.",
    ),
  ).toBeInTheDocument();
  // The checkin.intake card explains the question here: the library card would say it twice.
  fireEvent.click(screen.getByRole("button", { name: "Tìm hiểu thêm về calo tuần này" }));
  const sheet = within(await screen.findByRole("dialog", { name: "Tìm hiểu thêm" }));
  expect(sheet.getByText("Ăn so với chỉ tiêu")).toBeInTheDocument();
  expect(sheet.queryByText("Câu hỏi tuần qua ăn thế nào")).toBeNull();
  // UX-4: a gainer is told it helps him build muscle, not keep it
  cleanup();
  openWeek({
    "/api/profile": [200, { profile: { sex: "male", goal: "gain" } }],
    "/api/targets/today": [
      200,
      {
        ...TARGETS,
        status: "intake_off",
        targetKcal: 2950,
        weekChange: null,
        undoable: false,
        intake: { week: "2026-11-16", answer: "less", fromLogs: null },
      },
    ],
  });
  expect(
    await screen.findByText(
      "Cảm ơn bạn đã cho biết. Forge giữ chỉ tiêu 2.950 kcal tuần này. Ăn đủ chỉ tiêu giúp tăng cơ và sức tập.",
    ),
  ).toBeInTheDocument();
});

it("refreshes on a 409 answer and explains other answer failures", async () => {
  const asked = { ...TARGETS, intake: { week: "2026-11-16", answer: null, fromLogs: null } };
  let status = 409;
  const fetchMock = openWeek({
    "/api/targets/today": [200, asked],
    "/api/intake": () => [status, { error: "http_error", message: "Chưa có tuần nào để hỏi" }],
    "/api/checkin/note": [200, { by: "forge", text: NOTE_FALLBACK, reasons: [] }],
  });
  await waitFor(() => expect(calledPaths(fetchMock)).toContain("/api/checkin/note"));
  fireEvent.click(await screen.findByRole("button", { name: "Ít hơn" }));
  await waitFor(() =>
    expect(calledPaths(fetchMock).filter((p) => p === "/api/targets/today")).toHaveLength(2),
  );
  // The week moved on, so the note of the old week is fetched again too.
  await waitFor(() =>
    expect(calledPaths(fetchMock).filter((p) => p === "/api/checkin/note")).toHaveLength(2),
  );
  expect(screen.queryByText(/Máy chủ đang lỗi/)).not.toBeInTheDocument();
  status = 500;
  fireEvent.click(await screen.findByRole("button", { name: "Ít hơn" }));
  expect(
    await screen.findByText("Không lưu được câu trả lời. Máy chủ đang lỗi, thử lại sau."),
  ).toBeInTheDocument();
});

it("asks to look again at eating and weighing at the band edge, with no question when it is not asked", async () => {
  openWeek({
    "/api/targets/today": [
      200,
      { ...TARGETS, status: "recheck", targetKcal: 2110, weekChange: null, undoable: false },
    ],
  });
  expect(await screen.findByText("Xem lại cách ăn và cách cân")).toBeInTheDocument();
  expect(
    screen.getByText(
      "Mức calo giữ cân Forge ước từ số cân của bạn đã chạm giới hạn, nên chỉ tiêu dừng ở 2.110 kcal. Tuần qua bạn có ăn gần đúng chỉ tiêu và cân buổi sáng đều không?",
    ),
  ).toBeInTheDocument();
  expect(screen.queryByRole("group", { name: QUESTION })).not.toBeInTheDocument();
});

it("shows a raised target at the band edge without Hoàn tác", async () => {
  openWeek({
    "/api/targets/today": [
      200,
      {
        ...TARGETS,
        status: "recheck",
        targetKcal: 2660,
        weekChange: { fromKcal: 2510, toKcal: 2660, undone: false },
        undoable: false,
      },
    ],
  });
  expect(
    await screen.findByText("Chỉ tiêu calo tuần này: 2.660 kcal (trước 2.510 kcal)."),
  ).toBeInTheDocument();
  expect(screen.getByText("Xem lại cách ăn và cách cân")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Hoàn tác" })).not.toBeInTheDocument();
});

it("invites a 'Gần đúng' answer only at the upper edge", async () => {
  const recheck = (edge: string, answer: string | null) => ({
    ...TARGETS,
    status: "recheck",
    targetKcal: 3170,
    weekChange: null,
    undoable: false,
    intake: { week: "2026-12-07", answer },
    reasons: [{ ruleId: "checkin.recheck", params: { prior: 2879, low: 2447, high: 3311, edge } }],
  });
  let targets = recheck("trên", null);
  openWeek({ "/api/targets/today": () => [200, targets] });
  await screen.findByText("Xem lại cách ăn và cách cân");
  expect(checkin().textContent).toContain(
    'Có thể bạn cần nhiều calo hơn. Nếu tuần qua bạn ăn gần đúng chỉ tiêu, hãy chọn "Gần đúng": chỉ khi đó Forge mới tăng chỉ tiêu quá giới hạn.',
  );

  for (const [edge, answer] of [
    ["trên", "about"],
    ["dưới", null],
  ] as const) {
    targets = recheck(edge, answer);
    cleanup();
    openWeek({ "/api/targets/today": () => [200, targets] });
    await screen.findByText("Xem lại cách ăn và cách cân");
    expect(checkin().textContent).not.toContain(INVITE);
  }
});

it("says when Forge is still learning the body or held by the health questions", async () => {
  // Without the hold's numbers (no checkin.calibrating reason), the general line.
  openWeek({
    "/api/targets/today": [
      200,
      { ...TARGETS, status: "few_weighins", weekChange: null, undoable: false },
    ],
  });
  expect(
    await screen.findByText(
      "Forge đang làm quen với cơ thể bạn. Cân thêm vài buổi sáng nữa rồi Forge mới chỉnh calo.",
    ),
  ).toBeInTheDocument();
  cleanup();
  openWeek({
    "/api/targets/today": [
      200,
      { ...TARGETS, status: "paused_screening", weekChange: null, undoable: false },
    ],
  });
  expect(await screen.findByText(NO_KCAL_TARGET)).toBeInTheDocument();
  // Pregnant or breastfeeding: no kcal figure is shown as the week's limit.
  expect(within(checkin()).queryByText("kcal mỗi ngày")).toBeNull();
  expect(within(checkin()).queryByText(/2\.240/)).toBeNull();
});

/** Numbers of each paragraph in the check-in that has any: "2.130", "23/11", "3". */
const numbersByLine = () =>
  [...checkin().querySelectorAll("p")]
    .map((p) => p.textContent?.match(/\d+(?:[.,/]\d+)*/g) ?? [])
    .filter((nums) => nums.length > 0);
const held = (status: string, params: Record<string, number | string>) => ({
  ...TARGETS,
  status,
  weekChange: null,
  undoable: false,
  hasEstimate: false,
  reasons: [{ ruleId: "checkin.calibrating", params }],
});

it("says how many weigh-ins a held check-in is missing, or the Monday it can start", async () => {
  for (const [status, params, numbers] of [
    // Last week's weigh-ins out of the 4 the check-in needs.
    ["few_weighins", { last7: 3 }, ["3", "4"]],
    // A date, not "weigh more": a daily weigher cannot bring it forward.
    ["calibrating", { readyFrom: "2026-11-30" }, ["30/11"]],
    // Held by an off-target answer: that week, then the Monday (gainer-undereats).
    ["calibrating", { readyFrom: "2026-11-30", offWeek: "2026-11-09" }, ["09/11", "30/11"]],
    // What is still missing: 8 weigh-ins, 14 days.
    ["too_little_data", { points: 6 }, ["2"]],
    ["too_little_data", { spanDays: 10 }, ["4"]],
    ["too_little_data", { points: 5, spanDays: 10 }, ["3", "4"]],
  ] as const) {
    cleanup();
    openWeek({ "/api/targets/today": [200, held(status, params)] });
    await screen.findByText("kcal mỗi ngày");
    expect(numbersByLine(), status).toEqual([["2.240"], numbers]);
  }
});

it("says the safety limits held the target when Forge wanted less", async () => {
  const onTrack = (params: Record<string, number>) => ({
    ...TARGETS,
    status: "on_track",
    targetKcal: 2130,
    weekChange: null,
    undoable: false,
    reasons: [
      { ruleId: "energy.caps", params: { floor: 1500, gap: 450 } },
      { ruleId: "checkin.weekly_adjust", params: { ...params, points: 28, maintenance: 2578 } },
    ],
  });
  openWeek({ "/api/targets/today": [200, onTrack({ wanted: 1980 })] });
  await screen.findByText("kcal mỗi ngày");
  // The figure, the number Forge wanted beside the one it kept, the maintenance.
  expect(numbersByLine()).toEqual([["2.130"], ["1.980", "2.130"], ["2.700"]]);
  // The sheet explains the safety limits the line names.
  fireEvent.click(screen.getByRole("button", { name: "Tìm hiểu thêm về calo tuần này" }));
  let sheet = within(await screen.findByRole("dialog", { name: "Tìm hiểu thêm" }));
  expect(sheet.getByText(explain({ ruleId: "energy.caps" }).titleVi)).toBeInTheDocument();
  // The weekly card names the number Forge wanted too, in place of "under 50 kcal".
  expect(sheet.getByText(/muốn hạ chỉ tiêu xuống 1\.980 kcal/)).toBeInTheDocument();
  expect(sheet.queryByText(/chưa tới 50 kcal/)).toBeNull();

  // An ordinary on-track week: only the kept target, and no safety card.
  cleanup();
  openWeek({ "/api/targets/today": [200, onTrack({ kept: 2130 })] });
  await screen.findByText("kcal mỗi ngày");
  expect(numbersByLine()).toEqual([["2.130"], ["2.130"], ["2.700"]]);
  fireEvent.click(screen.getByRole("button", { name: "Tìm hiểu thêm về calo tuần này" }));
  sheet = within(await screen.findByRole("dialog", { name: "Tìm hiểu thêm" }));
  expect(sheet.queryByText(explain({ ruleId: "energy.caps" }).titleVi)).toBeNull();

  // Ẩn số hides both calorie numbers.
  cleanup();
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  openWeek({ "/api/targets/today": [200, onTrack({ wanted: 1980 })] });
  await screen.findByRole("button", { name: "Tìm hiểu thêm về calo tuần này" });
  expect(checkin().textContent).not.toMatch(/\d/);
  // And the sheet's weekly card leaves the wanted number out with its sentence.
  fireEvent.click(screen.getByRole("button", { name: "Tìm hiểu thêm về calo tuần này" }));
  const hiddenSheet = await screen.findByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(hiddenSheet.textContent).not.toMatch(/1\.980|2\.130|muốn hạ chỉ tiêu/);
});

it("says a stalled gain kept the target, not the safety limits or a small change", async () => {
  const stalled = {
    ...TARGETS,
    status: "on_track",
    targetKcal: 3220,
    weekChange: null,
    undoable: false,
    reasons: [
      { ruleId: "energy.caps", params: { floor: 1500, gap: 100 } },
      {
        ruleId: "checkin.weekly_adjust",
        params: { gainHeld: 3220, points: 21, maintenance: 2948 },
      },
    ],
  };
  openWeek({ "/api/targets/today": [200, stalled] });
  expect(
    await screen.findByText("Mục tiêu là tăng cân, nên Forge không hạ calo và giữ 3.220 kcal."),
  ).toBeInTheDocument();
  expect(screen.queryByText(/giới hạn an toàn|gần như không đổi/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Tìm hiểu thêm về calo tuần này" }));
  const sheet = within(await screen.findByRole("dialog", { name: "Tìm hiểu thêm" }));
  expect(sheet.getByText(/không hạ calo và giữ 3\.220 kcal/)).toBeInTheDocument();
  expect(sheet.queryByText(explain({ ruleId: "energy.caps" }).titleVi)).toBeNull();
  expect(sheet.queryByText(/chưa tới 50 kcal/)).toBeNull();

  cleanup();
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  openWeek({ "/api/targets/today": [200, stalled] });
  await screen.findByRole("button", { name: "Tìm hiểu thêm về calo tuần này" });
  expect(checkin().textContent).not.toMatch(/\d/);
});

it("says the safety limits hold the target on a week the cap itself moved it", async () => {
  openWeek({
    "/api/targets/today": [
      200,
      {
        ...TARGETS,
        status: "adjusted",
        targetKcal: 1540,
        weekChange: { fromKcal: 1550, toKcal: 1540, undone: false },
        undoable: true,
        reasons: [
          { ruleId: "energy.caps", params: { floor: 1200, gap: 510 } },
          {
            ruleId: "checkin.weekly_adjust",
            params: { from: 1550, to: 1540, wanted: 1400, points: 28, maintenance: 2050 },
          },
        ],
      },
    ],
  });
  await screen.findByText("kcal mỗi ngày");
  // The same sentence the kept weeks read, under the change line, and the change can be undone.
  expect(checkin().textContent).toContain("Chỉ tiêu calo tuần này: 1.540 kcal (trước 1.550 kcal).");
  expect(checkin().textContent).toContain(
    "Forge muốn hạ chỉ tiêu xuống 1.400 kcal, nhưng giới hạn an toàn giữ ở 1.540 kcal.",
  );
  expect(screen.getByRole("button", { name: "Hoàn tác" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Tìm hiểu thêm về calo tuần này" }));
  const sheet = within(await screen.findByRole("dialog", { name: "Tìm hiểu thêm" }));
  expect(sheet.getByText(explain({ ruleId: "energy.caps" }).titleVi)).toBeInTheDocument();
});

it("says the held and capped lines in English", async () => {
  setLangForTest("en");
  try {
    for (const [targets, numbers] of [
      [held("few_weighins", { last7: 1 }), ["1", "4"]],
      [held("calibrating", { readyFrom: "2026-11-30" }), ["30"]], // "Nov 30"
      [held("calibrating", { readyFrom: "2026-11-30", offWeek: "2026-11-09" }), ["9", "30"]],
      [held("too_little_data", { points: 5, spanDays: 10 }), ["3", "4"]],
      // Grouping marks dropped: numbers.ts builds its formatter before the switch.
      [
        {
          ...TARGETS,
          status: "on_track",
          targetKcal: 2130,
          weekChange: null,
          undoable: false,
          hasEstimate: false,
          reasons: [{ ruleId: "checkin.weekly_adjust", params: { wanted: 1980 } }],
        },
        ["1980", "2130"],
      ],
      [
        {
          ...TARGETS,
          status: "on_track",
          targetKcal: 3220,
          weekChange: null,
          undoable: false,
          hasEstimate: false,
          reasons: [{ ruleId: "checkin.weekly_adjust", params: { gainHeld: 3220 } }],
        },
        ["3220"],
      ],
    ] as const) {
      cleanup();
      openWeek({ "/api/targets/today": [200, targets] });
      const kcal = await screen.findByRole("region", { name: "This week's calories" });
      await within(kcal).findByText("kcal a day");
      // The line under the figure, the only other one with a number.
      const [, line = ""] = [...kcal.querySelectorAll("p")]
        .map((p) => p.textContent ?? "")
        .filter((text) => /\d/.test(text));
      expect(line.replace(/(\d)[.,](\d)/g, "$1$2").match(/\d+/g)).toEqual(numbers);
      expect(line, line).not.toMatch(VI_MARKS);
    }
  } finally {
    setLangForTest("vi");
  }
});

it("says the target was kept when the check-in is on track", async () => {
  // No checkin.weekly_adjust reason: the engine leaves out "kept" after a re-clamp.
  openWeek({
    "/api/targets/today": [
      200,
      {
        ...TARGETS,
        status: "on_track",
        targetKcal: 2360,
        weekChange: null,
        undoable: false,
        reasons: [],
      },
    ],
  });
  expect(
    await screen.findByText("Chỉ tiêu tính lại gần như không đổi, nên Forge giữ 2.360 kcal."),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Tìm hiểu thêm về calo tuần này" }));
  expect(await screen.findByRole("dialog", { name: "Tìm hiểu thêm" })).toBeInTheDocument();
});

it("explains the check-in with its own reasons only", async () => {
  openWeek();
  fireEvent.click(await screen.findByRole("button", { name: "Tìm hiểu thêm về calo tuần này" }));
  const dialog = await screen.findByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(within(dialog).getAllByRole("heading", { level: 3 })).toHaveLength(1);
});

it("shows the deload week with its reason", async () => {
  openWeek({ "/api/week": [200, { ...WEEK, deload: { ruleId: "deload.scheduled" } }] });
  expect(await screen.findByText("Tuần tập nhẹ")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Tìm hiểu thêm về tuần tập nhẹ" }));
  const dialog = await screen.findByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(
    within(dialog).getByText(explain({ ruleId: "deload.scheduled" }).titleVi),
  ).toBeInTheDocument();
});

it("asks for the network only when the week cannot be fetched at all", async () => {
  openWeek({
    "/api/week": () => {
      throw new TypeError("Failed to fetch");
    },
  });
  expect(await screen.findByText("Cần có mạng để xem kế hoạch tuần.")).toBeInTheDocument();
  cleanup();
  openWeek({ "/api/week": [500, { error: "http_error" }] });
  expect(
    await screen.findByText("Không tải được kế hoạch tuần. Máy chủ đang lỗi, thử lại sau."),
  ).toBeInTheDocument();
});

it("keeps the check-in when there is no program yet (409) and says what to do (AWC-2)", async () => {
  openWeek({
    "/api/week": [409, { error: "http_error", message: "Chưa có giáo án" }],
    "/api/targets/today": [
      200,
      { ...TARGETS, intake: { week: "2026-11-16", answer: null, fromLogs: null } },
    ],
  });
  expect(
    await screen.findByText(
      "Chưa có giáo án nên chưa có kế hoạch tuần. Vào Hôm nay để tạo giáo án.",
    ),
  ).toBeInTheDocument();
  expect(await screen.findByRole("group", { name: QUESTION })).toBeInTheDocument();
  expect(within(checkin()).getByRole("button", { name: "Hoàn tác" })).toBeInTheDocument();
  expect(screen.queryByText("Cần có mạng để xem kế hoạch tuần.")).not.toBeInTheDocument();
});

it("opens the check-in's Tìm hiểu thêm sheet above the rest of the page (RB-2)", async () => {
  openWeek();
  fireEvent.click(await screen.findByRole("button", { name: "Tìm hiểu thêm về calo tuần này" }));
  const dialog = await screen.findByRole("dialog", { name: "Tìm hiểu thêm" });
  // A Konsta Block is "z-10 relative": a sheet inside one is painted under the later Blocks.
  expect(dialog.closest(".k-block")).toBeNull();
});

it("hides the check-in after a failed refresh instead of showing stale numbers (UX-6)", async () => {
  let fail = false;
  const fetchMock = openWeek({
    "/api/targets/today": () => (fail ? [500, { error: "http_error" }] : [200, TARGETS]),
    "/api/targets/undo": [409, { error: "http_error" }],
  });
  fireEvent.click(await screen.findByRole("button", { name: "Hoàn tác" }));
  fail = true;
  await waitFor(() =>
    expect(calledPaths(fetchMock).filter((p) => p === "/api/targets/today")).toHaveLength(2),
  );
  await waitFor(() =>
    expect(screen.queryByRole("region", { name: "Calo tuần này" })).not.toBeInTheDocument(),
  );
});

it("says an answer given after Hoàn tác is only stored (RB-3)", async () => {
  const fetchMock = openWeek({
    "/api/targets/today": [200, UNDONE],
    "/api/intake": [
      200,
      { ...UNDONE, intake: { week: "2026-11-16", answer: "more", fromLogs: null } },
    ],
  });
  fireEvent.click(await screen.findByRole("button", { name: "Nhiều hơn" }));
  expect(
    await screen.findByText(
      "Đã lưu câu trả lời. Tuần này vẫn giữ chỉ tiêu cũ, tuần sau Forge mới dùng tới.",
    ),
  ).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "PUT", "/api/intake")).toEqual([{ answer: "more" }]);
});

const STALL_REDUCE = {
  itemKey: "upper_a:0",
  exerciseId: "barbell-bench-press",
  nameVi: BENCH_VI,
  action: "reduce",
  reason: { ruleId: "stall.detected", params: { step: "reduce" } },
};
const STALL_KEEP = {
  itemKey: "lower_a:0",
  exerciseId: "back-squat",
  nameVi: "Squat",
  action: "keep",
  reason: { ruleId: "progress.cut_expectation" },
};
const KEEP_LINE = "Squat: khi đang giảm cân, Forge không giảm tạ hay đổi bài vì sức nâng đi ngang.";

it("lists stalled main lifts with what Forge does if they stay stalled", async () => {
  openWeek({ "/api/week": [200, { ...WEEK, stalls: [STALL_REDUCE, STALL_KEEP] }] });
  const section = await screen.findByRole("region", { name: "Bài chính đang chững" });
  expect(
    within(section).getByText(
      `${BENCH_VI}: đang chững. Nếu đến buổi chính của bài này vẫn vậy, Forge giảm 10% tạ (người tập lâu năm 5%) rồi tăng lại từ từ.`,
    ),
  ).toBeInTheDocument();
  expect(within(section).queryByText(KEEP_LINE)).not.toBeInTheDocument();
  fireEvent.click(within(section).getByRole("button", { name: "Tìm hiểu thêm về bài đang chững" }));
  const dialog = await screen.findByRole("dialog", { name: "Tìm hiểu thêm" });
  // Its own card only: the cut's card belongs to the other section.
  expect(within(dialog).getAllByRole("heading", { level: 3 })).toHaveLength(1);
});

// Spec §14: on a cut, holding strength is no stall; and the load still steps up when the reps allow
// (older-pain: RDL went 47.5 -> 50 kg while listed here), so the line must not say it is held.
it("keeps a flat lift on a cut out of the stalled heading", async () => {
  openWeek({ "/api/week": [200, { ...WEEK, stalls: [STALL_KEEP] }] });
  const section = await screen.findByRole("region", { name: "Giảm cân mà vẫn giữ sức" });
  expect(within(section).getByText(KEEP_LINE)).toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "Bài chính đang chững" })).not.toBeInTheDocument();
  fireEvent.click(
    within(section).getByRole("button", { name: "Tìm hiểu thêm về giữ sức khi giảm cân" }),
  );
  const dialog = await screen.findByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(within(dialog).getByRole("heading", { level: 3 })).toHaveTextContent(
    "Giảm cân mà vẫn giữ sức",
  );
});

it("shows the learned maintenance once Forge has an estimate", async () => {
  openWeek();
  expect(
    await screen.findByText("Calo giữ cân (Forge ước từ số cân của bạn): 2.700 kcal."),
  ).toBeInTheDocument();
});

it("pushes queued ops before asking for the week", async () => {
  await openUserDb("u1").outbox.add({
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
  const fetchMock = openWeek({
    "/api/sync": [200, { applied: 1, duplicates: 0, rejected: [] }],
  });
  expect(
    await screen.findByText(
      (_, el) => el?.tagName === "SPAN" && el.textContent === "Đã tập thứ Hai · 58 phút",
    ),
  ).toBeInTheDocument();
  const paths = calledPaths(fetchMock);
  expect(paths.indexOf("/api/sync")).toBeGreaterThanOrEqual(0);
  expect(paths.indexOf("/api/sync")).toBeLessThan(paths.indexOf("/api/week"));
});

it("hides calorie numbers in the check-in block", async () => {
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  openWeek({
    "/api/targets/today": [
      200,
      { ...TARGETS, intake: { week: "2026-11-16", answer: null, fromLogs: null } },
    ],
  });
  await screen.findByRole("button", { name: "Hoàn tác" });
  expect(checkin().textContent).toContain("Chỉ tiêu calo tuần này");
  expect(checkin().textContent).not.toMatch(/\d/);
  expect(screen.getByRole("button", { name: "Hiện số" })).toBeInTheDocument();
});

const AI_NOTE = {
  text: "Chỉ tiêu đổi từ 2360 thành 2240 kcal.",
  by: "ai",
  reasons: [{ ruleId: "checkin.ai_comment" }],
};
const note = () => screen.getByRole("region", { name: "Nhận xét tuần" });
const ASKED = { ...TARGETS, intake: { week: "2026-11-16", answer: null, fromLogs: null } };

it("shows the weekly note under the calorie block and hides it with Ẩn số", async () => {
  openWeek({ "/api/checkin/note": [200, AI_NOTE] });
  expect(await screen.findByRole("heading", { name: "Nhận xét tuần" })).toBeInTheDocument();
  expect(within(note()).getByText(AI_NOTE.text)).toBeInTheDocument();
  expect(checkin().compareDocumentPosition(note()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  fireEvent.click(within(note()).getByRole("button", { name: "Tìm hiểu thêm về nhận xét tuần" }));
  const dialog = await screen.findByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(within(dialog).getAllByRole("heading", { level: 3 })).toHaveLength(1);
  expect(dialog.closest(".k-block")).toBeNull();
  fireEvent.click(within(dialog).getByRole("button", { name: "Đóng" }));

  fireEvent.click(screen.getByRole("button", { name: "Ẩn số" }));
  await waitFor(() => expect(within(note()).getByText(NOTE_HIDDEN)).toBeInTheDocument());
  expect(note().textContent).not.toContain("2240");

  // Forge's own fallback has no numbers: shown as is, numbers on or off.
  for (const hide of [false, true]) {
    cleanup();
    if (hide) localStorage.setItem(HIDE_NUMBERS_KEY, "1");
    else localStorage.removeItem(HIDE_NUMBERS_KEY);
    openWeek({ "/api/checkin/note": [200, { ...AI_NOTE, text: NOTE_FALLBACK, by: "forge" }] });
    // The server sends its long fallback, which points at a row of the card above; the screen
    // says the short line, and the row right under it opens the same reasons.
    expect(await screen.findByText("Chưa có nhận xét cho tuần này.")).toBeInTheDocument();
    expect(screen.queryByText(NOTE_FALLBACK)).toBeNull();
    expect(note().textContent).not.toContain(NOTE_HIDDEN);
  }
});

it("ends the calorie and note cards with their own Tìm hiểu thêm row, each led by its glyph", async () => {
  openWeek({ "/api/checkin/note": [200, AI_NOTE] });
  await screen.findByRole("region", { name: "Calo tuần này" });
  const kcalMore = within(checkin()).getByRole("button", {
    name: "Tìm hiểu thêm về calo tuần này",
  });
  const kcalCard = kcalMore.closest(".rows");
  // One card: the figure, the change, Hoàn tác and the row, no second card for the row.
  expect(kcalCard).toContainElement(within(checkin()).getByText("2.240"));
  expect(kcalCard).toContainElement(within(checkin()).getByRole("button", { name: "Hoàn tác" }));
  expect(checkin().querySelectorAll(".rows")).toHaveLength(1);
  expect(kcalCard?.querySelector('svg.text-nutrition[aria-hidden="true"]')).not.toBeNull();

  await screen.findByText(AI_NOTE.text);
  const noteMore = within(note()).getByRole("button", { name: "Tìm hiểu thêm về nhận xét tuần" });
  const noteCard = noteMore.closest(".rows");
  expect(noteCard).toContainElement(within(note()).getByText(AI_NOTE.text));
  expect(note().querySelectorAll(".rows")).toHaveLength(1);
  expect(noteCard?.querySelector('svg.text-nutrition[aria-hidden="true"]')).not.toBeNull();
  for (const b of [kcalMore, noteMore]) {
    expect(b).toHaveAttribute("type", "button");
    // Quiet: an explanation is not an action, so it is never in the tint (critique 2026-11-11).
    expect(b.className).toMatch(/\btext-text-2\b/);
    expect(b.className).not.toMatch(/\btext-ink\b/);
    expect(b.className).toMatch(/\bmin-h-11\b/);
  }
});

it("never blocks the check-in on the note", async () => {
  const fetchMock = openWeek({ "/api/targets/today": [200, ASKED] });
  const reply = fetchMock.getMockImplementation();
  fetchMock.mockImplementation((input, init) =>
    pathOf(input) === "/api/checkin/note" ? new Promise<Response>(() => {}) : reply!(input, init),
  );
  expect(await screen.findByRole("group", { name: QUESTION })).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Tìm hiểu thêm về calo tuần này" }),
  ).toBeInTheDocument();
  await waitFor(() => expect(calledPaths(fetchMock)).toContain("/api/checkin/note"));
  expect(screen.queryByRole("region", { name: "Nhận xét tuần" })).not.toBeInTheDocument();

  cleanup();
  const failing = openWeek({
    "/api/targets/today": [200, ASKED],
    "/api/checkin/note": [500, { error: "http_error" }],
  });
  expect(await screen.findByRole("group", { name: QUESTION })).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Tìm hiểu thêm về calo tuần này" }),
  ).toBeInTheDocument();
  await waitFor(() => expect(calledPaths(failing)).toContain("/api/checkin/note"));
  expect(screen.queryByRole("region", { name: "Nhận xét tuần" })).not.toBeInTheDocument();
  expect(screen.queryByText(/Máy chủ đang lỗi/)).not.toBeInTheDocument();
});

it("refreshes the note after an intake answer", async () => {
  const notes = (fetchMock: ReturnType<typeof mockFetch>) =>
    calledPaths(fetchMock).filter((p) => p === "/api/checkin/note");
  const fetchMock = openWeek({
    "/api/targets/today": [200, ASKED],
    "/api/intake": [
      200,
      { ...ASKED, intake: { week: "2026-11-16", answer: "about", fromLogs: null } },
    ],
    "/api/checkin/note": [200, AI_NOTE],
  });
  await screen.findByText(AI_NOTE.text);
  expect(notes(fetchMock)).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Gần đúng" }));
  await waitFor(() => expect(notes(fetchMock)).toHaveLength(2));

  // Hoàn tác changes the facts too.
  cleanup();
  const undo = openWeek({
    "/api/targets/undo": [200, UNDONE],
    "/api/checkin/note": [200, AI_NOTE],
  });
  await screen.findByText(AI_NOTE.text);
  fireEvent.click(within(checkin()).getByRole("button", { name: "Hoàn tác" }));
  await waitFor(() => expect(notes(undo)).toHaveLength(2));
});

it("pre-fills only a logged 'more', and shows a low log without applying it", async () => {
  const logs = (answer: "less" | "more", avgKcal: number) => ({
    ...TARGETS,
    intake: {
      week: "2026-11-16",
      answer: null,
      fromLogs: { answer, days: 5, avgKcal, avgTargetKcal: 2360 },
    },
  });
  openWeek({ "/api/targets/today": [200, logs("more", 2800)] });
  let group = await screen.findByRole("group", { name: QUESTION });
  expect(within(group).getByRole("button", { name: "Nhiều hơn" }).className).toMatch(/active|bg-/);
  expect(screen.getByText(/Forge đã điền sẵn “Nhiều hơn”/)).toBeInTheDocument();
  expect(
    screen.getByText(/trung bình 2\.800 kcal mỗi ngày, chỉ tiêu 2\.360 kcal/),
  ).toBeInTheDocument();
  cleanup();
  openWeek({ "/api/targets/today": [200, logs("less", 1900)] });
  group = await screen.findByRole("group", { name: QUESTION });
  // The low log is not applied: "Ít hơn" looks as "Nhiều hơn" does, and nothing is pressed. What
  // Forge assumes until an answer ("Gần đúng", the line under says so) sits on the fainter thumb,
  // so the control never reads as switched off.
  const button = (name: string) => within(group).getByRole("button", { name });
  expect(button("Ít hơn").className).toBe(button("Nhiều hơn").className);
  for (const name of ["Ít hơn", "Gần đúng", "Nhiều hơn"])
    expect(button(name)).toHaveAttribute("aria-pressed", "false");
  expect(group.querySelector(".k-segmented")).toHaveClass("seg-assumed");
  expect(button("Gần đúng")).toHaveClass("k-segmented-strong-button-active");
  expect(
    screen.getByText(/Món bạn ghi thường thiếu so với thực tế, nên Forge không tự điền/),
  ).toBeInTheDocument();
  expect(
    screen.getByText("Chưa trả lời thì Forge coi như bạn ăn gần đúng chỉ tiêu."),
  ).toBeInTheDocument();
  // Why logs undercount moved into the library: the check-in's sheet carries the card.
  fireEvent.click(screen.getByRole("button", { name: "Tìm hiểu thêm về calo tuần này" }));
  const sheet = within(await screen.findByRole("dialog", { name: "Tìm hiểu thêm" }));
  expect(sheet.getByText("Câu hỏi tuần qua ăn thế nào")).toBeInTheDocument();
});

/** Letters only Vietnamese spelling uses: none may be left on the week screen in English. */
const VI_MARKS = /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;

it("speaks English on the week screen when English is on", async () => {
  setLangForTest("en");
  try {
    openWeek({
      "/api/week": [
        200,
        {
          ...WEEK,
          deload: { ruleId: "deload.scheduled" },
          stalls: [
            {
              itemKey: "upper_a:0",
              exerciseId: "barbell-bench-press",
              nameVi: BENCH_VI,
              action: "reduce",
              reason: { ruleId: "stall.detected", params: { step: "reduce" } },
            },
          ],
        },
      ],
      "/api/targets/today": [
        200,
        {
          ...TARGETS,
          intake: {
            week: "2026-11-16",
            answer: null,
            fromLogs: { answer: "less", days: 5, avgKcal: 1900, avgTargetKcal: 2360 },
          },
        },
      ],
      "/api/checkin/note": [200, { by: "forge", text: NOTE_FALLBACK, reasons: [] }],
    });
    const kcal = await screen.findByRole("region", { name: "This week's calories" });
    expect(within(kcal).getByText("kcal a day")).toBeInTheDocument();
    // Either grouping mark: numbers.ts builds its formatter when it loads, before the switch.
    expect(
      within(kcal).getByText(/^This week's calorie target: 2[.,]240 kcal \(was 2[.,]360 kcal\)\.$/),
    ).toBeInTheDocument();
    expect(
      within(kcal).getByRole("group", {
        name: "How did you eat last week compared with your target?",
      }),
    ).toBeInTheDocument();
    expect(within(kcal).getByRole("button", { name: "About right" })).toBeInTheDocument();
    expect(
      within(kcal).getByRole("button", { name: "Learn more about this week's calories" }),
    ).toBeInTheDocument();
    const note = await screen.findByRole("region", { name: "Weekly note" });
    expect(within(note).getByText(/^No note for this week yet\./)).toBeInTheDocument();
    const stalls = await screen.findByRole("region", { name: "Stalled main lifts" });
    // The exercise's English name is catalog data (another area): only its start is pinned.
    expect(
      within(stalls).getByText(
        /^Barbell Bench Press[^:]*: stalled\. If it still is by its main session, Forge drops the weight 10% \(5% for long-time lifters\), then builds back up\.$/,
      ),
    ).toBeInTheDocument();
    const volume = screen.getByRole("region", { name: "Sets per muscle" });
    expect(
      within(volume).getByText((_, el) => el?.textContent === "11 sets (5 done) · aim for 10–16"),
    ).toBeInTheDocument();
    expect(within(volume).getByRole("button", { name: "How Forge counts sets" })).toBeVisible();
    const cardio = screen.getByRole("region", { name: "Extra activity" });
    // By id until session.ts carries "Buổi tập": "Workout|Workouts" too (it is spread last and
    // still says "Workout"); then find it as getByRole("region", { name: "Workouts" }).
    const sessions = document.getElementById("tuan-buoi-tap")?.closest("section") as HTMLElement;
    const status = within(sessions)
      .getAllByRole("listitem")
      .map((li) => li.querySelector(".t-sub")?.textContent);
    expect(status).toEqual([
      "Done Monday · 58 minutes",
      "Stopped Sunday",
      "Up next · about 62 minutes",
    ]);
    expect(
      within(sessions).getByText("Do 3 of 4 sessions to keep your weekly streak."),
    ).toBeVisible();

    // Slot and muscle names are in the content catalog, so nothing is left out.
    const regions = [kcal, note, stalls, volume, cardio, sessions];
    for (const region of regions) expect(region.textContent).not.toMatch(VI_MARKS);
    const labels = regions.flatMap((r) => [...r.querySelectorAll("[aria-label]")]);
    expect(labels.length).toBeGreaterThan(0);
    for (const el of labels) expect(el.getAttribute("aria-label")).not.toMatch(VI_MARKS);
    expect(screen.queryByRole("button", { name: "Ẩn số" })).toBeNull();
  } finally {
    setLangForTest("vi");
  }
});

it("keeps the check-in mounted when the week arrives with a programme offer above it", async () => {
  const fetchMock = openWeek();
  // The week is held back: the check-in renders beside "Đang tải…" first.
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const reply = fetchMock.getMockImplementation();
  fetchMock.mockImplementation(async (input, init) => {
    if (pathOf(input) !== "/api/week") return reply!(input, init);
    await held;
    const programme = {
      days: 2,
      planned: 4,
      weeks: [
        { weekStart: "2026-10-12", done: 3 },
        { weekStart: "2026-10-19", done: 0 },
      ],
    };
    return new Response(JSON.stringify({ ...WEEK, programme }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });
  const before = await screen.findByRole("region", { name: "Calo tuần này" });
  expect(screen.queryByRole("region", { name: "Buổi tập" })).not.toBeInTheDocument();
  release();
  expect(
    await screen.findByRole("region", { name: "Giáo án 2 buổi mỗi tuần" }),
  ).toBeInTheDocument();
  // The same block, not a new one in its place: a remount would ask the server again and drop
  // an answer being given.
  expect(before).toBeInTheDocument();
  expect(checkin()).toBe(before);
});
