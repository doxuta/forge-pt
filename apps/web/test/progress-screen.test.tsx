import { explain } from "@forge/content";
import type { ProgressView, WeighIn } from "@forge/engine";
import { fireEvent, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { chartPoints } from "../src/components/LineChart.tsx";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { HIDE_NUMBERS_KEY } from "../src/lib/hideNumbers.ts";
import { mockFetch, renderAt } from "./utils.tsx";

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
  body: { bmi: 24.2, bmiBand: "over", whtr: null, waistCm: null, waistDay: null },
  waist: [],
  lifts: [],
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
  body: { bmi: 26.1, bmiBand: "obese", whtr: 0.5, waistCm: 86, waistDay: "2026-10-20" },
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
  const sheet = await screen.findByRole("dialog", { name: "Vì sao?" });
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
  expect(
    within(weight).getByText("Cân xu hướng 78,7 kg, giảm 0,47 kg mỗi tuần"),
  ).toBeInTheDocument();
  expect(
    within(weight).getByText(
      "Nếu bám chỉ tiêu, sau 8 tuần cân xu hướng có thể ở khoảng 74,3–78,9 kg.",
    ),
  ).toBeInTheDocument();
  expect(document.body.textContent).not.toMatch(/vào ngày/);
  fireEvent.click(within(weight).getByRole("button", { name: "Vì sao cân xu hướng?" }));
  expect(await sheetTitles()).toEqual([
    explain({ ruleId: "weight.trend" }).titleVi,
    explain({ ruleId: "progress.weight_band" }).titleVi,
  ]);
});

it("says the trend is flat and explains a missing projection", async () => {
  openProgress({ ...FULL, rateKgPerWeek: 0, projection: null });
  expect(await screen.findByText("Cân xu hướng 78,7 kg, gần như không đổi")).toBeInTheDocument();
  expect(
    screen.getByText(
      /^Chưa có dự báo: Forge chỉ dự báo khi đang dùng mức duy trì học từ ít nhất 3 tuần cân đều/,
    ),
  ).toBeInTheDocument();
  const chart = screen.getByRole("img", { name: "Biểu đồ cân nặng 12 tuần" });
  expect(chart.querySelector("polygon")).toBeNull();
});

it("shows the trend without a rate while the 14-day rate is unknown", async () => {
  openProgress({ ...FULL, rateKgPerWeek: null });
  expect(await screen.findByText("Cân xu hướng 78,7 kg")).toBeInTheDocument();
});

it("asks for three weigh-ins before showing a trend", async () => {
  openProgress({ ...EMPTY, weighIns: weighIns(2) });
  expect(await screen.findByText("Cần 3 lần cân để có xu hướng.")).toBeInTheDocument();
  expect(screen.queryByRole("img", { name: "Biểu đồ cân nặng 12 tuần" })).not.toBeInTheDocument();
});

it("renders an empty progress without crashing", async () => {
  openProgress(EMPTY);
  expect(await screen.findByText("Cần 3 lần cân để có xu hướng.")).toBeInTheDocument();
  expect(
    screen.getByText("Tập vài buổi có bài chính để thấy xu hướng sức mạnh."),
  ).toBeInTheDocument();
  expect(screen.getByText("BMI 24,2 (thừa cân)")).toBeInTheDocument();
  expect(screen.getByText("Đo vòng eo để xem tỉ lệ eo/chiều cao.")).toBeInTheDocument();
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Về màn Hôm nay" })).toHaveAttribute("href", "/");
});

it("shows BMI with the Vietnamese band and WHtR", async () => {
  openProgress();
  const body = await screen.findByRole("region", { name: "Chỉ số cơ thể" });
  expect(within(body).getByText("BMI 26,1 (béo phì)")).toBeInTheDocument();
  expect(within(body).getByText("Eo/chiều cao 0,5 (nên dưới 0,5)")).toBeInTheDocument();
  fireEvent.click(within(body).getByRole("button", { name: "Vì sao các chỉ số này?" }));
  expect(await sheetTitles()).toEqual([
    explain({ ruleId: "body.measures" }).titleVi,
    explain({ ruleId: "body.waist" }).titleVi,
  ]);
});

it("lists a lift's e1RM, next target and the expected range", async () => {
  openProgress();
  const strength = await screen.findByRole("region", { name: "Sức mạnh" });
  expect(within(strength).getByText("Đẩy ngực ngang: e1RM gần nhất 80 kg")).toBeInTheDocument();
  expect(within(strength).getByText("Buổi tới: 62,5 kg × 6–10 lần")).toBeInTheDocument();
  expect(
    within(strength).getByText(
      "Dải tham khảo với trình độ của bạn: e1RM tăng 1–4% mỗi 4 tuần nếu tập đều; mỗi người một khác. Khi đang giảm cân, giữ được mức tạ đã là kết quả tốt.",
    ),
  ).toBeInTheDocument();
  const chart = within(strength).getByRole("img", { name: /^Xu hướng e1RM/ });
  expect(chart).toHaveAccessibleName("Xu hướng e1RM Đẩy ngực ngang");
  expect(chart.innerHTML).not.toContain("NaN");
  // UX-2: the scale is labelled; UX-1: the points are drawn as dots too
  expect(chart.textContent).toBe("78,7 kg80 kg");
  expect(chart.querySelectorAll("circle")).toHaveLength(2);
  fireEvent.click(within(strength).getByRole("button", { name: "Vì sao? – Đẩy ngực ngang" }));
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
  expect(within(strength).getByText("Đẩy ngực ngang: e1RM gần nhất 80 kg")).toBeInTheDocument();
  expect(within(strength).queryByRole("img")).not.toBeInTheDocument();
  expect(
    within(strength).getByText("Cần thêm buổi tập bài này để vẽ xu hướng."),
  ).toBeInTheDocument();
});

it("explains the strength range and says when the next load needs calibrating", async () => {
  openProgress({
    ...FULL,
    goal: "gain",
    level: "advanced",
    lifts: [{ ...FULL.lifts[0]!, next: { loadKg: null, reps: [6, 10], reasons: [] } }],
  });
  const strength = await screen.findByRole("region", { name: "Sức mạnh" });
  expect(within(strength).getByText("Buổi tới: hiệu chỉnh mức tạ")).toBeInTheDocument();
  expect(
    within(strength).getByText(
      "Dải tham khảo với trình độ của bạn: e1RM tăng 0–1,5% mỗi 4 tuần nếu tập đều; mỗi người một khác.",
    ),
  ).toBeInTheDocument();
  fireEvent.click(within(strength).getByRole("button", { name: "Vì sao kỳ vọng này?" }));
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
    expect(region(name).querySelector("svg")).toBeNull();
  }
  expect(within(region("Cân nặng")).getByText("Đã ẩn số cân nặng.")).toBeInTheDocument();
  expect(within(region("Chỉ số cơ thể")).getByText("Đã ẩn chỉ số cơ thể.")).toBeInTheDocument();
  expect(strength.textContent).toContain("80 kg");
  fireEvent.click(screen.getByRole("button", { name: "Hiện số" }));
  expect(await screen.findByText("BMI 26,1 (béo phì)")).toBeInTheDocument();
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
