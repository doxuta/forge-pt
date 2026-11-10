import { EXERCISES, FULL_GYM } from "@forge/content";
import {
  analyzeBody,
  type BodyAnalysisInput,
  type FocusView,
  type InBodyScan,
  type Muscle,
  type ProgressView,
} from "@forge/engine";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
// The server's own focus, run on the same data: what GET /api/body/analysis would send.
import { focusFor } from "../../api/src/training/focus.ts";
import type { BodyAnalysisView } from "../src/data/analysis.ts";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { HIDE_NUMBERS_KEY, withoutNumbers } from "../src/lib/hideNumbers.ts";
import { setLangForTest } from "../src/lib/i18n.ts";
import { whatAndWhy } from "../src/routes/_app.phan-tich.tsx";
import { bodiesOf, mockFetch, pathOf, renderAt } from "./utils.tsx";

// The owner's case of addendum §15: his InBody270 sheet of 3 Nov 2026 20:19 with its April strip,
// and five tape sites of the same day. The page gets what the server would send: the engine's own
// analysis of that data, never hand-copied numbers.
const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };
const NOV: InBodyScan = {
  id: "nov",
  measuredAt: "2026-11-03T20:19:00+07:00",
  device: "InBody270",
  weightKg: 56.1,
  smmKg: 28.5,
  pbf: 9.9,
  bodyFatKg: 5.6,
  totalBodyWaterL: 37.1,
  proteinKg: 10.1,
  mineralKg: 3.3,
  fatFreeKg: 50.5,
  bmrKcal: 1462,
  visceralLevel: 1,
  waistHip: 0.8,
  score: 71,
  smi: 7.4,
  lean: {
    rightArm: { kg: 2.63, pct: 98.4 },
    leftArm: { kg: 2.71, pct: 101.5 },
    trunk: { kg: 22.6, pct: 106.3 },
    rightLeg: { kg: 8.32, pct: 112.1 },
    leftLeg: { kg: 8.21, pct: 110.7 },
  },
  fat: {
    rightArm: { kg: 0.2, pct: 41.9 },
    leftArm: { kg: 0.2, pct: 35.7 },
    trunk: { kg: 1.9, pct: 46.5 },
    rightLeg: { kg: 1.1, pct: 67 },
    leftLeg: { kg: 1.1, pct: 66 },
  },
};
const APR: InBodyScan = {
  id: "apr",
  measuredAt: "2026-04-22T16:14:00+07:00",
  device: null,
  weightKg: 57,
  smmKg: 29.9,
  pbf: 7.2,
  bodyFatKg: null,
  totalBodyWaterL: null,
  proteinKg: null,
  mineralKg: null,
  fatFreeKg: null,
  bmrKcal: null,
  visceralLevel: null,
  waistHip: null,
  score: null,
  smi: null,
  lean: null,
  fat: null,
};
const DAY = "2026-11-03";
const tape = (cm: number) => [{ day: DAY, cm }];
// ulppl5 at 60 minutes with a full gym (§14.3).
const BASE = {
  chest: 10,
  triceps: 9.5,
  biceps: 11,
  lats: 12,
  upper_back: 11.5,
  side_delts: 10.5,
  rear_delts: 7.5,
  quads: 11,
  glutes: 12,
  hamstrings: 11,
  calves: 6,
  abs: 6,
};
const INPUT: BodyAnalysisInput = {
  today: "2026-11-04",
  profile: {
    sex: "male",
    age: 23,
    heightCm: 172,
    goal: "gain",
    level: "intermediate",
    ratePctPerWeek: 0.25,
    daysPerWeek: 5,
    minutesPerSession: 60,
  },
  scans: [NOV, APR],
  girths: { chest: tape(82), waist: tape(73), hip: tape(89), arm: tape(31), wrist: tape(15) },
  weighIns: [],
  foodDays: [],
  sleep: [],
  steps: { avg: null, prevAvg: null },
  targets: {
    targetKcal: 2500,
    maintenanceKcal: 2400,
    status: "calibrating",
    weekChange: null,
    macros: {
      proteinG: 112,
      proteinGPerKg: 2,
      proteinPerMealG: 22,
      fatG: 75,
      carbG: 380,
      fiberG: 35,
      fiberMinG: 21,
    },
  },
  training: { programStart: "2026-10-28", weeks: [], rir: [], basePlanned: BASE, lifts: [] },
};
/** The week's focus for `input`: Forge's choice (null) or the owner's muscles, on 4 Nov 2026. */
const focusView = (
  input: BodyAnalysisInput,
  focusMuscles: Muscle[] | null = null,
  since = "2026-11-04",
): FocusView =>
  focusFor({
    today: input.today,
    monday: "2026-11-02",
    mondays: ["2026-11-02"],
    profile: { sex: "male", heightCm: 172, focusMuscles, focusSince: focusMuscles && since },
    scans: input.scans,
    girths: input.girths,
    // ulppl5 at 60 minutes with a full gym and no history (§14.3).
    neutral: {
      templateKey: "ulppl5",
      slotKey: "upper",
      level: "intermediate",
      goal: "gain",
      minutesAvailable: 60,
      equipment: FULL_GYM,
      catalog: EXERCISES,
      lastPerformance: new Map(),
      lastExerciseForItem: new Map(),
      declaredLoads: new Map(),
      painFlags: new Set(),
      plyoSessionsThisWeek: 0,
      hoursSinceLastSport: null,
      deloadReason: null,
      breakDays: null,
      moderateOnly: false,
      stallActions: new Map(),
    },
    basePlanned: BASE,
    recent: [],
    sickWithin7: false,
    hardTwoOfThree: false,
    sleepMean7: null,
  });
const VIEW: BodyAnalysisView = { analysis: analyzeBody(INPUT), focus: focusView(INPUT) };
/** The owner's pick of §15.8, saved today: the first week, at 2 sets each. */
const OWNED: BodyAnalysisView = {
  ...VIEW,
  focus: focusView(INPUT, ["chest", "triceps", "biceps"]),
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-04T03:00:00Z") });
});
afterEach(() => {
  vi.useRealTimers();
  setLangForTest("vi");
  localStorage.removeItem(HIDE_NUMBERS_KEY);
});

function open(
  path = "/phan-tich",
  view: BodyAnalysisView | [number, unknown] = VIEW,
  routes: Parameters<typeof mockFetch>[0] = {},
) {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: { sex: "male" } }],
    "/api/body/analysis": Array.isArray(view) ? (view as [number, unknown]) : [200, view],
    "/api/progress": [200, PROGRESS],
    "/api/body": [
      200,
      { today: "2026-11-04", cadenceDays: 7, due: false, lastDay: DAY, series: {}, readings: [] },
    ],
    ...routes,
  });
  return { ...renderAt(path), fetchMock };
}
const section = async (name: string) =>
  within((await screen.findByRole("region", { name })) as HTMLElement);
const text = (el: HTMLElement) => el.textContent ?? "";
/**
 * The full text behind a short reading: taps its "Xem cách tính", hands the sheet to `read`, then
 * closes it. `name` is the reading's title (the sheet's name too).
 */
async function how(
  scope: ReturnType<typeof within>,
  name: string,
  read: (sheet: ReturnType<typeof within>, all: string) => void,
) {
  fireEvent.click(scope.getByRole("button", { name: `Xem cách tính: ${name}` }));
  const dialog = await screen.findByRole("dialog", { name });
  read(within(dialog), text(dialog));
  fireEvent.click(within(dialog).getByRole("button", { name: "Đóng" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name })).toBeNull());
}
const CEILINGS = "Mức tối đa theo khung xương";

it("reads the owner's body as §15 says: frame, ceilings, muscle and fat, balance, the change", async () => {
  open();
  expect(await screen.findByRole("heading", { level: 1, name: "Phân tích cơ thể" })).toBeVisible();

  // 1. The summary: a headline with no digit, no priority applied, Forge's suggestions.
  const summary = await section("Tóm tắt");
  expect(
    summary.getByText("Chưa có phần ăn dư để xây cơ; lượng cơ dưới trung bình."),
  ).toBeInTheDocument();
  expect(summary.getByText("Chưa có nhóm ưu tiên")).toBeInTheDocument();
  expect(summary.getByText("Forge gợi ý: Tay sau, tay trước.")).toBeInTheDocument();
  expect(summary.getByText("Chờ đo cổ chân: Ngực.")).toBeInTheDocument();

  // §15.1 a small frame, both tables agreeing; §15.2 the ceilings.
  const frame = await section("Khung xương và mức tối đa");
  expect(frame.getByText("Khung xương nhỏ")).toBeInTheDocument();
  // On the screen: the title and the first sentence. The figures wait behind "Xem cách tính".
  expect(
    frame.getByText("Cổ tay nhỏ so với chiều cao nên khung xương của bạn thuộc loại nhỏ."),
  ).toBeInTheDocument();
  expect(frame.queryByText(/11,47/)).toBeNull();
  await how(frame, "Khung xương nhỏ", (sheet, all) => {
    expect(all).toContain("172 cm chia cổ tay 15 cm được 11,47");
    expect(sheet.getByText("Mức chắc chắn: khá chắc")).toBeInTheDocument();
  });
  const arm = frame.getByRole("meter", { name: "Bắp tay so với mức tối đa" });
  expect(arm).toHaveAttribute("aria-valuenow", "79");
  expect(arm).toHaveAttribute("aria-valuetext", "78,9%");
  expect(arm.querySelector("[data-fill]")).toHaveStyle({ width: "78.9%" });
  expect([...arm.querySelectorAll("[data-tick]")].map((x) => x.getAttribute("data-tick"))).toEqual([
    "90",
    "95",
  ]);
  // One table for every site: its name and girth, the marks said once, and never the same
  // sentence five times on the screen.
  expect(text(arm.previousElementSibling as HTMLElement)).toBe("Bắp tay · 31 cm78,9%");
  expect(frame.getAllByText("Vạch: 90% và 95% mức tối đa.")).toHaveLength(1);
  expect(frame.queryByText(/mức tối đa 39,3 cm/)).toBeNull();
  await how(frame, CEILINGS, (sheet) => {
    expect(
      sheet.getByRole("heading", { name: "Bắp tay còn nhiều chỗ để lớn" }),
    ).toBeInTheDocument();
    expect(sheet.getByText(/bằng khoảng 79% mức tối đa 39,3 cm/)).toBeInTheDocument();
    expect(sheet.getByText(/Đích dài hạn 90% là khoảng 35,4 cm/)).toBeInTheDocument();
    expect(sheet.getByText(/khoảng 73–77%/)).toBeInTheDocument();
  });
  // The chest ceiling is a range while the ankle is estimated, the range drawn faded.
  const chest = frame.getByRole("meter", { name: "Ngực so với mức tối đa" });
  expect(chest).toHaveAttribute("aria-valuetext", "72,7–76,7%");
  expect(chest.querySelector("[data-range]")).not.toBeNull();
  expect(frame.getAllByText(/ước tính: chưa đo cổ chân/).length).toBeGreaterThan(0);
  expect(frame.getByText("Cổ: chưa đo")).toBeInTheDocument();
  expect(frame.getByText("Khối nạc còn xa mức tối đa")).toBeInTheDocument();
  await how(frame, "Khối nạc còn xa mức tối đa", (_sheet, all) =>
    expect(all).toMatch(/khoảng 68–73%/),
  );

  // §15.3 muscle and fat.
  const mass = await section("Lượng cơ và mỡ");
  expect(
    mass.getByRole("meter", { name: "Chỉ số khối nạc so với người cùng tuổi" }),
  ).toHaveAttribute("aria-valuenow", "21");
  expect(mass.getByText("Lượng cơ dưới trung bình")).toBeInTheDocument();
  expect(
    mass.getByText("So với nam cùng tuổi, lượng cơ của bạn dưới trung bình."),
  ).toBeInTheDocument();
  await how(mass, "Lượng cơ dưới trung bình", (_sheet, all) => {
    expect(all).toMatch(/FFMI\) 17,1, cao hơn khoảng 21% nam 20–29 tuổi/);
    expect(all).toMatch(/cần thêm khoảng 4,5 kg nạc, lên mức khá cần thêm khoảng 8,7 kg/);
  });
  await how(mass, "Cơ tay chân ở mức trung bình", (_sheet, all) =>
    expect(all).toMatch(/\(SMI\) 7,4 kg\/m²/),
  );
  await how(mass, "Mỡ trong khoảng khỏe mạnh", (_sheet, all) => {
    expect(all).toMatch(/Mỡ 9,9%, thấp hơn mức thường gặp \(khoảng 13,5%\)/);
    expect(all).toMatch(/Mỡ nội tạng mức 1\./);
  });

  // §15.4 balance: arms against legs from an evening scan, left and right, the chest waiting.
  const balance = await section("Cân đối");
  expect(balance.getByText("Có thể tay đang kém chân")).toBeInTheDocument();
  await how(balance, "Có thể tay đang kém chân", (_sheet, all) => {
    expect(all).toMatch(/Cơ tay khoảng 100%, chân 111%.*chênh 11,5 điểm/);
    expect(all).toMatch(/buổi tối/);
  });
  expect(balance.getByText("Hai bên trái phải cân đối")).toBeInTheDocument();
  expect(balance.getByText("Có thể ngực đang kém nhất")).toBeInTheDocument();
  await how(balance, "Có thể ngực đang kém nhất", (_sheet, all) =>
    expect(all).toMatch(/cổ chân của bạn từ khoảng 19,4 cm trở lên/),
  );

  // §15.5 the 28 weeks between scans: possibly a little muscle lost, energy near balance.
  const change = await section("Thay đổi giữa hai lần InBody");
  expect(change.getByText("Có thể đã giảm một ít cơ, chưa chắc")).toBeInTheDocument();
  const row = (name: string) =>
    text(change.getByRole("rowheader", { name }).closest("tr") as HTMLElement);
  expect(row("Cơ xương")).toBe("Cơ xương-1,4 kgcó thể");
  expect(row("Khối nạc")).toBe("Khối nạc-2,4 kgvượt sai số máy");
  expect(row("Mỡ cơ thể")).toBe("Mỡ cơ thể+1,5 kgcó thể");
  expect(row("Tỉ lệ mỡ")).toBe("Tỉ lệ mỡ+2,7 điểmcó thể");
  expect(row("Cân nặng")).toBe("Cân nặng-0,9 kg");
  expect(change.getByText("Năng lượng tích trữ: khoảng +50 kcal/ngày.")).toBeInTheDocument();
  await how(change, "Có thể đã giảm một ít cơ, chưa chắc", (_sheet, all) => {
    expect(all).toMatch(/không phải do ăn thiếu/);
    expect(all).toMatch(/Mỡ vẫn trong khoảng khỏe mạnh nên phần mỡ tăng không đáng lo/);
  });
});

it("lists what to measure next in §15.9's order, each a way straight to it", async () => {
  const { router } = open();
  const next = await section("Cần đo, ghi thêm");
  const rows = next.getAllByRole("button").map(text);
  expect(rows).toHaveLength(8);
  expect(rows[0]).toMatch(/^Đo cổ chân/);
  expect(rows[1]).toMatch(/^Đo cổ và bắp chân/);
  expect(rows[2]).toMatch(/^Đo đùi/);
  expect(rows[3]).toMatch(/^Đo lại InBody buổi sáng trước 10 giờ/);
  expect(rows[4]).toMatch(/^Cân ít nhất 4 buổi sáng/);
  expect(rows[5]).toMatch(/^Ghi ăn ít nhất 4 ngày/);
  expect(rows[6]).toMatch(/^Ghi giờ ngủ/);
  // Each row is what to do, then why under it: the line is cut at its first colon, semicolon or stop.
  expect(rows[7]).toBe(
    "Lần so cơ, mỡ tiếp theo trên InBodyKhoảng 26/01/2027. Đo buổi sáng trước 10 giờ, chưa ăn, chưa tập, đã đi vệ sinh, cùng máy InBody270.",
  );
  expect(whatAndWhy("Đo cổ tay: Forge cần nó để biết khung xương.")).toEqual([
    "Đo cổ tay",
    "Forge cần nó để biết khung xương.",
  ]);
  expect(whatAndWhy("Cân ít nhất 4 buổi sáng mỗi tuần; sau 4 tuần Forge mới nói được.")).toEqual([
    "Cân ít nhất 4 buổi sáng mỗi tuần",
    "Sau 4 tuần Forge mới nói được.",
  ]);
  // No break: the whole line is the thing to do, and a decimal comma never cuts it.
  expect(whatAndWhy("Ghi giờ ngủ ít nhất 4 đêm, mỗi đêm 7,5 giờ.")).toEqual([
    "Ghi giờ ngủ ít nhất 4 đêm, mỗi đêm 7,5 giờ.",
    "",
  ]);
  // The orange is kept for what changes data: these rows lead to it in the label colour.
  for (const row of next.getAllByRole("button")) expect(row.className).not.toMatch(/text-ink/);

  fireEvent.click(next.getByRole("button", { name: /^Ghi giờ ngủ/ }));
  expect(await screen.findByRole("dialog")).toBeInTheDocument();
  fireEvent.click(next.getByRole("button", { name: /^Đo cổ chân/ }));
  // Số đo opens on the ankle, its first field ready.
  await waitFor(() => expect(router.state.location.href).toBe("/so-do?vong=ankle"));
  await waitFor(() => expect(document.activeElement?.id).toBe("ankle-0"));
  router.history.back();
  fireEvent.click((await section("Cần đo, ghi thêm")).getByRole("button", { name: /^Ghi ăn/ }));
  await waitFor(() => expect(router.state.location.href).toBe("/?ghi=an"));
});

it("reads the analysis again after a night logged from its own sleep row", async () => {
  const { fetchMock } = open("/phan-tich", VIEW, {
    "/api/sleep": [
      200,
      { sleep: { day: "2026-11-04", bedTime: "23:00", wakeTime: "06:30", minutes: 450 } },
    ],
  });
  const reads = () => fetchMock.mock.calls.filter(([u]) => pathOf(u) === "/api/body/analysis");
  const next = await section("Cần đo, ghi thêm");
  expect(reads()).toHaveLength(1);
  fireEvent.click(next.getByRole("button", { name: /^Ghi giờ ngủ/ }));
  fireEvent.click(await screen.findByRole("button", { name: "Lưu giấc ngủ" }));
  await waitFor(() => expect(reads()).toHaveLength(2));
});

it("says the ceiling may include fat when Forge has no fat data, not that it does", async () => {
  const input = { ...INPUT, scans: [], girths: { wrist: tape(15), arm: tape(31) } };
  open("/phan-tich", { analysis: analyzeBody(input), focus: focusView(input) });
  const frame = await section("Khung xương và mức tối đa");
  expect(frame.getByText("có thể tính cả mỡ")).toBeInTheDocument();
  expect(frame.queryByText(/đang tính cả mỡ/)).toBeNull();
});

it("opens the InBody sheet and Hôm nay's weigh-in from their rows", async () => {
  const { router } = open();
  const next = await section("Cần đo, ghi thêm");
  fireEvent.click(next.getByRole("button", { name: /^Lần so cơ, mỡ tiếp theo/ }));
  await waitFor(() => expect(router.state.location.href).toBe("/inbody?them=1"));
  router.history.back();
  fireEvent.click(
    (await section("Cần đo, ghi thêm")).getByRole("button", { name: /^Cân ít nhất/ }),
  );
  await waitFor(() => expect(router.state.location.href).toBe("/?ghi=can-nang"));
});

it("says why muscle is not coming yet, with the data behind it and the four conditions", async () => {
  const { router } = open();
  const why = await section("Vì sao chưa lên cơ");
  // §15.6: energy first, from the long window between the two scans.
  expect(why.getByText("Chưa có phần ăn dư để xây cơ")).toBeInTheDocument();
  expect(why.getByText(/^Cân gần như đứng yên nên không có phần ăn dư/)).toBeInTheDocument();
  const chips = within(why.getByRole("list", { name: "Điều kiện để tăng cơ" }));
  expect(chips.getAllByRole("listitem").map(text)).toEqual([
    "Cân tăng đúng nhịp: chưa đạt",
    "Đạm đủ: chưa đủ số liệu",
    "Ngủ từ 7 giờ: chưa đủ số liệu",
    "Tập đủ buổi: chưa đủ số liệu",
  ]);
  // What it aims for (§15 item 7), and the numbers behind the faster rate.
  expect(why.getByText("Đạm: tối thiểu 90 g, nên nhắm 112 g mỗi ngày.")).toBeInTheDocument();
  expect(
    why.getByText("Nhịp tăng cân: 0,25%/tuần, khoảng 0,14 kg/tuần (0,61 kg/tháng)."),
  ).toBeInTheDocument();
  expect(
    why.getByText(
      "Nếu đổi sang 0,5%/tuần: khoảng 0,28 kg/tuần. Mỗi kg cân tăng có khoảng 0,37 kg là cơ xương.",
    ),
  ).toBeInTheDocument();
  // The card behind it.
  fireEvent.click(why.getByRole("button", { name: "Cách Forge tìm lý do chưa lên cơ" }));
  const sheet = within(await screen.findByRole("dialog"));
  expect(sheet.getByText(/^Để tăng cơ cần đủ bốn thứ/)).toBeInTheDocument();
  fireEvent.click(sheet.getByRole("button", { name: "Đóng" }));
  // The 0.5 %/week rate is offered, never applied: Cài đặt changes it.
  fireEvent.click(
    why.getByRole("button", { name: "Đổi nhịp tăng cân sang 0,5%/tuần trong Cài đặt" }),
  );
  await waitFor(() => expect(router.state.location.href).toBe("/cai-dat#muc-tieu"));
  router.history.back();
  // The two scans behind the energy line.
  fireEvent.click(
    (await section("Vì sao chưa lên cơ")).getByRole("button", { name: "Xem phiếu InBody" }),
  );
  await waitFor(() => expect(router.state.location.href).toBe("/inbody"));
});

it("masks what a gain aims for under Ẩn số", async () => {
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  open("/phan-tich", VIEW, { "/api/profile": [200, { profile: { sex: "male", goal: "gain" } }] });
  const why = await section("Vì sao chưa lên cơ");
  expect(
    await why.findByText("Đạm: tối thiểu ••• g, nên nhắm ••• g mỗi ngày."),
  ).toBeInTheDocument();
  expect(
    why.getByText("Nhịp tăng cân: •••%/tuần, khoảng ••• kg/tuần (••• kg/tháng)."),
  ).toBeInTheDocument();
  expect(why.queryByText(/0,14|0,61|0,28|0,37|112/)).toBeNull();
});

it("shows no protein level for a kidney target: it is a ceiling", async () => {
  const macros = { ...INPUT.targets.macros, proteinG: 45, proteinGPerKg: 0.8 };
  const kidney = { ...INPUT, targets: { ...INPUT.targets, macros } };
  open(
    "/phan-tich",
    { analysis: analyzeBody(kidney), focus: focusView(kidney) },
    { "/api/profile": [200, { profile: { sex: "male", goal: "gain" } }] },
  );
  const page = await section("Vì sao chưa lên cơ");
  expect(await page.findByText(/^Calo:/)).toBeInTheDocument();
  expect(page.queryByText(/^Đạm:/)).toBeNull();
});

it("keeps the conditions whole under Ẩn số, and leaves out weight for another goal", async () => {
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  open("/phan-tich", VIEW, { "/api/profile": [200, { profile: { sex: "male", goal: "lose" } }] });
  const why = await section("Vì sao chưa lên cơ");
  expect(why.getByText("Chưa có phần ăn dư để xây cơ")).toBeInTheDocument();
  expect(why.queryByText(/195|3,9|0,25/)).toBeNull();
  const chips = within(why.getByRole("list", { name: "Điều kiện để tăng cơ" }));
  await waitFor(() =>
    expect(chips.getAllByRole("listitem").map(text)).toEqual([
      "Đạm đủ: chưa đủ số liệu",
      "Ngủ từ 7 giờ: chưa đủ số liệu",
      "Tập đủ buổi: chưa đủ số liệu",
    ]),
  );
});

it("opens the cards behind a section", async () => {
  open();
  const frame = await section("Khung xương và mức tối đa");
  fireEvent.click(
    frame.getByRole("button", { name: "Tìm hiểu thêm về khung xương và mức tối đa" }),
  );
  const sheet = within(await screen.findByRole("dialog"));
  expect(sheet.getByText("Khung xương")).toBeInTheDocument();
  expect(sheet.getByText("Mức tối đa theo khung xương")).toBeInTheDocument();
  // The owner's ratio fills the frame card's sentence.
  expect(sheet.getByText(/Chiều cao của bạn chia cho cổ tay được 11,47/)).toBeInTheDocument();
});

it("keeps titles and drops the owner's numbers under Ẩn số", async () => {
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  open();
  const frame = await section("Khung xương và mức tối đa");
  expect(frame.getByText("Khung xương nhỏ")).toBeInTheDocument();
  expect(frame.queryByText(/11,47/)).toBeNull();
  expect(frame.queryByText(/39,3/)).toBeNull();
  // The bar keeps its 90 and 95 marks, loses its fill and its value.
  const arm = frame.getByRole("meter", { name: "Bắp tay so với mức tối đa" });
  expect(arm).not.toHaveAttribute("aria-valuenow");
  expect(arm).toHaveAttribute("aria-valuetext", "Đã ẩn số");
  expect(arm.querySelector("[data-fill]")).toBeNull();
  expect(arm.querySelectorAll("[data-tick]")).toHaveLength(2);
  // The girth beside a site's name goes too.
  expect(text(arm.previousElementSibling as HTMLElement)).toBe("Bắp tay · ••• cm•••");
  // The sentences without a figure stand: the first on the screen, the other in the sheet.
  expect(
    frame.getByText("Cổ tay nhỏ so với chiều cao nên khung xương của bạn thuộc loại nhỏ."),
  ).toBeInTheDocument();
  await how(frame, "Khung xương nhỏ", (sheet, all) => {
    expect(
      sheet.getByText(
        "Khung nhỏ không cản việc tăng cơ: nó chỉ làm mức tối đa của bạn thấp hơn người khung to cùng chiều cao.",
      ),
    ).toBeInTheDocument();
    expect(all).not.toMatch(/11,47/);
  });
  await how(frame, CEILINGS, (sheet, all) => {
    expect(
      sheet.getByRole("heading", { name: "Bắp tay còn nhiều chỗ để lớn" }),
    ).toBeInTheDocument();
    expect(all).not.toMatch(/39,3/);
  });

  const mass = await section("Lượng cơ và mỡ");
  expect(mass.getByText("Lượng cơ dưới trung bình")).toBeInTheDocument();
  expect(mass.queryByText(/17,1|9,9|7,4/)).toBeNull();
  expect(mass.getByRole("meter")).not.toHaveAttribute("aria-valuenow");

  const change = await section("Thay đổi giữa hai lần InBody");
  expect(
    text(change.getByRole("rowheader", { name: "Cơ xương" }).closest("tr") as HTMLElement),
  ).toBe("Cơ xương••• kgcó thể");
  expect(change.getByText("Năng lượng tích trữ: khoảng ••• kcal/ngày.")).toBeInTheDocument();
  // Not body numbers: the next comparison's date stays.
  expect((await section("Cần đo, ghi thêm")).getByText(/26\/01\/2027/)).toBeInTheDocument();
  for (const f of VIEW.analysis.findings) expect(f.title.vi).not.toMatch(/\d/);
});

it("speaks English when English is on", async () => {
  setLangForTest("en");
  open();
  expect(await screen.findByRole("heading", { level: 1, name: "Body analysis" })).toBeVisible();
  const summary = await section("Summary");
  expect(
    summary.getByText("No surplus to build muscle yet; muscle is below average."),
  ).toBeInTheDocument();
  expect(summary.getByText("No priority muscles yet")).toBeInTheDocument();
  expect(summary.getByText("Forge suggests: Triceps, biceps.")).toBeInTheDocument();
  const priorities = await section("Priorities");
  expect(priorities.getByText("No priority muscle picked yet")).toBeInTheDocument();
  fireEvent.click(priorities.getByRole("button", { name: "Choose priority muscles" }));
  const sheet = within(await screen.findByRole("dialog", { name: "Choose priority muscles" }));
  expect(sheet.getByRole("button", { name: "Triceps (suggested)" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(sheet.getByRole("button", { name: "Let Forge choose" })).toBeInTheDocument();
  fireEvent.click(sheet.getByRole("button", { name: "Close" }));
  const frame = await section("Frame and ceiling");
  expect(frame.getByText("Small frame")).toBeInTheDocument();
  expect(frame.getByRole("meter", { name: "Arm against its ceiling" })).toBeInTheDocument();
  expect(await section("Change between two InBody scans")).toBeTruthy();
  const why = await section("Why muscle isn't coming yet");
  expect(why.getByText("No surplus to build muscle yet")).toBeInTheDocument();
  const chips = within(why.getByRole("list", { name: "What muscle gain needs" }));
  expect(text(chips.getAllByRole("listitem")[0] as HTMLElement)).toBe("Weight on pace: not met");
  expect(
    (await section("To measure or log next")).getByText(/^Measure your ankle/),
  ).toBeInTheDocument();
});

it("says what failed when the server answers with an error", async () => {
  open("/phan-tich", [500, { error: "internal" }]);
  expect(await screen.findByText(/^Không tải được phân tích cơ thể\./)).toBeInTheDocument();
});

it("leads from Tiến độ under its body verdict, with the headline", async () => {
  const { router } = open("/tien-do");
  const link = await screen.findByRole("button", { name: /^Phân tích cơ thể/ });
  await waitFor(() =>
    expect(text(link)).toBe(
      "Phân tích cơ thể" + "Chưa có phần ăn dư để xây cơ; lượng cơ dưới trung bình.",
    ),
  );
  // Right after "Lên cơ hay lên mỡ" (the Tuần của bạn card and its learn-more row).
  const verdict = screen.getByRole("button", { name: "Cách Forge đoán lên cơ hay lên mỡ" });
  expect(verdict.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  const weight = screen.getByRole("region", { name: "Cân nặng" });
  expect(link.compareDocumentPosition(weight) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  fireEvent.click(link);
  await waitFor(() => expect(router.state.location.pathname).toBe("/phan-tich"));
});

it("keeps the Tiến độ row without a headline when the analysis fails", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: { sex: "male" } }],
    "/api/progress": [200, PROGRESS],
  });
  renderAt("/tien-do");
  const link = await screen.findByRole("button", { name: /^Phân tích cơ thể/ });
  expect(text(link)).toBe("Phân tích cơ thể");
});

it("says Forge has picked nothing yet, and opens the sheet with §15.8's three muscles", async () => {
  const { fetchMock } = open("/phan-tich", VIEW, {
    "/api/body/focus": (init) => [
      200,
      { focus: focusView(INPUT, JSON.parse(String(init?.body)).muscles) },
    ],
  });
  const block = await section("Ưu tiên");
  expect(block.getByText("Forge chưa tự chọn nhóm ưu tiên")).toBeInTheDocument();
  expect(block.queryByRole("list")).toBeNull();

  fireEvent.click(block.getByRole("button", { name: "Chọn nhóm ưu tiên" }));
  const sheet = within(await screen.findByRole("dialog", { name: "Chọn nhóm ưu tiên" }));
  const chips = within(sheet.getByRole("list", { name: "Nhóm cơ" })).getAllByRole("button", {
    pressed: true,
  });
  // The suggestions in placement order, then the chest waiting for the ankle.
  expect(chips.map(text)).toEqual([
    "Ngực (chờ đo cổ chân)",
    "Tay trước (gợi ý)",
    "Tay sau (gợi ý)",
  ]);
  expect(sheet.getAllByRole("button", { pressed: false }).length).toBeGreaterThanOrEqual(9);
  // Forge's choice is the mode now.
  expect(sheet.getByRole("button", { name: "Để Forge tự chọn" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  // Three is the most: the others wait until one is let go.
  expect(sheet.getByRole("button", { name: "Bụng" })).toBeDisabled();
  fireEvent.click(sheet.getByRole("button", { name: "Ngực (chờ đo cổ chân)" }));
  expect(sheet.getByRole("button", { name: "Ngực (chờ đo cổ chân)" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  fireEvent.click(sheet.getByRole("button", { name: "Bụng" }));
  expect(sheet.getByRole("button", { name: "Ngực (chờ đo cổ chân)" })).toBeDisabled();
  fireEvent.click(sheet.getByRole("button", { name: "Bụng" }));
  fireEvent.click(sheet.getByRole("button", { name: "Ngực (chờ đo cổ chân)" }));
  fireEvent.click(sheet.getByRole("button", { name: "Lưu nhóm ưu tiên" }));
  await waitFor(() =>
    expect(bodiesOf(fetchMock, "PUT", "/api/body/focus")).toEqual([
      { muscles: ["triceps", "biceps", "chest"] },
    ]),
  );
  expect(await screen.findByText("Đã lưu. Áp dụng từ buổi tới.")).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).toBeNull();
  // The page shows what the server applied, placed by today's evidence.
  const applied = await section("Ưu tiên");
  expect(await applied.findByText("Đang ưu tiên")).toBeInTheDocument();
  expect(
    within((await section("Tóm tắt")).getByRole("list", { name: "Nhóm ưu tiên" }))
      .getAllByRole("listitem")
      .map(text),
  ).toEqual(["Tay sau", "Tay trước", "Ngực"]);
});

it("shows each priority's source, sets, evidence and what the time left out", async () => {
  open("/phan-tich", OWNED);
  const block = await section("Ưu tiên");
  const rows = block.getAllByRole("listitem");
  expect(rows.map((r) => r.querySelector("span")?.textContent)).toEqual([
    "Tay sau",
    "Tay trước",
    "Ngực",
  ]);
  const [triceps, , chest] = rows.map((r) => within(r));
  expect(triceps?.getByText("Bạn chọn, từ 04/11")).toBeInTheDocument();
  expect(triceps?.getByText("Hiệp mỗi tuần: 9,5, mục tiêu 14, tuần này 11,5.")).toBeInTheDocument();
  expect(triceps?.getByText("Tuần này chỉ thêm khoảng 2 hiệp để cơ quen dần.")).toBeInTheDocument();
  expect(triceps?.getByText("Bằng chứng: InBody: có thể.")).toBeInTheDocument();
  expect(chest?.getByText("Hiệp mỗi tuần: 10, mục tiêu 14, tuần này 12.")).toBeInTheDocument();
  expect(chest?.getByText("Chưa có số đo nào cho thấy nhóm này kém.")).toBeInTheDocument();
  expect(chest?.getByText("Thiếu 1 hiệp vì không đủ thời gian.")).toBeInTheDocument();
  // Picked today, nothing measured since: nothing to offer dropping.
  expect(block.queryByText("Số đo mới không còn thấy nhóm này kém")).toBeNull();
  // Ẩn số drops the sentences with set counts (§12) and keeps the time line without its number.
  fireEvent.click(screen.getByRole("button", { name: "Ẩn số" }));
  expect(triceps?.queryByText(/mục tiêu 14/)).toBeNull();
  expect(triceps?.queryByText(/khoảng 2 hiệp/)).toBeNull();
  expect(triceps?.getByText("Bằng chứng: InBody: có thể.")).toBeInTheDocument();
  expect(chest?.getByText("Chưa đủ hiệp vì không đủ thời gian.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Hiện số" }));

  fireEvent.click(block.getByRole("button", { name: "Cách Forge chọn nhóm ưu tiên" }));
  const why = within(await screen.findByRole("dialog"));
  expect(why.getByText("Forge chọn nhóm ưu tiên thế nào")).toBeInTheDocument();
  expect(why.getByText("Thêm hiệp cho nhóm ưu tiên")).toBeInTheDocument();
  expect(why.getByText("Chưa đủ thời gian cho nhóm ưu tiên")).toBeInTheDocument();
});

it("says how sure each piece of evidence is, not only how clear", async () => {
  // A morning scan: the InBody signal is clear, and still only fairly sure on its own.
  const morning = { ...INPUT, scans: [{ ...NOV, measuredAt: "2026-11-03T07:30:00+07:00" }, APR] };
  open("/phan-tich", { ...VIEW, focus: focusView(morning, ["triceps"]) });
  const block = await section("Ưu tiên");
  expect(block.getByText("Bằng chứng: InBody: khá chắc.")).toBeInTheDocument();
});

it("hands the choice back to Forge, or turns priorities off, from the sheet", async () => {
  const { fetchMock } = open("/phan-tich", OWNED, {
    "/api/body/focus": (init) => [
      200,
      { focus: focusView(INPUT, JSON.parse(String(init?.body)).muscles) },
    ],
  });
  const block = await section("Ưu tiên");
  fireEvent.click(block.getByRole("button", { name: "Chọn nhóm ưu tiên" }));
  let sheet = within(await screen.findByRole("dialog", { name: "Chọn nhóm ưu tiên" }));
  // The muscles applied now, in their placement order.
  expect(sheet.getAllByRole("button", { pressed: true }).map(text).slice(0, 3)).toEqual([
    "Ngực (chờ đo cổ chân)",
    "Tay trước",
    "Tay sau",
  ]);
  fireEvent.click(sheet.getByRole("button", { name: "Tắt ưu tiên" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(await block.findByText("Đã tắt ưu tiên")).toBeInTheDocument();
  fireEvent.click(block.getByRole("button", { name: "Chọn nhóm ưu tiên" }));
  sheet = within(await screen.findByRole("dialog", { name: "Chọn nhóm ưu tiên" }));
  fireEvent.click(sheet.getByRole("button", { name: "Để Forge tự chọn" }));
  await waitFor(() =>
    expect(bodiesOf(fetchMock, "PUT", "/api/body/focus")).toEqual([
      { muscles: [] },
      { muscles: null },
    ]),
  );
  expect(await block.findByText("Forge chưa tự chọn nhóm ưu tiên")).toBeInTheDocument();
});

// The arms 12 points under the legs on a morning scan before the pick, level on 3 Nov.
const lean = (arms: number, legs: number) => ({
  ...(NOV.lean as NonNullable<InBodyScan["lean"]>),
  leftArm: { kg: 2.7, pct: arms },
  rightArm: { kg: 2.6, pct: arms },
  leftLeg: { kg: 8.2, pct: legs },
  rightLeg: { kg: 8.3, pct: legs },
});
const LEVEL: BodyAnalysisInput = {
  ...INPUT,
  scans: [
    { ...NOV, lean: lean(108, 110) },
    { ...NOV, id: "oct", measuredAt: "2026-10-20T07:30:00+07:00", lean: lean(100, 112) },
  ],
};

it("offers to drop the owner's pick once a new measurement shows it caught up", async () => {
  // Picked on 27 Oct, when the triceps had its InBody point; the chest still waits for the ankle.
  const view = { ...VIEW, focus: focusView(LEVEL, ["chest", "triceps"], "2026-10-27") };
  const { fetchMock } = open("/phan-tich", view, {
    "/api/body/focus": (init) => [
      200,
      { focus: focusView(LEVEL, JSON.parse(String(init?.body)).muscles, "2026-10-27") },
    ],
  });
  const block = await section("Ưu tiên");
  expect(block.getAllByText("Số đo mới không còn thấy nhóm này kém")).toHaveLength(1);
  expect(
    block.getByText(
      "Bạn đã chọn ưu tiên tay sau, nhưng số đo mới cho thấy nhóm này đã bắt kịp. Bạn có muốn bỏ khỏi ưu tiên không?",
    ),
  ).toBeInTheDocument();
  expect(block.queryByRole("button", { name: "Bỏ ngực khỏi ưu tiên" })).toBeNull();
  fireEvent.click(block.getByRole("button", { name: "Bỏ tay sau khỏi ưu tiên" }));
  await waitFor(() =>
    expect(bodiesOf(fetchMock, "PUT", "/api/body/focus")).toEqual([{ muscles: ["chest"] }]),
  );
  expect(await block.findByText("Đã lưu. Áp dụng từ buổi tới.")).toBeInTheDocument();
  expect(block.queryByText("Số đo mới không còn thấy nhóm này kém")).toBeNull();
});

it("hands the choice back to Forge when the owner drops the last pick", async () => {
  const view = { ...VIEW, focus: focusView(LEVEL, ["triceps"], "2026-10-27") };
  const { fetchMock } = open("/phan-tich", view, {
    "/api/body/focus": (init) => [
      200,
      { focus: focusView(LEVEL, JSON.parse(String(init?.body)).muscles, "2026-10-27") },
    ],
  });
  const block = await section("Ưu tiên");
  const drop = block.getByRole("button", { name: "Bỏ tay sau khỏi ưu tiên" });
  fireEvent.click(drop);
  // One save at a time: a second tap while it runs sends nothing.
  expect(drop).toBeDisabled();
  fireEvent.click(drop);
  await waitFor(() =>
    expect(bodiesOf(fetchMock, "PUT", "/api/body/focus")).toEqual([{ muscles: null }]),
  );
  expect(
    await block.findByText("Đã lưu. Từ buổi tới, Forge tự chọn nhóm ưu tiên."),
  ).toBeInTheDocument();
});

it("says Forge takes a lagging muscle in from next Monday when its data is this week's", async () => {
  // The ankle of 3 Nov gives the chest its 2 tape points; Forge's Monday of 2 Nov did not see it.
  const ankle = { ...INPUT, girths: { ...INPUT.girths, ankle: tape(21) } };
  open("/phan-tich", { ...VIEW, focus: focusView(ankle) });
  const block = await section("Ưu tiên");
  expect(block.getByText("Forge sắp thêm nhóm ưu tiên")).toBeInTheDocument();
  expect(
    block.getByText(
      "Số đo mới cho thấy ngực đang kém. Forge ưu tiên từ thứ Hai 09/11; bạn cũng có thể tự chọn ngay.",
    ),
  ).toBeInTheDocument();
  expect(block.queryByText(/^Chưa có nhóm cơ nào/)).toBeNull();
});

it("reads a shoulder signal as the delts against the chest, and says nothing without one", async () => {
  const measured = { ...INPUT, girths: { ...INPUT.girths, shoulder: tape(92) } };
  open("/phan-tich", { analysis: analyzeBody(measured), focus: focusView(measured) });
  expect(await screen.findByText("Vai đang kém hơn ngực")).toBeInTheDocument();
  await how(await section("Cân đối"), "Vai đang kém hơn ngực", (_sheet, all) =>
    expect(all).toMatch(/khoảng 1,12 lần ngực/),
  );
  const block = await section("Ưu tiên");
  expect(block.getByText("Forge sắp thêm nhóm ưu tiên")).toBeInTheDocument();
  expect(
    block.getByText(
      "Số đo mới cho thấy vai giữa đang kém. Forge ưu tiên từ thứ Hai 09/11; bạn cũng có thể tự chọn ngay.",
    ),
  ).toBeInTheDocument();
});

it("offers the first thing to measure in the summary while there is too little to read", async () => {
  // No scan and no tape: no frame, no muscle and fat. The headline alone only said what is missing.
  const bare = { ...INPUT, scans: [], girths: {} };
  const { router } = open("/phan-tich", { analysis: analyzeBody(bare), focus: focusView(bare) });
  const summary = await section("Tóm tắt");
  const actions = summary.getAllByRole("button");
  expect(actions.map(text)).toEqual(["Đo cổ tay"]);
  expect(
    summary.getByText("Đo cổ tay: Forge cần nó để biết khung xương và mức tối đa của từng vòng."),
  ).toBeInTheDocument();
  fireEvent.click(actions[0] as HTMLElement);
  await waitFor(() => expect(router.state.location.href).toBe("/so-do?vong=wrist"));
});

it("keeps the summary free of actions once the body can be read", async () => {
  open();
  expect((await section("Tóm tắt")).queryByRole("button")).toBeNull();
});

it("never preselects or mentions the delts for an owner with no shoulder reading", async () => {
  open();
  await screen.findByRole("heading", { level: 1, name: "Phân tích cơ thể" });
  expect(screen.queryByText(/vòng vai|Vai đang|vai giữa/i)).toBeNull();
  fireEvent.click((await section("Ưu tiên")).getByRole("button", { name: "Chọn nhóm ưu tiên" }));
  const sheet = within(await screen.findByRole("dialog", { name: "Chọn nhóm ưu tiên" }));
  expect(sheet.getByRole("button", { name: "Vai giữa" })).toHaveAttribute("aria-pressed", "false");
});

it("marks in the sheet what each waiting muscle needs, and muscles without an exercise", async () => {
  // Only the arm on the tape: the arms wait for more sites, not for the ankle.
  const arm = { ...INPUT, scans: [], girths: { arm: tape(31), waist: tape(73), wrist: tape(15) } };
  const view = focusView(arm);
  open("/phan-tich", {
    ...VIEW,
    focus: {
      ...view,
      excluded: ["quads"],
      pending: [...view.pending, { muscle: "chest", needs: ["ankle"] }],
    },
  });
  fireEvent.click((await section("Ưu tiên")).getByRole("button", { name: "Chọn nhóm ưu tiên" }));
  const sheet = within(await screen.findByRole("dialog", { name: "Chọn nhóm ưu tiên" }));
  expect(sheet.getByRole("button", { name: "Tay trước (chờ đo thêm)" })).toBeInTheDocument();
  expect(sheet.getByRole("button", { name: "Ngực (chờ đo cổ chân)" })).toBeInTheDocument();
  const quads = sheet.getByRole("button", { name: /^Đùi trước \(không có bài/ });
  expect(quads).toBeDisabled();
  expect(quads).toHaveAttribute("aria-pressed", "false");
});

it("keeps the sheet open and says why when the save fails", async () => {
  open("/phan-tich", VIEW, {
    "/api/body/focus": [422, { error: "invalid", message: "Chọn tối đa 3 nhóm ưu tiên" }],
  });
  fireEvent.click((await section("Ưu tiên")).getByRole("button", { name: "Chọn nhóm ưu tiên" }));
  const sheet = within(await screen.findByRole("dialog", { name: "Chọn nhóm ưu tiên" }));
  fireEvent.click(sheet.getByRole("button", { name: "Lưu nhóm ưu tiên" }));
  expect(await sheet.findByRole("alert")).toHaveTextContent(/^Không lưu được\./);
});

it("drops whole sentences with a digit, keeping the rest", () => {
  expect(withoutNumbers("Khung nhỏ. Cổ tay 15 cm. Không sao!")).toBe("Khung nhỏ. Không sao!");
});

const PROGRESS: ProgressView = {
  weighIns: [],
  trend: [],
  rateKgPerWeek: null,
  projection: null,
  projectionHeld: null,
  body: { bmi: 19, bmiBand: "low", heightCm: 172, whtr: 0.42, waistCm: 73, waistDay: DAY },
  waist: [{ day: DAY, cm: 73 }],
  lifts: [],
  foodDays: [],
  sleep: [],
  weekCheck: {
    flaggedDays: 0,
    steps: { avg: null, prevAvg: null, diffKcal: null },
    foodDaysLogged: 0,
    kcal: { mark: "unknown", avg: null, target: null },
    protein: { mark: "unknown", avg: null, target: null },
    sessions: { mark: "unknown", done: 0, planned: 5 },
    sleep: { mark: "unknown", nights: 0, avgMinutes: null },
  },
  verdict: {
    kind: "unclear",
    weightChange: null,
    expectedChange: 0.6,
    waistChange: null,
    sitesUp: [],
    liftsUp: [],
    liftsDown: [],
  },
  analysis: null,
  level: "intermediate",
  goal: "gain",
  ratePctPerWeek: 0.25,
  reasons: [],
};
