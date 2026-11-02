import { explain } from "@forge/content";
import { localDate, type ProgressView, type WeighIn } from "@forge/engine";
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { chartPoints } from "../src/components/LineChart.tsx";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { HIDE_NUMBERS_KEY } from "../src/lib/hideNumbers.ts";
import { mockFetch, renderAt } from "./utils.tsx";

/** The average weight line, whose figure sits in its own coloured span. */
const averageLine = (text: string) => (_: string, el: Element | null) =>
  el?.tagName === "SPAN" && el.textContent === text;

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };

// One weigh-in a day from 2026-10-01, sliding down 0.1 kg a day.
const weighIns = (n: number): WeighIn[] =>
  Array.from({ length: n }, (_, i) => ({
    day: `2026-10-${String(i + 1).padStart(2, "0")}`,
    kg: Math.round((80 - i * 0.1) * 10) / 10,
    status: "ok",
  }));

const EMPTY: ProgressView = {
  weighIns: [],
  trend: [],
  rateKgPerWeek: null,
  projection: null,
  projectionHeld: null,
  body: { bmi: 24.2, bmiBand: "over", heightCm: 175, whtr: null, waistCm: null, waistDay: null },
  waist: [],
  lifts: [],
  foodDays: [],
  sleep: [],
  weekCheck: {
    flaggedDays: 0,
    steps: { avg: null, prevAvg: null, diffKcal: null },
    foodDaysLogged: 0,
    kcal: { mark: "unknown", avg: null, target: null },
    protein: { mark: "unknown", avg: null, target: null },
    sessions: { mark: "low", done: 0, planned: 4 },
    sleep: { mark: "unknown", nights: 0, avgMinutes: null },
  },
  verdict: {
    kind: "unclear",
    weightChange: null,
    expectedChange: -1.6,
    waistChange: null,
    sitesUp: [],
    liftsUp: [],
    liftsDown: [],
  },
  level: "intermediate",
  goal: "lose",
  ratePctPerWeek: 0.5,
  reasons: [],
};

const FULL: ProgressView = {
  ...EMPTY,
  weighIns: [...weighIns(20), { day: "2026-10-21", kg: 90, status: "excluded" }],
  trend: Array.from({ length: 18 }, (_, i) => ({
    day: `2026-10-${String(i + 3).padStart(2, "0")}`,
    kg: 79.9 - i * 0.07,
  })),
  rateKgPerWeek: -0.47,
  projection: [
    { weeks: 4, low: 75.6, mid: 77.8, high: 80 },
    { weeks: 8, low: 74.3, mid: 76.6, high: 78.9 },
    { weeks: 12, low: 72.9, mid: 75.4, high: 77.9 },
  ],
  body: {
    bmi: 26.1,
    bmiBand: "obese",
    heightCm: 175,
    whtr: 0.5,
    waistCm: 86,
    waistDay: "2026-10-20",
  },
  lifts: [
    {
      exerciseId: "bench_press",
      nameVi: "Đẩy ngực ngang",
      points: [
        { day: "2026-10-13", e1rm: 78.7 },
        { day: "2026-10-20", e1rm: 80 },
      ],
      next: { loadKg: 62.5, reps: [6, 10], reasons: [{ ruleId: "progression.double" }] },
      reason: { ruleId: "progress.e1rm_trend", params: { exercise: "Đẩy ngực ngang", e1rm: 80 } },
    },
  ],
  reasons: [
    { ruleId: "weight.trend", params: { trendKg: 78.7, direction: "giảm", rateKg: 0.47 } },
    { ruleId: "progress.weight_band", params: { weeks: 8, low: 74.3, high: 78.9 } },
    { ruleId: "body.measures", params: { bmi: 26.1, whtr: 0.5 } },
    { ruleId: "body.waist", params: { cm: 86 } },
    { ruleId: "progress.strength_range", params: { level: "intermediate", range: "1–4%" } },
    { ruleId: "progress.cut_expectation", params: { rate: 0.5 } },
  ],
};

function openProgress(view: ProgressView | [number, unknown] = FULL) {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: { sex: "male" } }],
    "/api/progress": Array.isArray(view) ? view : [200, view],
  });
  renderAt("/tien-do");
  return fetchMock;
}

const region = (name: string) => screen.getByRole("region", { name });
const sheetTitles = async () => {
  const sheet = await screen.findByRole("dialog", { name: "Tìm hiểu thêm" });
  return within(sheet)
    .getAllByRole("heading", { level: 3 })
    .map((h) => h.textContent);
};

it("maps points into the padded box", () => {
  expect(
    chartPoints(
      [
        { x: 0, y: 80 },
        { x: 10, y: 79 },
      ],
      { width: 320, height: 160, pad: 8 },
      { x: [0, 10], y: [79, 80] },
    ),
  ).toBe("8,8 312,152");
});

it("centres a single point instead of dividing by zero", () => {
  expect(
    chartPoints([{ x: 0, y: 80 }], { width: 320, height: 160, pad: 8 }, { x: [0, 0], y: [80, 80] }),
  ).toBe("160,80");
});

it("draws the weight trend with a projection band and no date promise", async () => {
  openProgress();
  expect(await screen.findByRole("heading", { name: "Tiến độ" })).toBeInTheDocument();
  const chart = await screen.findByRole("img", { name: "Biểu đồ cân nặng 12 tuần" });
  expect(chart.querySelector("polyline")).not.toBeNull();
  // 3 projection points plus the last trend point, each with a high and a low corner.
  const corners = chart.querySelector("polygon")?.getAttribute("points")?.split(" ") ?? [];
  expect(corners).toHaveLength(8);
  // The band opens on the trend line's last vertex, so the two touch.
  expect(chart.querySelector("polyline")?.getAttribute("points")?.split(" ").at(-1)).toBe(
    corners[0],
  );
  expect(chart.querySelectorAll("circle")).toHaveLength(21);
  expect(chart.innerHTML).not.toContain("NaN");
  const weight = region("Cân nặng");
  // The number last typed leads, even one left out of the average (90 kg on 21/10).
  expect(within(weight).getByText("Lần cân gần nhất · 21/10")).toBeInTheDocument();
  expect(within(weight).getByText("90", { selector: ".t-metric-xl" })).toBeInTheDocument();
  expect(within(weight).getByText("Chưa tính vào trung bình.")).toBeInTheDocument();
  expect(within(weight).getByText(averageLine("Cân nặng trung bình 78,7 kg"))).toBeInTheDocument();
  expect(within(weight).getByText("đang giảm 0,47 kg mỗi tuần")).toBeInTheDocument();
  expect(
    within(weight).getByText(
      "Số bên phải: kg · Chấm: từng lần cân · Đường: cân nặng trung bình · Vùng mờ: nơi cân nặng có thể tới sau 8 tuần",
    ),
  ).toBeInTheDocument();
  expect(
    within(weight).getByText(
      "Nếu bám chỉ tiêu, sau 8 tuần cân nặng trung bình có thể ở khoảng 74,3–78,9 kg.",
    ),
  ).toBeInTheDocument();
  expect(document.body.textContent).not.toMatch(/vào ngày/);
  fireEvent.click(
    within(weight).getByRole("button", { name: "Tìm hiểu thêm về cân nặng trung bình" }),
  );
  expect(await sheetTitles()).toEqual([
    explain({ ruleId: "weight.trend" }).titleVi,
    explain({ ruleId: "progress.weight_band" }).titleVi,
  ]);
  // The plain answer comes first, on its own line; the owner's numbers follow.
  const sheet = within(screen.getByRole("dialog", { name: "Tìm hiểu thêm" }));
  const lead = sheet.getByText(/^Cân nặng trung bình gộp nhiều lần cân lại/);
  expect(lead.tagName).toBe("P");
  expect(lead.textContent).not.toContain("78,7");
  expect(sheet.getByText(/Cân nặng trung bình của bạn hiện là 78,7 kg\./)).toBeInTheDocument();
});

it("says the average is flat and why there is no 8-week guess, in plain words", async () => {
  openProgress({ ...FULL, rateKgPerWeek: 0, projection: null });
  expect(await screen.findByText(averageLine("Cân nặng trung bình 78,7 kg"))).toBeInTheDocument();
  expect(screen.getByText("gần như không đổi")).toBeInTheDocument();
  expect(
    screen.getByText(
      "Chưa đoán được cân nặng 8 tuần tới. Forge cần bạn cân đều khoảng 3 tuần để biết mỗi ngày bạn đốt bao nhiêu calo.",
    ),
  ).toBeInTheDocument();
  const chart = screen.getByRole("img", { name: "Biểu đồ cân nặng 12 tuần" });
  expect(chart.querySelector("polygon")).toBeNull();
  expect(
    screen.getByText("Số bên phải: kg · Chấm: từng lần cân · Đường: cân nặng trung bình"),
  ).toBeInTheDocument();
});

it("names the hold when the health questions or a review keep the guess away", async () => {
  for (const [held, text] of [
    [
      "screening",
      "Chưa đoán được cân nặng 8 tuần tới. Theo câu hỏi sức khỏe lúc đầu, chỉ tiêu đang giữ ở mức ăn đủ để giữ cân.",
    ],
    [
      "recheck",
      "Chưa đoán được cân nặng 8 tuần tới. Forge đang chờ bạn xem lại cách ăn và cách cân ở tab Tuần.",
    ],
  ] as const) {
    openProgress({ ...FULL, projection: null, projectionHeld: held });
    expect(await screen.findByText(text)).toBeInTheDocument();
    cleanup();
  }
});

it("starts the chart where a confirmed jump restarts the average", async () => {
  const trend = [
    { day: "2026-10-03", kg: 70 },
    { day: "2026-10-04", kg: 69.9 },
    { day: "2026-10-05", kg: 69.9 },
    { day: "2026-10-07", kg: 56, restart: true as const },
    { day: "2026-10-08", kg: 56.02 },
  ];
  openProgress({ ...FULL, trend, projection: null });
  const chart = await screen.findByRole("img", { name: "Biểu đồ cân nặng 12 tuần" });
  // The weeks before the jump are another regime: no line for them, and no 70 kg on the axis.
  expect(chart.querySelectorAll("polyline")).toHaveLength(1);
  expect(screen.getByText(averageLine("Cân nặng trung bình 56 kg"))).toBeInTheDocument();
  // The new stretch shows even as a single point: a ringed marker, labelled.
  expect(chart.querySelectorAll("[data-restart]")).toHaveLength(1);
  expect(within(chart).getByText("Tính lại từ 56 kg")).toBeInTheDocument();
});

it("draws a lone restart point as a marker, with dates under the chart", async () => {
  const trend = [
    { day: "2026-10-03", kg: 70 },
    { day: "2026-10-04", kg: 69.9 },
    { day: "2026-10-07", kg: 56, restart: true as const },
  ];
  openProgress({
    ...FULL,
    trend,
    weighIns: [
      ...weighIns(4).map((w) => ({ ...w, kg: 70 })),
      { day: "2026-10-07", kg: 56, status: "ok" },
    ],
    projection: null,
  });
  const chart = await screen.findByRole("img", { name: "Biểu đồ cân nặng 12 tuần" });
  expect(chart.querySelectorAll("polyline")).toHaveLength(1);
  expect(chart.querySelector("[data-restart]")).not.toBeNull();
  // A lone 56 kg still gets a readable axis: round kg gridlines around it, not a 0-wide one.
  expect(chart.querySelectorAll("line[stroke-dasharray]").length).toBeGreaterThanOrEqual(3);
  expect(within(chart).getByText("55")).toBeInTheDocument();
  expect(within(chart).getByText("57")).toBeInTheDocument();
  // A real time axis: at least four weekly dates, not one date under one dot.
  const texts = [...chart.querySelectorAll("text")].map((t) => t.textContent);
  expect(texts.filter((t) => /^\d\d\/\d\d$/.test(t ?? "")).length).toBeGreaterThanOrEqual(4);
});

it("shows the average without a rate while the 14-day rate is unknown", async () => {
  openProgress({ ...FULL, rateKgPerWeek: null });
  expect(await screen.findByText(averageLine("Cân nặng trung bình 78,7 kg"))).toBeInTheDocument();
  expect(within(region("Cân nặng")).queryByText(/mỗi tuần|không đổi/)).toBeNull();
});

it("asks for three weigh-ins before showing a trend", async () => {
  openProgress({ ...EMPTY, weighIns: weighIns(2) });
  expect(await screen.findByText("Cần 3 lần cân để có cân nặng trung bình.")).toBeInTheDocument();
  // The number typed still leads.
  expect(screen.getByText("79,9")).toBeInTheDocument();
  expect(screen.queryByRole("img", { name: "Biểu đồ cân nặng 12 tuần" })).not.toBeInTheDocument();
});

it("renders an empty progress without crashing", async () => {
  openProgress(EMPTY);
  expect(await screen.findByText("Cần 3 lần cân để có cân nặng trung bình.")).toBeInTheDocument();
  expect(
    screen.getByText("Tập vài buổi có bài chính để thấy sức mạnh tăng thế nào."),
  ).toBeInTheDocument();
  expect(screen.getByText("24,2")).toBeInTheDocument();
  expect(screen.getByText("thừa cân")).toBeInTheDocument();
  expect(screen.getByText("Đo vòng eo để xem tỉ lệ eo/chiều cao.")).toBeInTheDocument();
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Hôm nay" })).toHaveAttribute("href", "/");
});

it("shows BMI with the Vietnamese band and WHtR", async () => {
  openProgress();
  const body = await screen.findByRole("region", { name: "Chỉ số cơ thể" });
  // Each value with its level in words beside the scale: colour never says it alone.
  expect(within(body).getByText("BMI")).toBeInTheDocument();
  expect(within(body).getByText("26,1")).toBeInTheDocument();
  expect(within(body).getByText("béo phì")).toBeInTheDocument();
  expect(within(body).getByText("Eo/chiều cao")).toBeInTheDocument();
  // The value 0,5 and the 0,5 cut-off under its bar.
  expect(within(body).getAllByText("0,5")).toHaveLength(2);
  expect(within(body).getByText("nên dưới 0,5")).toBeInTheDocument();
  expect(within(body).getByText("Vòng eo 86 cm (đo ngày 20/10)")).toBeInTheDocument();
  // Each zone has its own Health-style colour, its cut-offs under the bar.
  for (const zone of [
    "bg-zone-low",
    "bg-zone-lowish",
    "bg-zone-ok",
    "bg-zone-watch",
    "bg-zone-high",
  ])
    expect(body.innerHTML).toContain(zone);
  // The gauges' own labels: the BMI chart under them has its own axis numbers.
  for (const cut of ["18,5", "20", "23", "25", "0,6"])
    expect(within(body).getByText(cut, { ignore: "svg text, script, style" })).toBeInTheDocument();
  fireEvent.click(within(body).getByRole("button", { name: "Tìm hiểu thêm về BMI và vòng eo" }));
  expect(await sheetTitles()).toEqual([
    explain({ ruleId: "body.measures" }).titleVi,
    explain({ ruleId: "body.waist" }).titleVi,
  ]);
});

it("LOW-BMI: calls BMI 18,9 low, never underweight", async () => {
  openProgress({ ...FULL, body: { ...FULL.body, bmi: 18.9, bmiBand: "low" } });
  const body = await screen.findByRole("region", { name: "Chỉ số cơ thể" });
  expect(within(body).getByText("18,9")).toBeInTheDocument();
  expect(within(body).getByText("thấp")).toBeInTheDocument();
  expect(body.textContent).not.toMatch(/thiếu cân|gầy/u);
});

it("lists a lift's strength in plain words, next target and the expected range", async () => {
  openProgress();
  const strength = await screen.findByRole("region", { name: "Sức mạnh" });
  expect(within(strength).getByRole("heading", { name: "Đẩy ngực ngang" })).toBeInTheDocument();
  expect(within(strength).getByText("80")).toBeInTheDocument();
  expect(within(strength).getByText("Sức nâng tối đa (ước tính)")).toBeInTheDocument();
  expect(within(strength).getByText("Buổi tới: 62,5 kg × 6–10 lần")).toBeInTheDocument();
  expect(
    within(strength).getByText(
      "Với trình độ của bạn, sức nâng thường tăng khoảng 1–4% mỗi 4 tuần nếu tập đều. Mỗi người một khác. Khi đang giảm cân, giữ được mức tạ đã là tốt.",
    ),
  ).toBeInTheDocument();
  const chart = within(strength).getByRole("img");
  expect(chart).toHaveAccessibleName("Sức nâng tối đa (ước tính) của Đẩy ngực ngang");
  expect(chart.innerHTML).not.toContain("NaN");
  // UX-2: the scale is labelled; UX-1: the points are drawn as dots too
  expect(chart.textContent).toBe("78,7 kg80 kg");
  expect(chart.querySelectorAll("circle")).toHaveLength(2);
  fireEvent.click(
    within(strength).getByRole("button", { name: "Cách Forge tính tạ bài Đẩy ngực ngang" }),
  );
  expect(await sheetTitles()).toEqual([
    explain({ ruleId: "progression.double" }).titleVi,
    explain({ ruleId: "progress.e1rm_trend" }).titleVi,
  ]);
});

it("does not draw an empty chart for a lift with one session (UX-1)", async () => {
  openProgress({
    ...FULL,
    lifts: [{ ...FULL.lifts[0]!, points: [{ day: "2026-10-20", e1rm: 80 }] }],
  });
  const strength = await screen.findByRole("region", { name: "Sức mạnh" });
  expect(within(strength).getByText("80")).toBeInTheDocument();
  // No chart yet: the session so far as a dot, and how many more it needs.
  expect(within(strength).queryByRole("img", { name: /^Sức nâng tối đa/ })).toBeNull();
  expect(
    within(strength).getByRole("img", { name: "Đã có 1 buổi, cần 2 buổi để vẽ biểu đồ" }),
  ).toBeInTheDocument();
  expect(within(strength).getByText("Cần thêm 1 buổi để vẽ biểu đồ")).toBeInTheDocument();
});

it("explains the strength range and says when the next load is still to find", async () => {
  openProgress({
    ...FULL,
    goal: "gain",
    level: "advanced",
    lifts: [{ ...FULL.lifts[0]!, next: { loadKg: null, reps: [6, 10], reasons: [] } }],
  });
  const strength = await screen.findByRole("region", { name: "Sức mạnh" });
  expect(within(strength).getByText("Buổi tới: thử tạ để tìm mức hợp")).toBeInTheDocument();
  expect(
    within(strength).getByText(
      "Với trình độ của bạn, sức nâng thường tăng khoảng 0–1,5% mỗi 4 tuần nếu tập đều. Mỗi người một khác.",
    ),
  ).toBeInTheDocument();
  fireEvent.click(within(strength).getByRole("button", { name: "Tìm hiểu thêm về sức mạnh" }));
  expect(await sheetTitles()).toEqual([
    explain({ ruleId: "progress.strength_range" }).titleVi,
    explain({ ruleId: "progress.cut_expectation" }).titleVi,
  ]);
});

it("hides weight and body numbers, including chart labels", async () => {
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  openProgress();
  const strength = await screen.findByRole("region", { name: "Sức mạnh" });
  for (const name of ["Cân nặng", "Chỉ số cơ thể"]) {
    expect(region(name).textContent).not.toMatch(/\d/);
    // No chart at all: its lines and labels would give the numbers away.
    expect(within(region(name)).queryByRole("img")).toBeNull();
  }
  expect(within(region("Cân nặng")).getByText("Đã ẩn số cân nặng.")).toBeInTheDocument();
  expect(within(region("Chỉ số cơ thể")).getByText("Đã ẩn chỉ số cơ thể.")).toBeInTheDocument();
  expect(strength.textContent).toContain("80 kg");
  fireEvent.click(screen.getByRole("button", { name: "Hiện số" }));
  expect(await screen.findByText("26,1")).toBeInTheDocument();
});

it("blames the server, not the network, for a server error", async () => {
  openProgress([500, { error: "http_error" }]);
  expect(
    await screen.findByText("Không tải được tiến độ. Máy chủ đang lỗi, thử lại sau."),
  ).toBeInTheDocument();
  expect(screen.queryByText("Cần mạng để xem tiến độ.")).not.toBeInTheDocument();
});

it("asks for the network when the request cannot reach the server", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: { sex: "male" } }],
  });
  renderAt("/tien-do");
  expect(await screen.findByText("Cần mạng để xem tiến độ.")).toBeInTheDocument();
});

it("shows a month of food as a calendar: rings per day, the picked day's numbers, today never judged", async () => {
  // Mid-month, so every day below is in the month on screen.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-20T05:00:00Z") });
  try {
    const t = { targetKcal: 2580, targetProteinG: 88 };
    openProgress({
      ...EMPTY,
      foodDays: [
        { day: "2026-11-20", kcal: 485, proteinG: 29.4, approx: false, ...t },
        { day: "2026-11-19", kcal: 2600, proteinG: 70, approx: true, ...t },
        { day: "2026-11-18", kcal: null, proteinG: null, approx: false, ...t },
        { day: "2026-11-17", kcal: 2000, proteinG: 90, approx: false, ...t },
        { day: "2026-11-16", kcal: 3000, proteinG: 100, approx: false, ...t },
      ],
    });
    const food = await screen.findByRole("region", { name: "Ăn uống từng ngày" });
    expect(within(food).getByText("Tháng 11, 2026")).toBeInTheDocument();
    // Each day with a target is a button saying what was eaten; today is picked and never judged.
    const day = (name: string) => within(food).getByRole("button", { name });
    expect(day("Hôm nay: 485 / 2.580 kcal, 29 / 88 g đạm")).toHaveAttribute("aria-pressed", "true");
    // 2.600 is within 10 % of 2.580; 70 g is under 90 % of 88 g.
    day("T5 19/11: 2.600 / 2.580 kcal đủ, 70 / 88 g đạm thiếu");
    day("T4 18/11: chưa ghi");
    day("T3 17/11: 2.000 / 2.580 kcal thiếu, 90 / 88 g đạm đủ");
    day("T2 16/11: 3.000 / 2.580 kcal dư, 100 / 88 g đạm đủ");
    // A day before Forge had targets is no button.
    expect(within(food).queryByRole("button", { name: /15\/11/ })).toBeNull();
    // A tap shows that day's numbers under the grid.
    fireEvent.click(day("T2 16/11: 3.000 / 2.580 kcal dư, 100 / 88 g đạm đủ"));
    expect(day("T2 16/11: 3.000 / 2.580 kcal dư, 100 / 88 g đạm đủ")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(within(food).getByText("dư")).toBeInTheDocument();
    // Averages leave out today and the unlogged day: (2600 + 2000 + 3000) / 3, (70 + 90 + 100) / 3.
    expect(
      within(food).getByText(
        "Trung bình 3 ngày đã ghi (không tính hôm nay): 2.533 kcal và 87 g đạm mỗi ngày.",
      ),
    ).toBeInTheDocument();
    expect(within(food).getByText(/Có món là số ước lượng\./)).toBeInTheDocument();
    // No month after this one; the one before is a tap away.
    expect(within(food).getByRole("button", { name: "Tháng sau" })).toBeDisabled();
    fireEvent.click(within(food).getByRole("button", { name: "Tháng trước" }));
    expect(await within(food).findByText("Tháng 10, 2026")).toBeInTheDocument();
  } finally {
    vi.useRealTimers();
  }
});

it("asks for food logs when no day has any", async () => {
  const today = localDate(new Date());
  openProgress({
    ...EMPTY,
    foodDays: [
      {
        day: today,
        kcal: null,
        proteinG: null,
        approx: false,
        targetKcal: 2580,
        targetProteinG: 88,
      },
    ],
  });
  const food = await screen.findByRole("region", { name: "Ăn uống từng ngày" });
  expect(
    within(food).getByText("Ghi món ăn ở Hôm nay để thấy mỗi ngày bạn ăn bao nhiêu."),
  ).toBeInTheDocument();
});

it("names last week's likely reasons from the logs, and asks for logs it lacks", async () => {
  openProgress({
    ...EMPTY,
    weekCheck: {
      flaggedDays: 0,
      steps: { avg: 4000, prevAvg: 9000, diffKcal: -100 },
      foodDaysLogged: 5,
      kcal: { mark: "low", avg: 2100, target: 2580 },
      protein: { mark: "ok", avg: 90, target: 88 },
      sessions: { mark: "ok", done: 4, planned: 4 },
      sleep: { mark: "low", nights: 6, avgMinutes: 365 },
    },
  });
  const week = await screen.findByRole("region", { name: "Tuần qua" });
  expect(
    within(week).getByText("Trung bình 2.100 / 2.580 kcal mỗi ngày (5/7 ngày có ghi): thiếu."),
  ).toBeInTheDocument();
  expect(
    within(week).getByText("Trung bình 6 giờ 05 mỗi đêm (6/7 đêm có ghi): thiếu."),
  ).toBeInTheDocument();
  expect(
    within(week).getByText(
      "Nếu cân nặng hay sức nâng chưa đi đúng hướng, lý do có thể là: ăn thiếu calo (hoặc ghi thiếu món), ngủ dưới 7 tiếng, đi lại ít hơn tuần trước (khoảng 100 kcal mỗi ngày).",
    ),
  ).toBeInTheDocument();
  cleanup();
  openProgress(EMPTY);
  const empty = await screen.findByRole("region", { name: "Tuần qua" });
  expect(
    within(empty).getByText("Mới ghi món 0/7 ngày. Cần ít nhất 4 ngày để biết."),
  ).toBeInTheDocument();
  expect(
    within(empty).getByText(/lý do có thể là: tập ít buổi hơn kế hoạch\./),
  ).toBeInTheDocument();
});

it("puts the week's direction, what it rests on and one thing to do at the top", async () => {
  const fatGain: ProgressView = {
    ...EMPTY,
    goal: "gain",
    ratePctPerWeek: 0.5,
    verdict: {
      kind: "fat_gain",
      weightChange: 1.2,
      expectedChange: 1.1,
      waistChange: 3,
      sitesUp: [],
      liftsUp: [],
      liftsDown: [],
    },
  };
  openProgress(fatGain);
  const week = await screen.findByRole("region", { name: "Tuần của bạn" });
  expect(within(week).getByText("Đang lên cân nhưng phần lớn là mỡ.")).toBeInTheDocument();
  expect(
    within(week).getByText("Cân nặng trung bình +1,2 kg (mục tiêu khoảng +1,1 kg)."),
  ).toBeInTheDocument();
  expect(within(week).getByText("Vòng eo +3 cm.")).toBeInTheDocument();
  expect(
    within(week).getByText("Giảm tốc độ tăng cân xuống 0,25%/tuần để lên ít mỡ hơn."),
  ).toBeInTheDocument();
  expect(within(week).getByRole("button", { name: "Đổi mục tiêu" })).toBeInTheDocument();
});

it("asks for the tape when weight goes up and nothing says what", async () => {
  openProgress({
    ...EMPTY,
    goal: "gain",
    verdict: {
      kind: "gain_unknown",
      weightChange: 0.6,
      expectedChange: 0.6,
      waistChange: null,
      sitesUp: [],
      liftsUp: [],
      liftsDown: [],
    },
    weekCheck: { ...EMPTY.weekCheck, sessions: { mark: "ok", done: 4, planned: 4 } },
  });
  const week = await screen.findByRole("region", { name: "Tuần của bạn" });
  expect(
    within(week).getByText("Đo vòng eo và bắp tay mỗi tuần để Forge biết bạn lên cơ hay lên mỡ."),
  ).toBeInTheDocument();
  expect(within(week).getByRole("button", { name: "Nhập số đo" })).toBeInTheDocument();
});

it("asks for steady weigh-ins before it can say where the body is going", async () => {
  openProgress({
    ...EMPTY,
    weekCheck: { ...EMPTY.weekCheck, sessions: { mark: "ok", done: 4, planned: 4 } },
  });
  const week = await screen.findByRole("region", { name: "Tuần của bạn" });
  expect(within(week).getByText("Cần thêm vài tuần cân để Forge đánh giá.")).toBeInTheDocument();
  expect(within(week).getByText(/^Cân mỗi sáng trước khi ăn\./)).toBeInTheDocument();
});
