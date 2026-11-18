import { exerciseById, explain, explainTopic } from "@forge/content";
import {
  addDays,
  type BodyVerdict,
  type CheckinStatus,
  ddmm,
  localDate,
  type ProgressView,
  type WeekCheck,
  type WeighIn,
} from "@forge/engine";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { axisTicks, chartPoints, dayTicks, LineChart } from "../src/components/LineChart.tsx";
import { headline, nextAction } from "../src/components/WeekSummary.tsx";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { HIDE_NUMBERS_KEY } from "../src/lib/hideNumbers.ts";
import { setLangForTest, t } from "../src/lib/i18n.ts";
import { mockFetch, renderAt } from "./utils.tsx";

/** The average weight line, whose figure sits in its own coloured span. */
const averageLine = (text: string) => (_: string, el: Element | null) =>
  el?.tagName === "SPAN" && el.textContent === text;
/** A whole `tag` whose text, split over coloured spans, reads `text`. */
const whole = (tag: string, text: string) => (_: string, el: Element | null) =>
  el?.tagName === tag && el.textContent === text;
/** The words of a chart: every SVG text but the weekly dates. */
const chartWords = (chart: Element) =>
  [...chart.querySelectorAll("text")]
    .map((t) => t.textContent ?? "")
    .filter((t) => !/^\d\d\/\d\d$/.test(t))
    .sort();
/** Where a chart's dates sit, left to right. */
const dateXs = (chart: Element) =>
  [...chart.querySelectorAll("text")]
    .filter((t) => /^\d\d\/\d\d$/.test(t.textContent ?? ""))
    .map((t) => Number(t.getAttribute("x")));
/** A chart's vertical gridlines: the dashed ones are horizontal. */
const verticals = (chart: Element) =>
  [...chart.querySelectorAll("line:not([stroke-dasharray])")].map((l) => l.getAttribute("x1"));
/** Lays a chart out 320 px wide, one px a unit, and touches it `at` that many px from its left. */
const touch = (chart: Element, at: number) => {
  chart.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 320, height: 178, right: 320, bottom: 178 }) as DOMRect;
  fireEvent.pointerDown(chart, { clientX: at, buttons: 1 });
  return chart.querySelector("[data-readout] text")?.textContent;
};
/** BMI on a 175 cm owner: kg = BMI × 1,75². */
const kgAt = (bmi: number) => Math.round(bmi * 1.75 ** 2 * 100) / 100;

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
  analysis: null,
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
  // The last trend point, 78,71 kg on 175 cm, as the API cuts it.
  body: {
    bmi: 25.7,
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
    { ruleId: "body.measures", params: { bmi: 25.7, whtr: 0.5 } },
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

it("shows the newest InBody weight beside the scale's unless it is that weigh-in", async () => {
  const scan = { measuredAt: "2026-11-03T13:19:00.000Z", weightKg: 56.1 };
  const open = (kg: number) => {
    localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
    localStorage.setItem("forge.hasProfile.u1", "1");
    const fetchMock = mockFetch({
      "/api/me": [200, { user: OWNER }],
      "/api/profile": [200, { profile: { sex: "male" } }],
      "/api/progress": [200, { ...EMPTY, weighIns: [{ day: "2026-11-03", kg, status: "ok" }] }],
      "/api/inbody": [200, { scans: [scan], advice: null }],
    });
    renderAt("/tien-do");
    return fetchMock;
  };
  open(56.3);
  expect(
    await screen.findByText(
      "InBody 03/11 lúc 20:19: 56,1 kg, máy và giờ đo khác nên không tính vào trung bình.",
    ),
  ).toBeInTheDocument();
  cleanup();
  // The scan of that day became its weigh-in: nothing to add.
  const fetchMock = open(56.1);
  await screen.findByText("Cần 3 lần cân để có cân nặng trung bình.");
  await waitFor(() =>
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith("/api/inbody"))).toBe(true),
  );
  await new Promise((r) => setTimeout(r, 100));
  expect(screen.queryByText(/^InBody 03\/11/)).not.toBeInTheDocument();
});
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
      "Chấm: từng lần cân · Đường: cân nặng trung bình · Vùng mờ: khoảng có thể tới sau 8 tuần",
    ),
  ).toBeInTheDocument();
  expect(
    within(weight).getByText(
      "Bám chỉ tiêu thì sau 8 tuần, cân nặng trung bình có thể ở khoảng 74,3–78,9 kg.",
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
    screen.getByText("Cân đều khoảng 3 tuần để Forge đoán được cân nặng 8 tuần tới."),
  ).toBeInTheDocument();
  const chart = screen.getByRole("img", { name: "Biểu đồ cân nặng 12 tuần" });
  expect(chart.querySelector("polygon")).toBeNull();
  expect(screen.getByText("Chấm: từng lần cân · Đường: cân nặng trung bình")).toBeInTheDocument();
});

it("names the hold when the health questions or a review keep the guess away", async () => {
  for (const [held, text] of [
    [
      "screening",
      "Chưa đoán được cân nặng 8 tuần tới: khi bạn mang thai hoặc cho con bú, Forge không đặt chỉ tiêu calo.",
    ],
    [
      "recheck",
      "Chưa đoán được cân nặng 8 tuần tới: Forge chờ bạn xem lại cách ăn và cách cân ở tab Tuần.",
    ],
    [
      "intake",
      "Chưa đoán được cân nặng 8 tuần tới: những tuần bạn báo ăn lệch chỉ tiêu không được dùng để tính.",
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

it("cuts the weight and the BMI line at a gap in weigh-ins, with no restart marker", async () => {
  // Three mornings, then three weeks without the scale: the first point after it says gap.
  const trend = [
    { day: "2026-10-03", kg: 70 },
    { day: "2026-10-04", kg: 69.9 },
    { day: "2026-10-05", kg: 69.8 },
    { day: "2026-10-27", kg: 69.5, gap: true as const },
    { day: "2026-10-28", kg: 69.4 },
  ];
  openProgress({ ...FULL, trend, projection: null });
  const chart = await screen.findByRole("img", { name: "Biểu đồ cân nặng 12 tuần" });
  // Lines, not circles: the weigh-in dots are circles too.
  expect(chart.querySelectorAll("polyline")).toHaveLength(2);
  expect(chart.querySelector("[data-restart]")).toBeNull();
  const body = screen.getByRole("region", { name: "Chỉ số cơ thể" });
  expect(body.querySelectorAll("polyline")).toHaveLength(2);
});

it("cuts the weight line at a gap in weigh-ins, with no restart marker", () => {
  // Three days, then a month without the scale: the first point after it says gap.
  const draw = (line: Array<{ x: number; y: number; gap?: boolean }>) =>
    within(
      render(
        <LineChart
          label="Cân nặng"
          line={line}
          restartLabel="Tính lại từ 80,8 kg"
          yAxis={{ minSpan: 2, format: String }}
        />,
      ).container,
    ).getByRole("img", { name: "Cân nặng" });
  const before = [
    { x: 0, y: 80 },
    { x: 1, y: 79.9 },
    { x: 2, y: 79.9 },
  ];
  const chart = draw([...before, { x: 35, y: 80.8, gap: true }, { x: 36, y: 80.9 }]);
  expect(chart.querySelectorAll("polyline")).toHaveLength(2);
  expect(chart.querySelector("circle")).toBeNull();
  expect(chart.textContent).not.toContain("Tính lại");
  // Back for one weigh-in only: its average is a plain dot, not a line of one point.
  const lone = draw([...before, { x: 35, y: 80.8, gap: true }]);
  expect(lone.querySelectorAll("polyline")).toHaveLength(1);
  expect(lone.querySelectorAll("circle")).toHaveLength(1);
  expect(lone.querySelector("[data-restart]")).toBeNull();
});

it("draws the stretch after a restart from its marker, with dates under the chart", async () => {
  const trend = [
    { day: "2026-10-03", kg: 70 },
    { day: "2026-10-04", kg: 69.9 },
    { day: "2026-10-07", kg: 56, restart: true as const },
    { day: "2026-10-08", kg: 56 },
    { day: "2026-10-09", kg: 56 },
  ];
  const after = ["07", "08", "09"].map(
    (d): WeighIn => ({ day: `2026-10-${d}`, kg: 56, status: "ok" }),
  );
  openProgress({
    ...FULL,
    trend,
    weighIns: [...weighIns(4).map((w) => ({ ...w, kg: 70 })), ...after],
    projection: null,
  });
  const chart = await screen.findByRole("img", { name: "Biểu đồ cân nặng 12 tuần" });
  expect(chart.querySelectorAll("polyline")).toHaveLength(1);
  expect(chart.querySelector("[data-restart]")).not.toBeNull();
  // A flat 56 kg still gets a readable axis: round kg gridlines around it, not a 0-wide one.
  expect(chart.querySelectorAll("line[stroke-dasharray]").length).toBeGreaterThanOrEqual(3);
  expect(within(chart).getByText("55")).toBeInTheDocument();
  expect(within(chart).getByText("57")).toBeInTheDocument();
  // A real time axis: four dates, never more (more read as a ruler), not one date under one dot.
  const texts = [...chart.querySelectorAll("text")].map((t) => t.textContent);
  expect(texts.filter((t) => /^\d\d\/\d\d$/.test(t ?? ""))).toHaveLength(4);
  // The line's last point says its value.
  expect(chart.querySelector("[data-end-label]")?.textContent).toBe("56 kg");
});

it("draws no chart for one weigh-in after a restart: the figure and the note say it", async () => {
  openProgress({
    ...FULL,
    trend: [
      { day: "2026-10-03", kg: 70 },
      { day: "2026-10-07", kg: 56, restart: true as const },
    ],
    weighIns: [
      ...weighIns(4).map((w) => ({ ...w, kg: 70 })),
      { day: "2026-10-07", kg: 56, status: "ok" },
    ],
    projection: null,
  });
  const weight = await screen.findByRole("region", { name: "Cân nặng" });
  expect(await within(weight).findByText(averageLine("Cân nặng trung bình 56 kg"))).toBeVisible();
  expect(within(weight).queryByRole("img")).toBeNull();
  expect(weight.querySelector("svg[role=img]")).toBeNull();
});

it("shows the average without a rate while the 14-day rate is unknown", async () => {
  openProgress({ ...FULL, rateKgPerWeek: null });
  expect(await screen.findByText(averageLine("Cân nặng trung bình 78,7 kg"))).toBeInTheDocument();
  expect(within(region("Cân nặng")).queryByText(/mỗi tuần|không đổi/)).toBeNull();
});

it("reads a weigh-in where a finger lands on the weight chart, as in Health", async () => {
  // Three weigh-ins: the fewest a chart is drawn for.
  openProgress({ ...EMPTY, weighIns: weighIns(3) });
  const chart = await screen.findByRole("img", { name: "Biểu đồ cân nặng 12 tuần" });
  // jsdom lays nothing out: the chart is 320 units drawn 320 px wide.
  chart.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 320, height: 178, right: 320, bottom: 178 }) as DOMRect;
  fireEvent.pointerDown(chart, { clientX: 0, buttons: 1 });
  const readout = () => chart.querySelector("[data-readout] text")?.textContent;
  expect(readout()).toBe("01/10 · 80 kg");
  fireEvent.pointerMove(chart, { clientX: 320, buttons: 1 });
  expect(readout()).toBe("03/10 · 79,8 kg");
  fireEvent.pointerLeave(chart);
  expect(chart.querySelector("[data-readout]")).toBeNull();
});

it("never dates a day after today unless a projection band reaches it", () => {
  const labels = (ticks: Array<{ label: string }>) => ticks.map((t) => t.label);
  // The owner on 04/11: 03/11 and 04/11 centred on a week's axis that runs on to 07/11.
  const week = axisTicks({ origin: "2026-10-31", end: "2026-11-07", today: "2026-11-04" });
  expect(labels(week)).toEqual(["31/10", "01/11", "02/11", "03/11", "04/11"]);
  expect(week.at(-1)?.x).toBe(4);
  // An axis that stopped before today ends where it ends.
  expect(
    labels(axisTicks({ origin: "2026-10-01", end: "2026-10-05", today: "2026-11-04" })).at(-1),
  ).toBe("05/10");
  // Counted from today, not from an end past it: today keeps its date on a coarser step too.
  expect(
    labels(axisTicks({ origin: "2026-10-01", end: "2026-11-10", today: "2026-11-04" })).at(-1),
  ).toBe("04/11");
  // Longer axes are counted back from today, which keeps its date.
  const months = axisTicks({ origin: "2026-08-12", end: "2026-11-04", today: "2026-11-04" });
  expect(months.at(-1)?.label).toBe("04/11");
  // A band carries the dates on with it, to its end and no further.
  const band = labels(
    axisTicks({
      origin: "2026-10-01",
      end: "2026-11-04",
      today: "2026-11-04",
      bandEnd: "2026-12-30",
    }),
  );
  expect(band).toContain("04/11");
  expect(band.at(-1)).toMatch(/\/12$/);
  // Dates taken from the data follow the same rule, once a day.
  const days = ["2026-11-03", "2026-11-03", "2026-11-05"];
  expect(labels(dayTicks(days, "2026-11-03", "2026-11-04"))).toEqual(["03/11"]);
  expect(labels(dayTicks(days, "2026-11-03", "2026-11-04", "2026-11-10"))).toEqual([
    "03/11",
    "05/11",
  ]);
});

it("leaves the room right of today bare on a short weight axis", async () => {
  const today = localDate(new Date());
  openProgress({
    ...EMPTY,
    weighIns: [
      { day: addDays(today, -2), kg: 56.4, status: "ok" },
      { day: addDays(today, -1), kg: 56.3, status: "ok" },
      { day: today, kg: 56.2, status: "ok" },
    ],
  });
  const chart = await screen.findByRole("img", { name: "Biểu đồ cân nặng 12 tuần" });
  const dates = [...chart.querySelectorAll("text")]
    .map((t) => t.textContent ?? "")
    .filter((t) => /^\d\d\/\d\d$/.test(t));
  expect(dates.at(-1)).toBe(ddmm(today));
  // A week of days is thinned to four dates at most, counted back from today.
  expect(dates.length).toBeLessThanOrEqual(4);
  expect(dates).toContain(ddmm(addDays(today, -2)));
  for (const later of [1, 2, 3]) expect(dates).not.toContain(ddmm(addDays(today, later)));
  // Each date has its tick, today's the last, with the plot running on past it.
  expect(verticals(chart).map(Number)).toEqual(dateXs(chart));
  expect(Math.max(...dateXs(chart))).toBeLessThan(278 - 80);
});

it("centres each date on its line, nudging only one that would clip, and never overlaps", () => {
  const chart = (xTicks: Array<{ x: number; label: string }>) =>
    within(
      render(
        <LineChart
          label="Biểu đồ"
          line={[
            { x: 0, y: 56 },
            { x: 30, y: 57 },
          ]}
          yAxis={{ minSpan: 2, format: String }}
          xTicks={xTicks}
        />,
      ).container,
    ).getByRole("img", { name: "Biểu đồ" });
  const edges = chart([
    { x: 0, label: "01/10" },
    { x: 30, label: "31/10" },
  ]);
  expect(edges.querySelectorAll("text[text-anchor='middle']")).toHaveLength(2);
  expect(verticals(edges).map(Number)).toEqual(dateXs(edges));
  cleanup();
  // A date too wide for its place at the left edge moves back into the box, and only that one.
  const wide = chart([
    { x: 0, label: "Tháng 10, 2026" },
    { x: 30, label: "31/10" },
  ]);
  const [left, right] = [...wide.querySelectorAll("text[text-anchor='middle']")];
  expect(Number(left?.getAttribute("x"))).toBeGreaterThan(Number(verticals(wide)[0]));
  expect(right?.getAttribute("x")).toBe(verticals(wide)[1]);
  cleanup();
  // Every day of a month: thinned from the newest back to four dates at most (more read as a
  // ruler), each tick with its date, none touching.
  const dense = chart(Array.from({ length: 31 }, (_, x) => ({ x, label: `${x + 10}/10` })));
  const xs = dateXs(dense);
  expect(xs.at(-1)).toBe(278);
  expect(xs.length).toBeGreaterThanOrEqual(3);
  expect(xs.length).toBeLessThanOrEqual(4);
  // A tick under the plot for each date, never a line through the plot.
  for (const tick of dense.querySelectorAll("line:not([stroke-dasharray])"))
    expect(Number(tick.getAttribute("y2")) - Number(tick.getAttribute("y1"))).toBe(4);
  for (const [i, x] of xs.entries()) if (i > 0) expect(x - (xs[i - 1] ?? 0)).toBeGreaterThan(33);
  expect(verticals(dense).map(Number)).toEqual(xs);
});

it("shows two weigh-ins as two plain numbers, and a chart only from the third", async () => {
  openProgress({ ...EMPTY, weighIns: weighIns(2) });
  expect(await screen.findByText("Cần 3 lần cân để có cân nặng trung bình.")).toBeInTheDocument();
  // The number typed still leads.
  const weight = region("Cân nặng");
  expect(weight.querySelector(".t-metric-xl")).toHaveTextContent("79,9");
  // No chart: two dots on an empty grid said less than the two numbers and their change.
  expect(within(weight).queryByRole("img", { name: "Biểu đồ cân nặng 12 tuần" })).toBeNull();
  expect(weight.querySelector("svg[role=img]")).toBeNull();
  const pair = within(weight).getByRole("img", { name: "Cân nặng: từ 80 tới 79,9 kg" });
  expect(pair).toHaveAttribute("data-two-points");
  expect(pair.textContent).toBe("01/1080→02/1079,9 kg-0,1 kg");
  expect(screen.queryByText("Chấm: từng lần cân")).toBeNull();
  cleanup();

  // The third weigh-in brings the chart: the dots, on their own short axis mid-chart.
  openProgress({ ...EMPTY, weighIns: weighIns(3) });
  const chart = await screen.findByRole("img", { name: "Biểu đồ cân nặng 12 tuần" });
  expect(chart.querySelectorAll("polyline")).toHaveLength(0);
  expect(chart.querySelectorAll("circle")).toHaveLength(3);
  for (const c of chart.querySelectorAll("circle")) {
    const cx = Number(c.getAttribute("cx"));
    expect(cx).toBeGreaterThan(70);
    expect(cx).toBeLessThan(230);
  }
  expect(screen.getByText("Chấm: từng lần cân")).toBeInTheDocument();
  expect(document.querySelector("[data-two-points]")).toBeNull();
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
  expect(within(body).getByText("25,7", { ignore: "svg text, script, style" })).toBeInTheDocument();
  // The gauge's level; the chart under it names its zones in its own SVG text.
  expect(
    within(body).getByText("béo phì", { ignore: "svg text, script, style" }),
  ).toBeInTheDocument();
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
  // Under the gauges, the BMI chart says the reading and the change in words first.
  expect(within(body).getByText(whole("P", "BMI 25,7 · mức béo phì"))).toBeInTheDocument();
  expect(within(body).getByText("Giảm 0,4 trong 2 tuần")).toBeInTheDocument();
  const chart = within(body).getByRole("img", {
    name: "BMI 25,7, mức béo phì. Giảm 0,4 trong 2 tuần.",
  });
  // 79,9 → 78,7 kg is BMI 26,1 → 25,7: the 25 cut-off and the two zones it parts, named.
  // The line's last point says the reading, as the gauge prints it.
  expect(chartWords(chart)).toEqual(["25", "25,7", "béo phì", "thừa cân"]);
  expect(chart.querySelector("[data-end-label]")?.textContent).toBe("25,7");
  expect(chart.querySelector(".fill-zone-watch")).not.toBeNull();
  expect(chart.querySelector(".fill-zone-high")).not.toBeNull();
  // The zone names sit on their stripes with no halo (it drew a card-coloured blot on the band),
  // and the stripes are clipped to the plot's rounded corners.
  const name = within(chart).getByText("béo phì");
  expect(name).not.toHaveAttribute("paint-order");
  expect(name).toHaveClass("fill-text-2");
  expect(chart.querySelector("clipPath rect")).toHaveAttribute("rx", "8");
  expect(name.closest("g[clip-path]")).not.toBeNull();
  fireEvent.click(within(body).getByRole("button", { name: "Tìm hiểu thêm về BMI và vòng eo" }));
  expect(await sheetTitles()).toEqual([
    explain({ ruleId: "body.measures" }).titleVi,
    explain({ ruleId: "body.waist" }).titleVi,
  ]);
});

it("LOW-BMI: calls BMI 18,9 low, never underweight", async () => {
  // A trend that matches the reading, so the chart's range holds the 18,5 cut-off.
  const trend = Array.from({ length: 15 }, (_, i) => ({
    day: `2026-10-${String(i + 3).padStart(2, "0")}`,
    kg: kgAt(18.95),
  }));
  openProgress({
    ...FULL,
    trend,
    weighIns: [],
    projection: null,
    body: { ...FULL.body, bmi: 18.9, bmiBand: "low" },
  });
  const body = await screen.findByRole("region", { name: "Chỉ số cơ thể" });
  const outside = { ignore: "svg text, script, style" };
  expect(within(body).getByText("18,9", outside)).toBeInTheDocument();
  expect(within(body).getByText("thấp", outside)).toBeInTheDocument();
  expect(within(body).getByText(whole("P", "BMI 18,9 · mức thấp"))).toBeInTheDocument();
  // The chart names the stripe under 18,5; the reading itself is never called underweight.
  const chart = within(body).getByRole("img");
  expect(chartWords(chart)).toContain("thiếu cân");
  expect(body.textContent?.replace(chart.textContent ?? "", "")).not.toMatch(/thiếu cân|gầy/u);
});

it("draws BMI only since a confirmed jump, over the zones it touches, named in words", async () => {
  // The owner's case: an old scale at 70 kg, then a confirmed restart at BMI 18,6 held for 2 weeks.
  const trend = [
    { day: "2026-10-03", kg: 70 },
    { day: "2026-10-04", kg: 69.9 },
    { day: "2026-10-05", kg: 69.9 },
    ...Array.from({ length: 15 }, (_, i) => ({
      day: `2026-10-${String(i + 7).padStart(2, "0")}`,
      kg: kgAt(18.62) + (i % 2) * 0.05,
      ...(i === 0 && { restart: true as const }),
    })),
  ];
  openProgress({
    ...FULL,
    trend,
    weighIns: [],
    projection: null,
    body: { ...FULL.body, bmi: 18.6, bmiBand: "low" },
  });
  const body = await screen.findByRole("region", { name: "Chỉ số cơ thể" });
  expect(within(body).getByText(whole("P", "BMI 18,6 · mức thấp"))).toBeInTheDocument();
  expect(within(body).getByText("Giữ quanh 18,6 trong 2 tuần")).toBeInTheDocument();
  const chart = within(body).getByRole("img", {
    name: "BMI 18,6, mức thấp. Giữ quanh 18,6 trong 2 tuần.",
  });
  // One line, no ring at the restart: only the last point's dot.
  expect(chart.querySelectorAll("polyline")).toHaveLength(1);
  expect(chart.querySelectorAll("circle")).toHaveLength(1);
  expect(chart.querySelector("[data-restart]")).toBeNull();
  expect(chart.querySelectorAll("polyline")[0]?.getAttribute("points")?.split(" ")).toHaveLength(
    15,
  );
  // No band over the plot: the 18,5 cut-off alone on the side, the two zones it parts named. The
  // old 70 kg (BMI 22,9) stretches nothing.
  expect(chartWords(chart)).toEqual(["18,5", "18,6", "thiếu cân", "thấp"]);
  expect(chart.querySelectorAll("g[clip-path] rect")).toHaveLength(2);
  expect(chart.querySelector("polygon")).toBeNull();
  // The reading itself is "thấp": "thiếu cân" names only the stripe under 18,5.
  expect(body.textContent?.replace(chart.textContent ?? "", "")).not.toMatch(/thiếu cân/u);
  expect(chart.innerHTML).not.toContain("NaN");
});

it("widens the BMI chart to the nearest cut-off and says a rise in words", async () => {
  // BMI 21,2 → 21,6 over the 4 weeks up to today: ±1 holds no cut-off, so the chart reaches
  // down to 20.
  const today = localDate(new Date());
  const trend = Array.from({ length: 29 }, (_, i) => ({
    day: addDays(today, i - 28),
    kg: kgAt(21.2 + (0.4 * i) / 28),
  }));
  openProgress({
    ...FULL,
    trend,
    weighIns: [],
    projection: null,
    body: { ...FULL.body, bmi: 21.6, bmiBand: "normal" },
  });
  const body = await screen.findByRole("region", { name: "Chỉ số cơ thể" });
  const chart = within(body).getByRole("img", {
    name: "BMI 21,6, mức bình thường. Tăng 0,4 trong 4 tuần.",
  });
  expect(chartWords(chart)).toEqual(["20", "21,6", "bình thường", "thấp"]);
  // Four weeks: five weekly dates would crowd the axis, so every other one, today last.
  expect(dateXs(chart)).toHaveLength(3);
  expect([...chart.querySelectorAll("text")].at(-1)?.textContent).toBe(ddmm(today));
});

it("thins the BMI chart's dates over 12 weeks so they never overlap, today still shown", async () => {
  const today = localDate(new Date());
  const trend = Array.from({ length: 84 }, (_, i) => ({
    day: addDays(today, i - 83),
    kg: kgAt(23.4 - (0.6 * i) / 83),
  }));
  openProgress({
    ...FULL,
    trend,
    weighIns: [],
    projection: null,
    body: { ...FULL.body, bmi: 22.8, bmiBand: "normal" },
  });
  const body = await screen.findByRole("region", { name: "Chỉ số cơ thể" });
  const chart = within(body).getByRole("img", {
    name: "BMI 22,8, mức bình thường. Giảm 0,6 trong 12 tuần.",
  });
  const xs = dateXs(chart);
  expect(xs.length).toBeGreaterThanOrEqual(3);
  for (const [i, x] of xs.entries()) if (i > 0) expect(x - (xs[i - 1] ?? 0)).toBeGreaterThan(34);
  const dates = [...chart.querySelectorAll("text")].map((t) => t.textContent);
  expect(dates.at(-1)).toBe(ddmm(today));
});

it("draws BMI as the weight chart is drawn: gridlines, dates on their lines, touch", async () => {
  const today = localDate(new Date());
  const trend = Array.from({ length: 29 }, (_, i) => ({
    day: addDays(today, i - 28),
    kg: kgAt(21.2 + (0.4 * i) / 28),
  }));
  openProgress({
    ...FULL,
    trend,
    weighIns: [],
    projection: null,
    body: { ...FULL.body, bmi: 21.6, bmiBand: "normal" },
  });
  const body = await screen.findByRole("region", { name: "Chỉ số cơ thể" });
  const chart = within(body).getByRole("img", { name: /^BMI 21,6/ });
  expect(chart.querySelectorAll("line[stroke-dasharray]").length).toBeGreaterThanOrEqual(1);
  expect(verticals(chart).map(Number)).toEqual(dateXs(chart));
  // The first day; the last one is the reading the gauge shows, from the unrounded kg.
  expect(touch(chart, 0)).toBe(`${ddmm(addDays(today, -28))} · BMI 21,2`);
  expect(touch(chart, 320)).toBe(`${ddmm(today)} · BMI 21,6`);
  // The zone names keep clear of the line: its last point stops short of them.
  const end = chart.querySelector("polyline")?.getAttribute("points")?.split(" ").at(-1);
  expect(Number(end?.split(",")[0])).toBeLessThanOrEqual(278 - 66);
});

it("says one sentence instead of a BMI chart while the stretch has one point", async () => {
  const trend = [
    { day: "2026-10-03", kg: 70 },
    { day: "2026-10-04", kg: 69.9 },
    { day: "2026-10-07", kg: 56, restart: true as const },
  ];
  openProgress({ ...FULL, trend, projection: null });
  const body = await screen.findByRole("region", { name: "Chỉ số cơ thể" });
  expect(
    within(body).getByText("Cân thêm vài ngày để thấy BMI thay đổi ra sao."),
  ).toBeInTheDocument();
  expect(within(body).queryByRole("img")).toBeNull();
});

it("lists a lift's strength in plain words, next target and the expected range", async () => {
  openProgress();
  const strength = await screen.findByRole("region", { name: "Sức mạnh" });
  expect(within(strength).getByRole("heading", { name: "Đẩy ngực ngang" })).toBeInTheDocument();
  expect(strength.querySelector(".t-metric")).toHaveTextContent("80");
  expect(within(strength).getByText("Sức nâng tối đa (ước tính)")).toBeInTheDocument();
  expect(within(strength).getByText("Buổi tới: 62,5 kg × 6–10 lần")).toBeInTheDocument();
  // One short line; the long explanation moved to the library.
  expect(
    within(strength).getByText("Đang giảm cân: giữ được mức tạ cũ đã là tốt."),
  ).toBeInTheDocument();
  expect(strength.textContent).not.toMatch(/Mỗi người một khác|không cần thử tạ nặng/);
  // Two sessions: the two estimates as plain numbers and their change, not a chart.
  const pair = within(strength).getByRole("img");
  expect(pair).toHaveAccessibleName("Sức nâng tối đa (ước tính) của Đẩy ngực ngang");
  expect(pair).toHaveAttribute("data-two-points");
  expect(pair.textContent).toBe("13/1078,7→20/1080 kg+1,3 kg");
  expect(strength.querySelector("svg[role=img]")).toBeNull();
  fireEvent.click(
    within(strength).getByRole("button", { name: "Cách Forge tính tạ bài Đẩy ngực ngang" }),
  );
  expect(await sheetTitles()).toEqual([
    explain({ ruleId: "progression.double" }).titleVi,
    explain({ ruleId: "progress.e1rm_trend" }).titleVi,
  ]);
});

it("draws a lift's chart from three sessions on, its last point labelled", async () => {
  openProgress({
    ...FULL,
    lifts: [
      {
        ...FULL.lifts[0]!,
        points: [
          { day: "2026-10-06", e1rm: 77 },
          { day: "2026-10-13", e1rm: 78.7 },
          { day: "2026-10-20", e1rm: 80 },
        ],
      },
    ],
  });
  const strength = await screen.findByRole("region", { name: "Sức mạnh" });
  const chart = within(strength).getByRole("img");
  expect(chart).toHaveAccessibleName("Sức nâng tối đa (ước tính) của Đẩy ngực ngang");
  expect(chart.innerHTML).not.toContain("NaN");
  // UX-2: the scale is labelled, in round numbers; UX-1: the points are drawn as dots too.
  expect(chartWords(chart)).toEqual(["76", "78", "80", "80 kg", "82"]);
  expect(chart.querySelector("[data-end-label]")?.textContent).toBe("80 kg");
  expect(chart.querySelectorAll("line[stroke-dasharray]")).toHaveLength(4);
  expect(chart.querySelectorAll("circle")).toHaveLength(3);
  // A short tick and a date for each session, no line through the plot.
  expect(verticals(chart)).toHaveLength(3);
  expect(verticals(chart).map(Number)).toEqual(dateXs(chart));
  expect(touch(chart, 320)).toBe("20/10 · 80 kg");
  expect(document.querySelector("[data-two-points]")).toBeNull();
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
    within(strength).getByRole("img", { name: "Đã có 1 buổi, cần 3 buổi để vẽ biểu đồ" }),
  ).toBeInTheDocument();
  expect(within(strength).getByText("Cần thêm 2 buổi để vẽ biểu đồ")).toBeInTheDocument();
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
    within(strength).getByText("Ở trình độ của bạn, sức nâng thường tăng 0–1,5% mỗi 4 tuần."),
  ).toBeInTheDocument();
  fireEvent.click(within(strength).getByRole("button", { name: "Tìm hiểu thêm về sức mạnh" }));
  expect(await sheetTitles()).toEqual([
    explain({ ruleId: "progress.strength_range" }).titleVi,
    explain({ ruleId: "progress.cut_expectation" }).titleVi,
  ]);
  // The explanation that left the screen is in the library, under "Đọc thêm".
  const sheet = screen.getByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(
    within(sheet).getByText(explainTopic("edu.training.reading_strength")!.titleVi),
  ).toBeInTheDocument();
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
  // Strength is not a body number: its chart keeps its numbers, as the figure above it does.
  expect(within(strength).getByRole("img").textContent).toContain("80");
  fireEvent.click(screen.getByRole("button", { name: "Hiện số" }));
  expect(
    await screen.findByText("25,7", { ignore: "svg text, script, style" }),
  ).toBeInTheDocument();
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

it('draws a day marked "ăn đủ" full with a tick, says so, and leaves it out of the average', async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-20T05:00:00Z") });
  try {
    const t = { targetKcal: 2580, targetProteinG: 88 };
    openProgress({
      ...EMPTY,
      foodDays: [
        { day: "2026-11-20", kcal: null, proteinG: null, approx: false, ...t },
        { day: "2026-11-19", kcal: null, proteinG: null, approx: false, marked: true, ...t },
        { day: "2026-11-18", kcal: null, proteinG: null, approx: false, ...t },
        { day: "2026-11-17", kcal: 2000, proteinG: 90, approx: false, ...t },
      ],
    });
    const food = await screen.findByRole("region", { name: "Ăn uống từng ngày" });
    const day = (name: string) => within(food).getByRole("button", { name });
    const rings = (button: HTMLElement) =>
      [...button.querySelectorAll("circle[pathLength]")].map((c) =>
        c.getAttribute("stroke-dashoffset"),
      );
    // The marked day: both rings full, and a tick no logged day has.
    const marked = day("T5 19/11: đã đánh dấu ăn đủ");
    expect(rings(marked)).toEqual(["0", "0"]);
    expect(marked.querySelector("path")).not.toBeNull();
    // An unlogged day keeps its empty tracks; a logged one has no tick.
    expect(rings(day("T4 18/11: chưa ghi"))).toEqual([]);
    expect(
      day("T3 17/11: 2.000 / 2.580 kcal thiếu, 90 / 88 g đạm đủ").querySelector("path"),
    ).toBeNull();
    fireEvent.click(marked);
    expect(
      within(food).getByText("Bạn đã đánh dấu ăn đủ chỉ tiêu. Không có món nào được ghi."),
    ).toBeInTheDocument();
    // His word is not a logged day: the average is the one logged day.
    expect(
      within(food).getByText(
        "Trung bình 1 ngày đã ghi (trừ hôm nay): 2.000 kcal và 90 g đạm mỗi ngày.",
      ),
    ).toBeInTheDocument();
    expect(
      within(food).getByText(
        "Vòng ngoài là calo, vòng trong là đạm. Vòng đầy có dấu tích là ngày bạn đánh dấu ăn đủ, không tính vào trung bình.",
      ),
    ).toBeInTheDocument();
  } finally {
    vi.useRealTimers();
  }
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
    expect(within(food).getByText("Tháng 11 năm 2026")).toBeInTheDocument();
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
        "Trung bình 3 ngày đã ghi (trừ hôm nay): 2.533 kcal và 87 g đạm mỗi ngày.",
      ),
    ).toBeInTheDocument();
    // One short line under the calendar; what the rings and marks mean is in the library.
    expect(
      within(food).getByText("Vòng ngoài là calo, vòng trong là đạm. Có món chỉ là số ước lượng."),
    ).toBeInTheDocument();
    // No month after this one; the one before is a tap away.
    expect(within(food).getByRole("button", { name: "Tháng sau" })).toBeDisabled();
    fireEvent.click(within(food).getByRole("button", { name: "Tháng trước" }));
    expect(await within(food).findByText("Tháng 10 năm 2026")).toBeInTheDocument();
  } finally {
    vi.useRealTimers();
  }
});

it("hides what was eaten in Tuần qua and the food calendar under Ẩn số, as on Hôm nay", async () => {
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-20T05:00:00Z") });
  try {
    const t = { targetKcal: 2360, targetProteinG: 160 };
    openProgress({
      ...EMPTY,
      foodDays: [
        { day: "2026-11-20", kcal: 1850, proteinG: 98, approx: false, ...t },
        { day: "2026-11-19", kcal: 3150, proteinG: 98, approx: false, ...t },
      ],
      weekCheck: {
        ...EMPTY.weekCheck,
        foodDaysLogged: 4,
        kcal: { mark: "high", avg: 3150, target: 2360 },
        protein: { mark: "low", avg: 98, target: 160 },
      },
    });
    const week = await screen.findByRole("region", { name: "Tuần qua" });
    expect(
      within(week).getByText("Trung bình ••• / ••• kcal mỗi ngày (4/7 ngày có ghi): dư."),
    ).toBeInTheDocument();
    expect(within(week).getByText("Trung bình ••• / ••• g mỗi ngày: thiếu.")).toBeInTheDocument();
    const food = region("Ăn uống từng ngày");
    expect(food.textContent).not.toMatch(/1\.850|3\.150|2\.360/);
    expect(
      within(food).getByRole("button", { name: "Hôm nay: ••• / ••• kcal, ••• / ••• g đạm" }),
    ).toBeInTheDocument();
    // Only the rings' empty tracks.
    expect(food.querySelector("circle[stroke-dasharray]")).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

it("reads no kcal target on Tiến độ while pregnant or breastfeeding (NASEM 2023)", async () => {
  const today = localDate(new Date());
  // Hôm nay's saved copy of today's targets says no kcal target is set.
  localStorage.setItem(
    "forge.saved.u1.targets",
    JSON.stringify({ day: today, status: "paused_screening", macros: { proteinG: 88 } }),
  );
  openProgress({
    ...EMPTY,
    foodDays: [
      { day: today, kcal: 2900, proteinG: 90, approx: false, targetKcal: 2580, targetProteinG: 88 },
    ],
    weekCheck: {
      flaggedDays: 0,
      steps: { avg: null, prevAvg: null, diffKcal: null },
      foodDaysLogged: 5,
      kcal: { mark: "unknown", avg: 2900, target: null },
      protein: { mark: "ok", avg: 90, target: 88 },
      sessions: { mark: "ok", done: 4, planned: 4 },
      sleep: { mark: "unknown", nights: 0, avgMinutes: null },
      checkinStatus: "paused_screening",
    },
  });
  const week = await screen.findByRole("region", { name: "Tuần qua" });
  expect(
    within(week).getByText(
      "Trung bình 2.900 kcal mỗi ngày (5/7 ngày có ghi). Mang thai hoặc cho con bú: Forge không đặt chỉ tiêu calo.",
    ),
  ).toBeInTheDocument();
  const food = await screen.findByRole("region", { name: "Ăn uống từng ngày" });
  expect(
    within(food).getByRole("button", { name: "Hôm nay: 2.900 kcal, 90 / 88 g đạm" }),
  ).toBeInTheDocument();
  expect(food.textContent).not.toMatch(/2\.580/);
});

it("reads no kcal target on Tiến độ while pregnant, opened before Hôm nay saved a copy", async () => {
  // Mid-month, so every day below is in the month on screen.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-20T05:00:00Z") });
  try {
    const t = { targetKcal: 2580, targetProteinG: 88 };
    const foodDays = [
      { day: "2026-11-20", kcal: 2900, proteinG: 90, approx: false, ...t },
      { day: "2026-11-19", kcal: 2900, proteinG: 90, approx: false, ...t },
    ];
    // No saved copy of today's targets: either signal of the progress response says it alone.
    for (const view of [
      { ...EMPTY, projectionHeld: "screening" as const, foodDays },
      {
        ...EMPTY,
        foodDays,
        weekCheck: { ...EMPTY.weekCheck, checkinStatus: "paused_screening" as const },
      },
    ]) {
      localStorage.removeItem("forge.saved.u1.targets");
      openProgress(view);
      const food = await screen.findByRole("region", { name: "Ăn uống từng ngày" });
      const labels = within(food)
        .getAllByRole("button")
        .map((b) => b.getAttribute("aria-label") ?? "")
        .filter((l) => l.includes("kcal"));
      expect(labels).toEqual([
        "T5 19/11: 2.900 kcal, 90 / 88 g đạm đủ",
        "Hôm nay: 2.900 kcal, 90 / 88 g đạm",
      ]);
      expect(food.textContent).not.toMatch(/2\.580/);
      cleanup();
    }
  } finally {
    vi.useRealTimers();
  }
});

it("marks a day under a protein ceiling only when it goes over, never short", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-20T05:00:00Z") });
  try {
    const t = { targetKcal: 2000, targetProteinG: 56 };
    openProgress({
      ...EMPTY,
      foodDays: [
        { day: "2026-11-20", kcal: 2000, proteinG: 40, approx: false, ...t },
        { day: "2026-11-19", kcal: 2000, proteinG: 70, approx: false, ...t },
        { day: "2026-11-18", kcal: 2000, proteinG: 40, approx: false, ...t },
      ],
      weekCheck: {
        ...EMPTY.weekCheck,
        protein: { mark: "unknown", avg: null, target: null, ceiling: true },
      },
    });
    const food = await screen.findByRole("region", { name: "Ăn uống từng ngày" });
    const day = (name: string) => within(food).getByRole("button", { name });
    fireEvent.click(day("T4 18/11: 2.000 / 2.000 kcal đủ, 40 / 56 g đạm trong mức"));
    expect(food.textContent).toMatch(/trong mức/);
    expect(food.textContent).not.toMatch(/thiếu/);
    fireEvent.click(day("T5 19/11: 2.000 / 2.000 kcal đủ, 70 / 56 g đạm dư"));
    expect(food.textContent).toMatch(/dư/);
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
      flaggedDays: 2,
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
      "Nếu cân hay sức nâng chưa đi đúng hướng, có thể do: ăn thiếu calo (hoặc ghi thiếu món), ngủ dưới 7 tiếng và đi lại ít hơn tuần trước (khoảng 100 kcal mỗi ngày).",
    ),
  ).toBeInTheDocument();
  expect(
    within(week).getByText(
      "Có 2 ngày khác thường: Forge không dùng số cân những ngày đó để chỉnh calo.",
    ),
  ).toBeInTheDocument();
  cleanup();
  openProgress(EMPTY);
  const empty = await screen.findByRole("region", { name: "Tuần qua" });
  // What cannot be read yet has no row of its own ("not enough to know", four times over): one
  // line names it and says what would fill it. Only the sessions row, which has a verdict, shows.
  expect(
    within(empty).getByText(
      "Chưa đủ dữ liệu để chấm: calo, đạm, giấc ngủ và bước chân. Ghi món thêm 4 ngày nữa là Forge chấm được. Ghi giấc ngủ thêm 3 đêm nữa.",
    ),
  ).toBeInTheDocument();
  expect(within(empty).getAllByRole("listitem")).toHaveLength(1);
  expect(within(empty).queryByText(/cần ít nhất/)).toBeNull();
  expect(within(empty).getByText(/có thể do: tập ít buổi hơn kế hoạch\./)).toBeInTheDocument();
});

it("judges a new plan's first days by its own pace, never the days before it", async () => {
  const first = (sessions: WeekCheck["sessions"]) =>
    openProgress({ ...EMPTY, weekCheck: { ...EMPTY.weekCheck, sessions } });
  first({ mark: "unknown", done: 0, planned: 0, daysInPlan: 0 });
  const day1 = await screen.findByRole("region", { name: "Tuần qua" });
  expect(
    within(day1).getByText("Đã tập 0 buổi. Giáo án mới bắt đầu nên chưa đủ ngày để chấm."),
  ).toBeInTheDocument();
  expect(within(day1).queryByText(/tập ít buổi hơn kế hoạch/)).toBeNull();
  cleanup();
  first({ mark: "ok", done: 2, planned: 2, daysInPlan: 5 });
  const day6 = await screen.findByRole("region", { name: "Tuần qua" });
  expect(
    within(day6).getByText("Kế hoạch mới bắt đầu 5 ngày: đã tập 2 buổi, cần 2 buổi: đủ."),
  ).toBeInTheDocument();
});

it("never tells a user under a protein ceiling to eat more of it", async () => {
  const cut: BodyVerdict = {
    kind: "fat_loss",
    weightChange: -1.2,
    expectedChange: -1.6,
    waistChange: -1,
    sitesUp: [],
    liftsUp: [],
    liftsDown: [],
  };
  const check = (protein: WeekCheck["protein"]): WeekCheck => ({ ...EMPTY.weekCheck, protein });
  const under = check({ mark: "ok", avg: 30, target: 50, ceiling: true });
  expect(nextAction(cut, under, 0.5).text).not.toMatch(/đạm/);
  const risk: BodyVerdict = { ...cut, kind: "muscle_risk", liftsDown: ["Đẩy ngực"] };
  expect(nextAction(risk, check({ mark: "low", avg: 30, target: 50 }), 0.5).text).toMatch(/đạm/);
  const held = nextAction(risk, under, 0.5);
  expect(held.text).not.toMatch(/đạm/);
  expect(held.text).toContain("giảm cân chậm lại");

  const row = async (protein: WeekCheck["protein"]) => {
    openProgress({ ...EMPTY, weekCheck: check(protein) });
    return screen.findByRole("region", { name: "Tuần qua" });
  };
  const week = await row({ mark: "ok", avg: 30, target: 50, ceiling: true });
  expect(
    within(week).getByText("Trung bình 30 g mỗi ngày, tối đa 50 g: trong mức."),
  ).toBeInTheDocument();
  expect(within(week).queryByText(/thiếu đạm/)).toBeNull();
  cleanup();
  const over = await row({ mark: "high", avg: 60, target: 50, ceiling: true });
  expect(
    within(over).getByText("Trung bình 60 g mỗi ngày, tối đa 50 g: vượt mức."),
  ).toBeInTheDocument();
  // Over the ceiling names what to do, and never comes behind a body goal's advice.
  const high = check({ mark: "high", avg: 60, target: 50, ceiling: true });
  for (const kind of ["fat_loss", "muscle_risk", "fat_gain"] as const) {
    const action = nextAction({ ...cut, kind }, high, 0.5);
    expect(action.metric).toBe("protein");
    expect(action.text).toContain("bớt thịt, cá, trứng hoặc whey");
    expect(action.text).toContain("hỏi bác sĩ");
  }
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
  // The verdict leads the card.
  const headline = within(week).getByText("Đang lên cân nhưng phần lớn là mỡ.");
  expect(week.querySelector("p")).toBe(headline);
  // One row each, its glyph in the body's teal. One coloured figure a card: the weight's change;
  // the waist's is in the label colour.
  const weight = within(week).getByText(
    whole("LI", "Cân nặng so với 4 tuần trước +1,2 kg (mục tiêu khoảng +1,1 kg)"),
  );
  const waist = within(week).getByText(whole("LI", "Vòng eo +3 cm"));
  expect(within(weight).getByText("+1,2 kg")).toHaveClass("text-body-text");
  expect(within(waist).getByText("+3 cm")).toHaveClass("text-text");
  expect(week.querySelectorAll(".text-body-text")).toHaveLength(1);
  for (const row of [weight, waist])
    expect(row.querySelector("span[aria-hidden]")).toHaveClass("text-body");
  const action = within(week).getByText(
    "Mỡ bụng đã trên mức khỏe (eo/chiều cao từ 0,5): hạ tốc độ tăng cân xuống 0,25%/tuần.",
  );
  expect(action.parentElement?.querySelector("span[aria-hidden]")).toHaveClass("text-body");
  expect(within(week).getByRole("button", { name: "Đổi mục tiêu" })).toBeInTheDocument();
});

it("leads each row of the week with its metric's glyph and colour", async () => {
  openProgress({
    ...EMPTY,
    goal: "gain",
    verdict: {
      kind: "lean_gain",
      weightChange: 0.5,
      expectedChange: 0,
      waistChange: null,
      sitesUp: [],
      liftsUp: ["Squat"],
      liftsDown: ["Đẩy ngực ngang"],
    },
    weekCheck: {
      ...EMPTY.weekCheck,
      sessions: { mark: "ok", done: 4, planned: 4 },
      sleep: { mark: "low", nights: 6, avgMinutes: 365 },
    },
  });
  const week = await screen.findByRole("region", { name: "Tuần của bạn" });
  // No target given, no note: the change alone.
  expect(
    within(week).getByText(whole("LI", "Cân nặng so với 4 tuần trước +0,5 kg")),
  ).toBeInTheDocument();
  // Strength under the training glyph in its blue, up or down: never red. The lifts' names are in
  // the label colour: bold blue names read as links.
  for (const [row, names] of [
    ["Sức nâng tăng Squat", "Squat"],
    ["Sức nâng giảm Đẩy ngực ngang", "Đẩy ngực ngang"],
  ]) {
    const li = within(week).getByText(whole("LI", row));
    expect(within(li).getByText(names)).toHaveClass("text-text", "font-semibold");
    expect(li.querySelector("span[aria-hidden]")).toHaveClass("text-training");
  }
  expect(week.querySelector(".text-training-text")).toBeNull();
  expect(week.innerHTML).not.toMatch(/destructive|zone-high/);
  // The one thing to do is sleep: its glyph in sleep's indigo, the words unchanged.
  const action = within(week).getByText(
    "Ngủ đủ 7 tiếng: tuần qua trung bình 6 giờ 05 mỗi đêm. Ngủ ít làm lên cơ chậm hơn.",
  );
  expect(action.parentElement?.querySelector("span[aria-hidden]")).toHaveClass("text-sleep");
});

it("hides the week's weight and waist rows under Ẩn số", async () => {
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  openProgress({
    ...EMPTY,
    verdict: { ...EMPTY.verdict, kind: "fat_loss", weightChange: -1.2, waistChange: -2 },
  });
  const week = await screen.findByRole("region", { name: "Tuần của bạn" });
  expect(within(week).getByText("Đang giảm mỡ mà vẫn giữ được sức.")).toBeInTheDocument();
  expect(within(week).queryByRole("listitem")).toBeNull();
  expect(week.textContent).not.toMatch(/kg|cm/);
});

it("says Forge sets no calorie target in the held headline while pregnant, not maintenance", async () => {
  const held = { ...EMPTY.verdict, kind: "held" as const };
  const paused = { ...EMPTY.weekCheck, checkinStatus: "paused_screening" as const };
  const NO_TARGET =
    "Khi bạn mang thai hoặc cho con bú, Forge không đặt chỉ tiêu calo, nên chưa xét cân lên hay xuống.";
  expect(headline(held, paused)).toBe(NO_TARGET);
  expect(headline(held, EMPTY.weekCheck)).toMatch(/ăn đủ giữ cân/);
  openProgress({ ...EMPTY, verdict: held, weekCheck: paused });
  const week = await screen.findByRole("region", { name: "Tuần của bạn" });
  expect(within(week).getByText(NO_TARGET)).toBeInTheDocument();
  expect(week.textContent).not.toMatch(/giữ cân/);
  setLangForTest("en");
  try {
    expect(t(headline(held, paused))).toBe(
      "While you're pregnant or breastfeeding, Forge sets no calorie target, so it isn't judging your weight going up or down.",
    );
  } finally {
    setLangForTest("vi");
  }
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

it("raises no fat on a gain with a measured waist at a healthy level", async () => {
  openProgress({
    ...EMPTY,
    goal: "gain",
    body: { ...EMPTY.body, whtr: 0.44, waistCm: 77, waistDay: "2026-10-20" },
    verdict: {
      kind: "gain_unknown",
      weightChange: 0.6,
      expectedChange: 0.6,
      waistChange: 1,
      sitesUp: [],
      liftsUp: [],
      liftsDown: [],
    },
    weekCheck: { ...EMPTY.weekCheck, sessions: { mark: "ok", done: 4, planned: 4 } },
  });
  const week = await screen.findByRole("region", { name: "Tuần của bạn" });
  const headline = within(week).getByText("Đang lên cân, chưa thấy sức nâng hay số đo cơ tăng.");
  expect(within(week).getByText(whole("LI", "Vòng eo +1 cm"))).toBeInTheDocument();
  // The card (headline, rows, the thing to do), not its last row, the way to how Forge reads
  // muscle and fat, which now closes the same card.
  const card = headline.parentElement as HTMLElement;
  const more = within(card).getByRole("button", { name: "Cách Forge đoán lên cơ hay lên mỡ" });
  expect(card.textContent?.replace(more.textContent ?? "", "")).not.toMatch(/mỡ/);
  expect(within(week).queryByRole("button", { name: "Nhập số đo" })).toBeNull();
});

it("says a waist not measured again was not, never that it held", async () => {
  openProgress({
    ...EMPTY,
    goal: "recomp",
    verdict: {
      kind: "recomp_on_track",
      weightChange: 0,
      expectedChange: 0,
      waistChange: null,
      sitesUp: [],
      liftsUp: ["Squat"],
      liftsDown: [],
    },
    weekCheck: { ...EMPTY.weekCheck, sessions: { mark: "ok", done: 4, planned: 4 } },
  });
  const week = await screen.findByRole("region", { name: "Tuần của bạn" });
  const headline = within(week).getByText("Cơ đang lên: đúng hướng.");
  expect(within(week).getByText(whole("LI", "Vòng eo chưa đo lại"))).toBeInTheDocument();
  expect(headline.parentElement?.textContent).not.toMatch(/eo không|eo giữ/);
});

it("asks for steady weigh-ins before it can say where the body is going", async () => {
  openProgress({
    ...EMPTY,
    weekCheck: { ...EMPTY.weekCheck, sessions: { mark: "ok", done: 4, planned: 4 } },
  });
  const week = await screen.findByRole("region", { name: "Tuần của bạn" });
  expect(within(week).getByText("Cần thêm vài tuần cân để Forge đánh giá.")).toBeInTheDocument();
  expect(within(week).getByText(/^Cân mỗi ngày sau khi dậy, trước khi ăn\./)).toBeInTheDocument();
});

// The one thing to do, by its metric: the wording may change, what it is about may not.
const trained: WeekCheck = { ...EMPTY.weekCheck, sessions: { mark: "ok", done: 4, planned: 4 } };
const ateMore: WeekCheck = {
  ...trained,
  foodDaysLogged: 6,
  kcal: { mark: "high", avg: 3100, target: 2700 },
};
const notGaining = {
  ...EMPTY.verdict,
  kind: "not_gaining" as const,
  weightChange: 0.1,
  expectedChange: 0.6,
};
const notLosing = { ...EMPTY.verdict, kind: "not_losing" as const, weightChange: 0.1 };

it("never tells a gainer short of the plan to eat less", () => {
  expect(nextAction(notGaining, ateMore, 0.25).metric).not.toBe("kcal");
  // Gaining as planned, or on a cut, eating over is still the thing to fix.
  const gained = { ...notGaining, kind: "gain_unknown" as const, weightChange: 0.8 };
  expect(nextAction(gained, ateMore, 0.25).metric).toBe("kcal");
  expect(nextAction(notLosing, ateMore, 0.5).metric).toBe("kcal");
});

// Logs run low: "eat more" needs the scale to agree. Whatever else, the row is about something else.
const ateLess: WeekCheck = {
  ...trained,
  foodDaysLogged: 5,
  kcal: { mark: "low", avg: 1664, target: 2150 },
  protein: { mark: "low", avg: 80, target: 120 },
};
const recomp = { ...EMPTY.verdict, kind: "recomp_on_track" as const, expectedChange: 0 };
const cut = { ...notLosing, expectedChange: -0.8 };

it("says eat more only when the weight agrees, never from low logs alone", () => {
  // Recomp, flat or rising: the logs are short, so the next gap (protein) gets the slot.
  for (const weightChange of [0, -0.3, 0.1, 0.6])
    expect(nextAction({ ...recomp, weightChange }, ateLess, 0).metric).toBe("protein");
  // A cutter behind plan, on plan, or with no weight read yet.
  for (const weightChange of [0.1, -0.5, -0.8, null])
    expect(nextAction({ ...cut, weightChange }, ateLess, 0.5).metric).toBe("protein");
  // A waist rising past healthy, whatever the weight does.
  const fat = { ...recomp, kind: "recomp_fat" as const };
  for (const weightChange of [0.7, -0.6])
    expect(nextAction({ ...fat, weightChange }, ateLess, 0).metric).toBe("protein");
  // A gain at, above or just under pace, or not yet read.
  for (const weightChange of [0.8, 0.4, null])
    expect(nextAction({ ...notGaining, weightChange }, ateLess, 0.25).metric).toBe("protein");
  // The weight confirms it: falling past plan, or a gainer well behind plan.
  const ateEnough = { metric: "kcal", text: expect.stringContaining("1.664 / 2.150") };
  expect(nextAction({ ...cut, weightChange: -1.2 }, ateLess, 0.5)).toMatchObject(ateEnough);
  expect(nextAction({ ...recomp, weightChange: -0.6 }, ateLess, 0)).toMatchObject(ateEnough);
  expect(nextAction(notGaining, ateLess, 0.25)).toMatchObject(ateEnough);
});

it("never says eat more on the week Forge lowered the target", () => {
  const lowered = { ...ateLess, targetChange: { fromKcal: 2000, toKcal: 1910 } };
  expect(nextAction({ ...recomp, weightChange: -0.6 }, lowered, 0).metric).toBe("protein");
  expect(nextAction(notGaining, lowered, 0.25).metric).toBe("protein");
  // A raise says nothing against it.
  const raised = { ...ateLess, targetChange: { fromKcal: 1910, toKcal: 2000 } };
  expect(nextAction({ ...recomp, weightChange: -0.6 }, raised, 0).metric).toBe("kcal");
});

it("keeps the calibration message when nothing is weighed yet and the logs run low", () => {
  const unclear = { ...EMPTY.verdict, kind: "unclear" as const, weightChange: null };
  const logs = { ...trained, kcal: ateLess.kcal };
  expect(nextAction(unclear, logs, 0.5).metric).toBe("weight");
  for (const expectedChange of [0, 0.6])
    expect(nextAction({ ...unclear, expectedChange }, logs, 0.25).metric).toBe("weight");
});

it("asks for weigh-ins before the tape while the check-in waits for them", () => {
  for (const held of ["few_weighins", "too_little_data"] as const)
    expect(nextAction(notLosing, { ...trained, checkinStatus: held }, 0.5)).toMatchObject({
      metric: "weight",
      // Count-free: a user who weighed daily with the days marked or the numbers left out is
      // never told to weigh more.
      text: "Forge cần ít nhất 4 lần cân dùng được mỗi tuần để chỉnh calo (không tính ngày khác thường hay số khác xa chưa xác nhận).",
    });
  expect(nextAction(notLosing, { ...trained, checkinStatus: "on_track" }, 0.5).metric).toBe(
    "waist",
  );
});

it("slows a gain whose fat is above healthy, with muscle signs or without", () => {
  const above = { ...EMPTY.verdict, weightChange: 1.2, expectedChange: 1.1, waistChange: 1.5 };
  for (const kind of ["fat_gain", "mixed_gain"] as const)
    for (const rate of [0.5, 0.25])
      expect(nextAction({ ...above, kind }, trained, rate), `${kind} ${rate}`).toMatchObject({
        metric: "weight",
        to: "goal",
      });
});

it("promises next Monday's calorie review only while the check-in runs", () => {
  const measured = { ...notLosing, waistChange: -0.5 };
  const action = (checkinStatus?: CheckinStatus) =>
    nextAction(measured, { ...trained, ...(checkinStatus && { checkinStatus }) }, 0.5);
  const monday = action("adjusted");
  expect(monday.metric).toBe("weight");
  expect(action("on_track").text).toBe(monday.text);
  for (const held of [
    "calibrating",
    "intake_off",
    "recheck",
    "paused_screening",
    undefined,
  ] as const) {
    expect(action(held).metric).toBe("weight");
    expect(action(held).text, held).not.toBe(monday.text);
  }
  // At the band's edge the target only goes up: next Monday can still help a gainer short of plan.
  const recheck = { ...trained, checkinStatus: "recheck" as const };
  expect(nextAction({ ...notGaining, waistChange: 0.4 }, recheck, 0.25).text).toBe(monday.text);
});

// A gainer behind the 4-week plan whose recent weigh-ins ran ahead of it: Monday lowered the target.
// Tuần của bạn names that change, never another review, and never "not up yet" over a rise.
it("names a target moved against the goal instead of promising next Monday", () => {
  const measured = { ...notGaining, waistChange: 0.4 };
  const adjusted = { ...trained, checkinStatus: "adjusted" as const };
  const lowered = { ...adjusted, targetChange: { fromKcal: 2840, toKcal: 2770 } };
  const monday = nextAction(measured, adjusted, 0.25);
  const cut = nextAction(measured, lowered, 0.25);
  expect(cut.text).toContain("2.770 kcal");
  expect(cut.text).not.toBe(monday.text);
  expect(cut.text).not.toMatch(/thứ Hai tới/);
  // A cutter whose target went up is the same case; a move the goal's way keeps the promise.
  const raised = { ...adjusted, targetChange: { fromKcal: 1900, toKcal: 1980 } };
  expect(nextAction({ ...notLosing, waistChange: -0.5 }, raised, 0.5).text).toContain("1.980 kcal");
  expect(nextAction(measured, raised, 0.25).text).toBe(monday.text);
  expect(headline(notGaining)).toBe("Cân mới lên một chút.");
  expect(headline({ ...notGaining, weightChange: 0 })).toBe("Cân chưa lên.");
  expect(headline({ ...notLosing, weightChange: -0.1 })).toBe("Cân mới giảm một chút.");
  expect(headline(notLosing)).toBe("Cân chưa giảm.");
  // Down 1 kg in four weeks against 2,3 expected is a slow cut, never "not yet" (cutter-woman W8).
  const slowCut = { ...notLosing, weightChange: -1.0, expectedChange: -2.3 };
  expect(headline(slowCut)).not.toMatch(/chưa giảm/);
  expect(headline({ ...notGaining, weightChange: 1.0, expectedChange: 2.3 })).not.toMatch(
    /chưa lên/,
  );
});

it("keeps the long explanations off the screen, one tap away in the library", async () => {
  openProgress();
  await screen.findByRole("region", { name: "Tuần qua" });
  // The thresholds, the studies and the disclaimers left the cards.
  expect(document.body.textContent).not.toMatch(
    /Nedeltcheva|Hội Y học|không phải đo mỡ cơ thể|so với chỉ tiêu của ngày đó|Mỗi người một khác/,
  );
  const opens = async (region: string, row: string, topic: string) => {
    fireEvent.click(
      within(screen.getByRole("region", { name: region })).getByRole("button", { name: row }),
    );
    const sheet = await screen.findByRole("dialog", { name: "Tìm hiểu thêm" });
    // A lone topic opens unfolded: its title and its first sentence.
    const card = explainTopic(topic)!;
    expect(within(sheet).getByText(card.titleVi)).toBeInTheDocument();
    expect(within(sheet).getByText(card.bodyVi.split(/(?<=[.!?])\s/)[0]!)).toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole("button", { name: "Đóng" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  };
  await opens("Tuần của bạn", "Cách Forge đoán lên cơ hay lên mỡ", "edu.body.verdict");
  await opens("Tuần qua", "Cách Forge chấm tuần qua", "edu.habit.week_check");
  await opens("Ăn uống từng ngày", "Tìm hiểu thêm về vòng calo và đạm", "edu.nutrition.food_rings");
});

/** A letter only Vietnamese spelling uses: none may be left in English. */
const VI_MARKS = /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;

it("speaks English when the owner picks it", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-20T05:00:00Z") });
  setLangForTest("en");
  try {
    const t = { targetKcal: 2580, targetProteinG: 88 };
    openProgress({
      ...FULL,
      goal: "gain",
      lifts: [
        { ...FULL.lifts[0]!, exerciseId: "barbell-back-squat", nameVi: "Squat thanh đòn sau lưng" },
      ],
      verdict: {
        kind: "lean_gain",
        weightChange: 0.6,
        expectedChange: 1.1,
        waistChange: 0,
        sitesUp: [],
        liftsUp: ["Squat thanh đòn sau lưng"],
        liftsDown: [],
      },
      weekCheck: {
        flaggedDays: 1,
        steps: { avg: 4000, prevAvg: 9000, diffKcal: -100 },
        foodDaysLogged: 5,
        kcal: { mark: "low", avg: 2100, target: 2580 },
        protein: { mark: "ok", avg: 90, target: 88 },
        sessions: { mark: "unknown", done: 2, planned: 4 },
        sleep: { mark: "unknown", nights: 1, avgMinutes: null },
      },
      foodDays: [
        { day: "2026-11-20", kcal: 485, proteinG: 29.4, approx: false, ...t },
        { day: "2026-11-19", kcal: 2600, proteinG: 70, approx: true, ...t },
      ],
    });
    expect(await screen.findByRole("heading", { level: 1, name: "Progress" })).toBeInTheDocument();
    const week = await screen.findByRole("region", { name: "Your week" });
    expect(within(week).getByText("Building muscle, on track.")).toBeInTheDocument();
    // The lift's English name is the exercise's own (exercises.json), whatever it is called there.
    const squat = exerciseById("barbell-back-squat")!.nameEn;
    expect(within(week).getByText(whole("LI", `Lifts up ${squat}`))).toBeInTheDocument();
    expect(
      within(week).getByText(
        "Eat enough: last week averaged 2.100 / 2.580 kcal a day (or some meals weren't logged).",
      ),
    ).toBeInTheDocument();
    const past = region("Past week");
    expect(
      within(past).getByText("Workouts: 2 done, 4 planned; 1 off day isn't counted as missed."),
    ).toBeInTheDocument();
    expect(
      within(past).getByText(
        "If your weight or strength isn't moving the right way, it may be: too few calories (or meals not logged) and walking less than the week before (about 100 kcal a day).",
      ),
    ).toBeInTheDocument();
    expect(
      within(past).getByText(
        "1 off day: Forge leaves that day's weigh-in out when adjusting calories.",
      ),
    ).toBeInTheDocument();
    const food = region("Food by day");
    expect(within(food).getByText("November 2026")).toBeInTheDocument();
    within(food).getByRole("button", { name: "Today: 485 / 2.580 kcal, 29 / 88 g protein" });
    within(food).getByRole("button", {
      name: "Thu Nov 19: 2.600 / 2.580 kcal on target, 70 / 88 g protein low",
    });
    expect(
      within(food).getByText(
        "Average over 1 logged day (not counting today): 2.600 kcal and 70 g protein a day.",
      ),
    ).toBeInTheDocument();
    const body = region("Body stats");
    expect(within(body).getByText("Waist/height")).toBeInTheDocument();
    expect(within(body).getByText("Waist 86 cm (measured Oct 20)")).toBeInTheDocument();
    expect(within(body).getByRole("img", { name: /^BMI 25,7, obese\. Down / })).toBeInTheDocument();
    const strength = region("Strength");
    expect(within(strength).getByRole("heading", { name: squat })).toBeInTheDocument();
    expect(within(strength).getByText("Next session: 62,5 kg × 6–10 reps")).toBeInTheDocument();
    const weight = region("Weight");
    expect(within(weight).getByText(averageLine("Average weight 78,7 kg"))).toBeInTheDocument();
    expect(
      within(weight).getByRole("button", { name: "Learn about average weight" }),
    ).toBeInTheDocument();
    expect(
      await within(region("Measurements")).findByText("Couldn't load measurements."),
    ).toBeInTheDocument();
    // Every word Forge writes on these cards is English. The weight card's average note and rate
    // come from Hôm nay's WeightCard, translated there, so that card is left out.
    for (const name of [
      "Your week",
      "Past week",
      "Food by day",
      "Body stats",
      "Strength",
      "Measurements",
    ])
      expect(region(name).textContent, name).not.toMatch(VI_MARKS);
  } finally {
    setLangForTest("vi");
    vi.useRealTimers();
  }
});

describe("Tuần qua's sessions row says why", () => {
  const row = async (sessions: WeekCheck["sessions"], flaggedDays = 0) => {
    openProgress({ ...EMPTY, weekCheck: { ...EMPTY.weekCheck, sessions, flaggedDays } });
    return screen.findByRole("region", { name: "Tuần qua" });
  };

  it("does not judge the days before a new program, nor call that week done", async () => {
    const week = await row({ mark: "unknown", done: 0, planned: 4, newProgram: true });
    expect(
      within(week).getByText("Đã tập 0 buổi. Giáo án mới bắt đầu nên chưa đủ ngày để chấm."),
    ).toBeInTheDocument();
    expect(within(week).queryByText(/tập ít buổi hơn/)).toBeNull();
    expect(within(week).queryByText(/Tuần qua bạn làm đủ cả/)).toBeNull();
    cleanup();
    // A first session in a new program's first days: enough, and it says for what.
    const early = await row({ mark: "ok", done: 1, planned: 4, newProgram: true });
    expect(
      within(early).getByText("Đã tập 1 buổi, kế hoạch 4 buổi: đủ cho những ngày giáo án đã chạy."),
    ).toBeInTheDocument();
  });

  it("reads a sick day's lowered target and a short week apart", async () => {
    let week = await row({ mark: "ok", done: 2, planned: 4 }, 1);
    expect(
      within(week).getByText(
        "Đã tập 2 buổi, kế hoạch 4 buổi. Có 1 ngày khác thường nên không tính là thiếu.",
      ),
    ).toBeInTheDocument();
    cleanup();
    week = await row({ mark: "low", done: 0, planned: 4 }, 1);
    expect(within(week).getByText("Chưa tập buổi nào, kế hoạch 4 buổi.")).toBeInTheDocument();
    expect(within(week).getByText(/tập ít buổi hơn kế hoạch/)).toBeInTheDocument();
    cleanup();
    week = await row({ mark: "unknown", done: 0, planned: 4 }, 7);
    expect(within(week).queryByText(/Tuần qua bạn làm đủ cả/)).toBeNull();
  });

  it("counts more sessions than planned in plain words, in English too", async () => {
    let week = await row({ mark: "ok", done: 5, planned: 4 });
    expect(within(week).getByText("Đã tập 5 buổi, kế hoạch 4 buổi: đủ.")).toBeInTheDocument();
    cleanup();
    setLangForTest("en");
    openProgress({
      ...EMPTY,
      weekCheck: { ...EMPTY.weekCheck, sessions: { mark: "ok", done: 5, planned: 4 } },
    });
    week = await screen.findByRole("region", { name: "Past week" });
    expect(within(week).getByText("Workouts: 5 done, 4 planned: on target.")).toBeInTheDocument();
    setLangForTest("vi");
  });
});
