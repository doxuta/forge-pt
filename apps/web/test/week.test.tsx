import { explain } from "@forge/content";
import { NOTE_FALLBACK, NOTE_HIDDEN, type TodayTargets, type WeekOverview } from "@forge/engine";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { openUserDb } from "../src/data/db.ts";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { HIDE_NUMBERS_KEY } from "../src/lib/hideNumbers.ts";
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
  surplusHeld: false,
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
const QUESTION = "Tuần qua bạn ăn so với chỉ tiêu thế nào?";
const INVITE = 'hãy chọn "Gần đúng"';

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
    "Thân dưới ASắp tới · khoảng 62 phút",
  ]);
  expect(screen.getByRole("link", { name: "Hôm nay" })).toHaveAttribute("href", "/");
});

it("shows fractional sets against the band", async () => {
  openWeek();
  expect(await screen.findByText("Ngực")).toBeInTheDocument();
  expect(screen.getByText("11 hiệp (đã tập 5) · nên 10–16")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Cách Forge chia số hiệp" }));
  expect(await screen.findByRole("dialog", { name: "Tìm hiểu thêm" })).toBeInTheDocument();
});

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
    await screen.findByText(
      "Giáo án có 4 buổi mỗi tuần. Tập đủ 3 buổi là tuần đó được tính vào chuỗi.",
    ),
  ).toBeInTheDocument();
});

/**
 * The real POST /api/targets/undo answer for the adjustedOn1123 API fixture (USER_A, 21 daily
 * weigh-ins), dumped from the PGlite app after the final-review fix: the undone row's status, no
 * check-in reason, maintenance and hasEstimate back at the calibrating values.
 */
const UNDONE: TodayTargets = {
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
  surplusHeld: false,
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
  intake: { week: "2026-11-16", answer: null },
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
  const asked = { ...TARGETS, intake: { week: "2026-11-16", answer: null } };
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
        intake: { week: "2026-11-16", answer: "more" },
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
        intake: { week: "2026-11-16", answer: "less" },
      },
    ],
  });
  expect(
    await screen.findByText(
      "Cảm ơn bạn đã cho biết. Forge giữ chỉ tiêu 2.360 kcal tuần này. Ăn đủ chỉ tiêu giúp giữ cơ và sức tập.",
    ),
  ).toBeInTheDocument();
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
        intake: { week: "2026-11-16", answer: "less" },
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
  const asked = { ...TARGETS, intake: { week: "2026-11-16", answer: null } };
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
      "Lượng calo giữ cân mà Forge tính từ số cân của bạn đã chạm giới hạn Forge cho phép, nên Forge dừng ở đó. Chỉ tiêu hiện là 2.110 kcal. Hãy xem lại: tuần qua bạn có ăn gần đúng chỉ tiêu không, và có cân buổi sáng đều không?",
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
    'Số cân cho thấy bạn có thể cần nhiều calo hơn Forge ước tính. Nếu tuần qua bạn ăn gần đúng chỉ tiêu, hãy chọn "Gần đúng": chỉ khi đó Forge mới vượt giới hạn trên.',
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
  openWeek({
    "/api/targets/today": [
      200,
      { ...TARGETS, status: "few_weighins", weekChange: null, undoable: false },
    ],
  });
  expect(
    await screen.findByText(
      "Forge đang làm quen với cơ thể bạn: cân thêm vài sáng nữa rồi Forge mới chỉnh calo.",
    ),
  ).toBeInTheDocument();
  cleanup();
  openWeek({
    "/api/targets/today": [
      200,
      { ...TARGETS, status: "paused_screening", weekChange: null, undoable: false },
    ],
  });
  expect(
    await screen.findByText(
      "Theo câu hỏi sức khỏe lúc đầu, Forge giữ chỉ tiêu ở mức ăn đủ để giữ cân, chưa cho ăn ít đi.",
    ),
  ).toBeInTheDocument();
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
    await screen.findByText("Chỉ tiêu tính lại gần như không đổi nên Forge giữ 2.360 kcal."),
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
  expect(await screen.findByText("Cần mạng để xem kế hoạch tuần.")).toBeInTheDocument();
  cleanup();
  openWeek({ "/api/week": [500, { error: "http_error" }] });
  expect(
    await screen.findByText("Không tải được kế hoạch tuần. Máy chủ đang lỗi, thử lại sau."),
  ).toBeInTheDocument();
});

it("keeps the check-in when there is no program yet (409) and says what to do (AWC-2)", async () => {
  openWeek({
    "/api/week": [409, { error: "http_error", message: "Chưa có giáo án" }],
    "/api/targets/today": [200, { ...TARGETS, intake: { week: "2026-11-16", answer: null } }],
  });
  expect(
    await screen.findByText(
      "Chưa có giáo án nên chưa có kế hoạch tuần. Về màn Hôm nay để tạo giáo án.",
    ),
  ).toBeInTheDocument();
  expect(await screen.findByRole("group", { name: QUESTION })).toBeInTheDocument();
  expect(within(checkin()).getByRole("button", { name: "Hoàn tác" })).toBeInTheDocument();
  expect(screen.queryByText("Cần mạng để xem kế hoạch tuần.")).not.toBeInTheDocument();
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
    "/api/intake": [200, { ...UNDONE, intake: { week: "2026-11-16", answer: "more" } }],
  });
  fireEvent.click(await screen.findByRole("button", { name: "Nhiều hơn" }));
  expect(
    await screen.findByText(
      "Đã lưu câu trả lời. Tuần này giữ chỉ tiêu cũ; Forge dùng câu trả lời khi chỉnh tuần sau.",
    ),
  ).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "PUT", "/api/intake")).toEqual([{ answer: "more" }]);
});

it("invites a 'Gần đúng' answer when the surplus cap holds a gainer (NUM-1, RB-1)", async () => {
  openWeek({
    "/api/profile": [200, { profile: { sex: "male", goal: "gain" } }],
    "/api/targets/today": [
      200,
      {
        ...TARGETS,
        status: "on_track",
        targetKcal: 2950,
        surplusHeld: true,
        weekChange: null,
        undoable: false,
        intake: { week: "2026-11-16", answer: null },
        reasons: [{ ruleId: "checkin.intake" }],
      },
    ],
  });
  expect(
    await screen.findByText(
      'Forge giữ 2.950 kcal: số cân cho thấy bạn có thể cần ăn nhiều hơn. Khi bạn chưa trả lời câu hỏi bên dưới, chỉ tiêu không cao hơn lượng calo giữ cân quá 10%. Nếu tuần qua bạn ăn gần đúng chỉ tiêu, hãy chọn "Gần đúng" để Forge tăng tiếp.',
    ),
  ).toBeInTheDocument();
  expect(checkin().textContent).not.toContain("gần như không đổi");
  expect(
    screen.getByText(
      "Chưa trả lời thì Forge coi như bạn ăn gần đúng chỉ tiêu, và chỉ tiêu tuần sau không cao hơn lượng calo giữ cân quá 10%.",
    ),
  ).toBeInTheDocument();
});

it("says 'nâng tới', not 'giữ', when a capped week still raised the target", async () => {
  openWeek({
    "/api/profile": [200, { profile: { sex: "male", goal: "gain" } }],
    "/api/targets/today": [
      200,
      {
        ...TARGETS,
        status: "adjusted",
        targetKcal: 2950,
        surplusHeld: true,
        weekChange: { fromKcal: 2900, toKcal: 2950, undone: false },
        undoable: true,
        intake: { week: "2026-11-16", answer: null },
        reasons: [{ ruleId: "checkin.intake" }],
      },
    ],
  });
  expect(
    await screen.findByText(/^Forge chỉ nâng tới 2.950 kcal: số cân cho thấy/),
  ).toBeInTheDocument();
  expect(checkin().textContent).not.toContain("Forge giữ 2.950 kcal");
});

it("lists stalled main lifts with what the next session does", async () => {
  openWeek({
    "/api/week": [
      200,
      {
        ...WEEK,
        stalls: [
          {
            itemKey: "upper_a:0",
            exerciseId: "barbell-bench-press",
            nameVi: "Đẩy ngực ngang",
            action: "reduce",
            reason: { ruleId: "stall.detected", params: { step: "reduce" } },
          },
          {
            itemKey: "lower_a:0",
            exerciseId: "back-squat",
            nameVi: "Squat",
            action: "keep",
            reason: { ruleId: "progress.cut_expectation" },
          },
        ],
      },
    ],
  });
  const section = await screen.findByRole("region", { name: "Bài chính đang chững" });
  expect(
    within(section).getByText("Đẩy ngực ngang: đang chững, buổi tới giảm tạ 10% rồi tập lên lại."),
  ).toBeInTheDocument();
  expect(
    within(section).getByText("Squat: đi ngang khi đang giảm cân, Forge giữ mức tạ."),
  ).toBeInTheDocument();
  fireEvent.click(within(section).getByRole("button", { name: "Tìm hiểu thêm về bài bị chững" }));
  const dialog = await screen.findByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(within(dialog).getAllByRole("heading", { level: 3 })).toHaveLength(2);
});

it("shows the learned maintenance once Forge has an estimate", async () => {
  openWeek();
  expect(
    await screen.findByText("Lượng calo giữ cân (Forge tính từ số cân của bạn): 2.700 kcal."),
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
  expect(await screen.findByText("Đã tập thứ Hai · 58 phút")).toBeInTheDocument();
  const paths = calledPaths(fetchMock);
  expect(paths.indexOf("/api/sync")).toBeGreaterThanOrEqual(0);
  expect(paths.indexOf("/api/sync")).toBeLessThan(paths.indexOf("/api/week"));
});

it("hides calorie numbers in the check-in block", async () => {
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  openWeek({
    "/api/targets/today": [200, { ...TARGETS, intake: { week: "2026-11-16", answer: null } }],
  });
  await screen.findByRole("button", { name: "Hoàn tác" });
  expect(checkin().textContent).toContain("Chỉ tiêu calo tuần này");
  expect(checkin().textContent).not.toMatch(/\d/);
  expect(screen.getByRole("button", { name: "Hiện số" })).toBeInTheDocument();
});

it("hides a gainer's calorie numbers in the surplus-held check-in too", async () => {
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  openWeek({
    "/api/profile": [200, { profile: { sex: "male", goal: "gain" } }],
    "/api/targets/today": [
      200,
      {
        ...TARGETS,
        status: "on_track",
        targetKcal: 2950,
        surplusHeld: true,
        weekChange: null,
        undoable: false,
        intake: { week: "2026-11-16", answer: null },
      },
    ],
  });
  await screen.findByText(/^Forge giữ ••• kcal/);
  // Only the fixed rule number "10%" is left, as cards may keep fixed numbers (plan line 1798).
  expect(checkin().textContent?.replaceAll("10%", "")).not.toMatch(/\d/);
});

const AI_NOTE = {
  text: "Chỉ tiêu đổi từ 2360 thành 2240 kcal.",
  by: "ai",
  reasons: [{ ruleId: "checkin.ai_comment" }],
};
const note = () => screen.getByRole("region", { name: "Nhận xét tuần" });
const ASKED = { ...TARGETS, intake: { week: "2026-11-16", answer: null } };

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
    expect(await screen.findByText(NOTE_FALLBACK)).toBeInTheDocument();
    expect(note().textContent).not.toContain(NOTE_HIDDEN);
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
    "/api/intake": [200, { ...ASKED, intake: { week: "2026-11-16", answer: "about" } }],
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
