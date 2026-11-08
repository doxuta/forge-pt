import { localDate, type TodayTargets, type WeighIn } from "@forge/engine";
import { onlineManager } from "@tanstack/react-query";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { NO_KCAL_TARGET } from "../src/components/TargetCard.tsx";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { HIDE_NUMBERS_KEY } from "../src/lib/hideNumbers.ts";
import { bodiesOf, calledPaths, mockFetch, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };
const FLAG = "forge.hasProfile.u1";

const TARGETS: TodayTargets = {
  day: "2026-11-02",
  sportKcal: 0,
  dayFlag: null,
  recentDayFlags: [],
  sleepMinutes: null,
  targetKcal: 2360,
  maintenanceKcal: 2801,
  status: "calibrating",
  macros: {
    proteinG: 160,
    proteinGPerKg: 2,
    proteinPerMealG: 32,
    fatG: 71,
    carbG: 270,
    fiberG: 33,
    fiberMinG: 21,
  },
  weekChange: null,
  undoable: false,
  hasEstimate: false,
  warnings: [],
  weighIn: null,
  lastWeighIn: null,
  recentWeighIns: [],
  trendKg: null,
  rateKgPerWeek: null,
  intake: null,
  reasons: [
    {
      ruleId: "energy.maintenance",
      params: { kcal: 2801, prior: 2801, rmr: 1750, pal: 1.6, low: 2710, high: 2810 },
    },
  ],
};

type Reply = [number, unknown];

/** A returning user (profile flag stored) on Hôm nay; `/api/stats` is left unmocked on purpose. */
function openToday(targets: Reply | (() => Reply), extra: Record<string, unknown> = {}) {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem(FLAG, "1");
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: { sex: "male" } }],
    "/api/targets/today": targets,
    ...(extra as Record<string, Reply>),
  });
  renderAt("/");
  return fetchMock;
}

/** The details sheet opens from the summary's "Chi tiết"; its dialog is the card. */
async function openDetails() {
  fireEvent.click(await screen.findByRole("button", { name: "Chi tiết chỉ tiêu" }));
  return screen.findByRole("dialog", { name: "Chi tiết chỉ tiêu" });
}
/** Finds text in the details sheet, opening it first when it is not open. */
async function inDetails(text: string) {
  if (!screen.queryByRole("dialog", { name: "Chi tiết chỉ tiêu" })) await openDetails();
  return within(card()).findByText(text);
}
const card = () => screen.getByRole("dialog", { name: "Chi tiết chỉ tiêu" });
const weightCard = () => screen.findByRole("region", { name: "Cân nặng" });
/** The weight card's own button: it says what it does, and the sheet carries the same title. */
const weighButton = async (name = "Nhập cân nặng hôm nay") =>
  within(await weightCard()).getByRole("button", { name });
const targetCalls = (fetchMock: ReturnType<typeof mockFetch>) =>
  calledPaths(fetchMock).filter((p) => p === "/api/targets/today").length;

it("shows today's calories, protein and the weigh-in button", async () => {
  openToday([200, TARGETS]);
  expect(await inDetails("Đạm 160 g")).toBeInTheDocument();
  expect(within(card()).getByText("Chỉ tiêu 2.360 kcal, chia ra:")).toBeInTheDocument();
  expect(within(card()).getByText("Béo 71 g")).toBeInTheDocument();
  expect(within(card()).getByText("Tinh bột 270 g")).toBeInTheDocument();
  expect(within(card()).getByText("Chất xơ 21–33 g")).toBeInTheDocument();
  expect(
    screen.getByText(
      "Forge đang làm quen với cơ thể bạn: cân thêm vài sáng nữa để chỉ tiêu sát hơn.",
    ),
  ).toBeInTheDocument();
  const weigh = await weighButton();
  expect(weigh).toHaveAttribute("type", "button");
  // No weigh-in yet: the weight card says so, and how the average will come.
  expect(within(await weightCard()).getByText("Chưa có lần cân nào")).toBeInTheDocument();
  for (const b of within(card()).getAllByRole("button")) {
    expect(b).toHaveAttribute("type", "button");
    expect(b.className).toMatch(/min-h-11|size-11|row/);
  }
  expect(within(card()).queryAllByRole("link")).toHaveLength(0);
});

it("caps protein for kidney disease, and shows today's weight before the average", async () => {
  openToday([
    200,
    {
      ...TARGETS,
      macros: { ...TARGETS.macros, proteinGPerKg: 0.8, proteinG: 56, fiberG: 21 },
      weighIn: { day: "2026-11-02", kg: 70.5, status: "excluded" },
      lastWeighIn: { day: "2026-11-02", kg: 70.5, status: "excluded" },
      recentWeighIns: [],
      trendKg: 79.6,
    },
  ]);
  expect(await inDetails("Đạm tối đa 56 g")).toBeInTheDocument();
  expect(within(card()).getByText("Chất xơ 21 g")).toBeInTheDocument();
  const weight = await weightCard();
  expect(within(weight).getByText("70,5")).toBeInTheDocument();
  expect(within(weight).getByText("Chưa tính vào trung bình")).toBeInTheDocument();
  expect(within(weight).getByRole("button", { name: "Sửa cân nặng hôm nay" })).toBeInTheDocument();
  expect(within(weight).queryByRole("button", { name: "Nhập cân nặng hôm nay" })).toBeNull();
  // Today's left-out weigh-in opens straight on its question, against the average.
  fireEvent.click(within(weight).getByRole("button", { name: "Sửa cân nặng hôm nay" }));
  const sheet = await screen.findByRole("dialog", { name: "Sửa cân nặng hôm nay" });
  expect(
    within(sheet).getByText(
      "70,5 kg khác khá xa các lần cân gần đây (khoảng 79,6 kg). Nếu cân đúng là số này, Forge sẽ tính lại từ 70,5 kg. Nếu không chắc, hãy cân lại.",
    ),
  ).toBeInTheDocument();
  expect(within(sheet).getByRole("button", { name: "Đúng, lưu 70,5 kg" })).toBeInTheDocument();
});

it("hides the card on a server error with nothing saved", async () => {
  const fetchMock = openToday([500, { error: "http_error" }]);
  await waitFor(() => expect(targetCalls(fetchMock)).toBe(1));
  await new Promise((r) => setTimeout(r, 20));
  expect(screen.queryByText("Chi tiết chỉ tiêu")).not.toBeInTheDocument();
});

it("keeps the card on today's saved copy offline, so the rings' link still lands on it", async () => {
  // savedTargets keeps today's copy only.
  const day = localDate(new Date());
  const weighIn = { day, kg: 56.2, status: "ok" as const };
  openToday([200, { ...TARGETS, day, weighIn, lastWeighIn: weighIn }]);
  await inDetails("Đạm 160 g");
  cleanup();
  onlineManager.setOnline(false);
  mockFetch({}); // every request fails
  renderAt("/");
  const details = await openDetails();
  expect(
    within(details).getByText("Số đã lưu trên máy. Có mạng là Forge cập nhật."),
  ).toBeInTheDocument();
  expect(within(details).getByText("Đạm 160 g")).toBeInTheDocument();
  fireEvent.click(within(details).getByRole("button", { name: "Đóng" }));
  const summary = screen.getByRole("region", { name: "Chỉ tiêu hôm nay" });
  expect(within(summary).getByRole("button", { name: /Chi tiết chỉ tiêu/ })).toBeInTheDocument();
  // The + menu reads today's weigh-in from the same copy as the weight card.
  fireEvent.click(screen.getByRole("button", { name: "Ghi" }));
  expect(await screen.findByRole("button", { name: "Sửa cân nặng" })).toBeInTheDocument();
});

it("hides the card while offline", async () => {
  onlineManager.setOnline(false);
  openToday([200, TARGETS]);
  await screen.findByRole("heading", { name: "Hôm nay" });
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.queryByText("Chi tiết chỉ tiêu")).not.toBeInTheDocument();
});

it("says why the target is held", async () => {
  openToday([200, { ...TARGETS, status: "intake_off" }]);
  expect(
    await inDetails("Chỉ tiêu giữ nguyên vì tuần qua bạn ăn lệch chỉ tiêu."),
  ).toBeInTheDocument();
  expect(screen.queryByText(/Tuần qua bạn ăn/)).not.toBeInTheDocument();
});

it("names the Monday a calendar-held target waits for, never asking to weigh more", async () => {
  openToday([
    200,
    {
      ...TARGETS,
      reasons: [
        ...TARGETS.reasons,
        { ruleId: "checkin.calibrating", params: { readyFrom: "2026-11-30" } },
      ],
    },
  ]);
  expect(
    await inDetails(
      "Forge đang làm quen với cơ thể bạn và sẽ chỉnh calo sớm nhất từ thứ Hai 30/11.",
    ),
  ).toBeInTheDocument();
  expect(screen.queryByText(/cân thêm vài sáng/)).not.toBeInTheDocument();
});

it("asks to recheck at the band edge", async () => {
  openToday([200, { ...TARGETS, status: "recheck" }]);
  expect(
    await inDetails("Forge nhờ bạn xem lại cách ăn và cách cân trước khi chỉnh tiếp."),
  ).toBeInTheDocument();
  expect(screen.queryByText(/Tuần qua bạn ăn/)).not.toBeInTheDocument();
});

it("sets no calorie target while pregnant or breastfeeding, and keeps protein and fibre", async () => {
  openToday([
    200,
    {
      ...TARGETS,
      status: "paused_screening",
      weekChange: { fromKcal: 2300, toKcal: 2360, undone: false },
      warnings: ["fast_loss", "at_floor", "lean_cut"],
    },
  ]);
  expect(await inDetails(NO_KCAL_TARGET)).toBeInTheDocument();
  expect(within(card()).getByText("Đạm 160 g")).toBeInTheDocument();
  expect(within(card()).getByText("Chất xơ 21–33 g")).toBeInTheDocument();
  // No kcal figure as a limit: no split of it, no Monday change, no warning about a target.
  expect(
    within(card()).queryByText(/2\.360|Béo|Tinh bột|Chỉ tiêu mới|mức thấp nhất|BMI/),
  ).toBeNull();
  expect(within(card()).queryByTestId("macro-bar")).toBeNull();
  expect(
    screen.getByText(
      "Bạn đang giảm cân nhanh hơn mức nên có. Giảm chậm lại giúp giữ cơ và sức tập.",
    ),
  ).toBeInTheDocument();
  // Hôm nay's summary: what was eaten, with no target to close.
  const summary = screen.getByRole("region", { name: "Chỉ tiêu hôm nay" });
  expect(within(summary).queryByText(/2\.360/)).toBeNull();
  expect(
    within(summary).getByText("Mang thai hoặc cho con bú: Forge không đặt chỉ tiêu calo."),
  ).toBeInTheDocument();
});

it("explains the warnings", async () => {
  openToday([200, { ...TARGETS, warnings: ["fast_loss", "at_floor", "lean_cut"] }]);
  expect(
    await inDetails(
      "Bạn đang giảm cân nhanh hơn mức nên có. Giảm chậm lại giúp giữ cơ và sức tập.",
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "Chỉ tiêu đang ở mức thấp nhất Forge cho phép. Nếu thấy mệt, hãy chọn tốc độ chậm hơn trong Cài đặt.",
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "BMI của bạn dưới 20, nên Forge giữ chỉ tiêu ở mức ăn đủ để giữ cân, không cho ăn ít đi. Tập tạ đều vẫn giúp bớt mỡ và lên cơ.",
    ),
  ).toBeInTheDocument();
});

it("never says 'Tuần này' on Hôm nay", async () => {
  openToday([
    200,
    { ...TARGETS, status: "adjusted", weekChange: { fromKcal: 2360, toKcal: 2240, undone: false } },
  ]);
  expect(
    await inDetails("Chỉ tiêu mới từ thứ Hai: 2.240 kcal (trước 2.360 kcal)."),
  ).toBeInTheDocument();
  expect(screen.queryByText(/Tuần này/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Cách Forge tính chỉ tiêu hôm nay" }));
  expect(await screen.findByRole("dialog", { name: "Tìm hiểu thêm" })).toBeInTheDocument();
  expect(screen.queryByText(/Tuần này/)).toBeNull();
});

it("links no protein-to-reach topics from a kidney user's protein card (owner ruling)", async () => {
  const protein = (params: Record<string, number>) => [
    200,
    {
      ...TARGETS,
      macros: { ...TARGETS.macros, proteinGPerKg: 0.8, proteinG: 56 },
      reasons: [{ ruleId: "protein.target", params }],
    },
  ];
  openToday(protein({ gPerKg: 2, grams: 160, perMeal: 32 }) as Reply);
  await openDetails();
  fireEvent.click(screen.getByRole("button", { name: "Cách Forge tính chỉ tiêu hôm nay" }));
  const plain = await screen.findByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(within(plain).getByText("Whey có cần không?")).toBeInTheDocument();
  cleanup();
  openToday(protein({ gPerKg: 0.8, ceiling: 56 }) as Reply);
  await openDetails();
  fireEvent.click(screen.getByRole("button", { name: "Cách Forge tính chỉ tiêu hôm nay" }));
  const kidney = await screen.findByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(within(kidney).getByText(/Đạm tối đa hôm nay khoảng 56 g/)).toBeInTheDocument();
  expect(within(kidney).queryByText("Whey có cần không?")).toBeNull();
  expect(within(kidney).queryByText(/1,6 g/)).toBeNull();
});

it("does not repeat a week change that was undone", async () => {
  openToday([
    200,
    { ...TARGETS, status: "adjusted", weekChange: { fromKcal: 2360, toKcal: 2240, undone: true } },
  ]);
  await inDetails("Đạm 160 g");
  expect(screen.queryByText(/Chỉ tiêu mới từ thứ Hai/)).toBeNull();
});

it("logs a weigh-in typed with a decimal comma", async () => {
  const fetchMock = openToday([200, TARGETS], {
    "/api/weigh-ins": [200, { weighIn: { day: "2026-11-02", kg: 79.6, status: "ok" }, refKg: 80 }],
  });
  fireEvent.click(await weighButton());
  const sheet = screen.getByRole("dialog", { name: "Nhập cân nặng hôm nay" });
  expect(
    within(sheet).getByText(
      "Cân buổi sáng, sau khi đi vệ sinh và trước khi ăn. Nên cân ít nhất 4 ngày mỗi tuần.",
    ),
  ).toBeInTheDocument();
  const input = within(sheet).getByLabelText("Cân nặng (kg)");
  expect(input).toHaveAttribute("type", "text");
  expect(input).toHaveAttribute("inputmode", "decimal");
  expect(input).toHaveAttribute("autocomplete", "off");
  const before = targetCalls(fetchMock);
  fireEvent.change(input, { target: { value: "79,6" } });
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu cân nặng" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog", { name: "Nhập cân nặng hôm nay" })).not.toBeInTheDocument(),
  );
  expect(bodiesOf(fetchMock, "POST", "/api/weigh-ins")).toEqual([{ kg: 79.6 }]);
  await waitFor(() => expect(targetCalls(fetchMock)).toBeGreaterThan(before));
});

it("asks to confirm a far-off weight and sends confirm on yes", async () => {
  const fetchMock = openToday([200, TARGETS], {
    "/api/weigh-ins": (init?: RequestInit): Reply => {
      const body = JSON.parse(String(init?.body)) as { kg: number; confirm?: boolean };
      const status: WeighIn["status"] = body.confirm ? "confirmed" : "excluded";
      return [200, { weighIn: { day: "2026-11-02", kg: body.kg, status }, refKg: 80 }];
    },
  });
  fireEvent.click(await weighButton());
  const sheet = screen.getByRole("dialog", { name: "Nhập cân nặng hôm nay" });
  fireEvent.change(within(sheet).getByLabelText("Cân nặng (kg)"), { target: { value: "70,5" } });
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu cân nặng" }));
  expect(
    await within(sheet).findByText(
      "70,5 kg khác khá xa các lần cân gần đây (khoảng 80 kg). Nếu cân đúng là số này, Forge sẽ tính lại từ 70,5 kg. Nếu không chắc, hãy cân lại.",
    ),
  ).toBeInTheDocument();
  // The answers, top to bottom: weigh again (the only filled one), yes, leave it out.
  const answers = within(sheet).getAllByRole("button").slice(-3);
  expect(answers.map((b) => b.className.split(/\s+/).includes("bg-primary"))).toEqual([
    true,
    false,
    false,
  ]);
  fireEvent.click(answers[1] as HTMLElement); // the yes: it sends confirm (below)
  await waitFor(() =>
    expect(screen.queryByRole("dialog", { name: "Nhập cân nặng hôm nay" })).not.toBeInTheDocument(),
  );
  expect(bodiesOf(fetchMock, "POST", "/api/weigh-ins")).toEqual([
    { kg: 70.5 },
    { kg: 70.5, confirm: true },
  ]);
});

it("keeps the sheet's title while today's weigh-in comes back from the refresh", async () => {
  let today: WeighIn | null = null;
  openToday(() => [200, { ...TARGETS, weighIn: today, lastWeighIn: today }], {
    "/api/weigh-ins": (): Reply => {
      today = { day: "2026-11-02", kg: 56, status: "excluded" };
      return [200, { weighIn: today, refKg: 69.9 }];
    },
  });
  fireEvent.click(await weighButton());
  const sheet = screen.getByRole("dialog", { name: "Nhập cân nặng hôm nay" });
  fireEvent.change(within(sheet).getByLabelText("Cân nặng (kg)"), { target: { value: "56" } });
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu cân nặng" }));
  expect(await within(sheet).findByText(/^56 kg khác khá xa/)).toBeInTheDocument();
  // The card behind now says "Sửa…"; the open sheet still says what it was opened for.
  expect(
    await within(await weightCard()).findByRole("button", { name: "Sửa cân nặng hôm nay" }),
  ).toBeInTheDocument();
  expect(screen.getByRole("dialog", { name: "Nhập cân nặng hôm nay" })).toBe(sheet);
});

it("keeps the user's weights out of the weigh-in sheet while numbers are hidden (UX-5, RB-6)", async () => {
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  openToday([200, { ...TARGETS, weighIn: { day: "2026-11-02", kg: 70.5, status: "ok" } }], {
    "/api/weigh-ins": [
      200,
      { weighIn: { day: "2026-11-02", kg: 60, status: "excluded" }, refKg: 79.6 },
    ],
  });
  fireEvent.click(await weighButton("Sửa cân nặng hôm nay"));
  const sheet = screen.getByRole("dialog", { name: "Sửa cân nặng hôm nay" });
  const input = within(sheet).getByLabelText("Cân nặng (kg)");
  expect(input).toHaveValue(""); // not prefilled with 70,5
  fireEvent.change(input, { target: { value: "60" } });
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu cân nặng" }));
  const question = await within(sheet).findByText(/^Số này khác khá xa các lần cân gần đây\./);
  expect(question.textContent).not.toMatch(/\d/); // no 60 typed, no 79,6 average
  expect(within(sheet).getByRole("button", { name: "Đúng, lưu số này" })).toBeInTheDocument();
});

it("clears the field on Cân lại", async () => {
  openToday([200, TARGETS], {
    "/api/weigh-ins": [
      200,
      { weighIn: { day: "2026-11-02", kg: 70.5, status: "excluded" }, refKg: 80 },
    ],
  });
  fireEvent.click(await weighButton());
  const sheet = screen.getByRole("dialog", { name: "Nhập cân nặng hôm nay" });
  fireEvent.change(within(sheet).getByLabelText("Cân nặng (kg)"), { target: { value: "70,5" } });
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu cân nặng" }));
  fireEvent.click(await within(sheet).findByRole("button", { name: "Cân lại" }));
  expect(within(sheet).getByLabelText("Cân nặng (kg)")).toHaveValue("");
  expect(within(sheet).queryByText(/khác khá xa/)).not.toBeInTheDocument();
});

it("refuses 25 kg without calling the server", async () => {
  const fetchMock = openToday([200, TARGETS]);
  fireEvent.click(await weighButton());
  const sheet = screen.getByRole("dialog", { name: "Nhập cân nặng hôm nay" });
  expect(within(sheet).queryByText(/Nhập cân nặng từ 30/)).not.toBeInTheDocument();
  const input = within(sheet).getByLabelText("Cân nặng (kg)");
  fireEvent.change(input, { target: { value: "25" } });
  // UX-7: quiet while typing ("2" on the way to "25,5"), shown on blur
  expect(within(sheet).queryByRole("alert")).not.toBeInTheDocument();
  fireEvent.blur(input);
  expect(
    within(sheet).getByText("Nhập cân nặng từ 30 đến 250 kg, ví dụ 62,5."),
  ).toBeInTheDocument();
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu cân nặng" }));
  fireEvent.submit(within(sheet).getByLabelText("Cân nặng (kg)"));
  await new Promise((r) => setTimeout(r, 20));
  expect(bodiesOf(fetchMock, "POST", "/api/weigh-ins")).toEqual([]);
});

it("shows a save failure", async () => {
  openToday([200, TARGETS], { "/api/weigh-ins": [500, { error: "http_error" }] });
  fireEvent.click(await weighButton());
  const sheet = screen.getByRole("dialog", { name: "Nhập cân nặng hôm nay" });
  fireEvent.change(within(sheet).getByLabelText("Cân nặng (kg)"), { target: { value: "79,6" } });
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu cân nặng" }));
  expect(
    await within(sheet).findByText("Không lưu được cân nặng. Máy chủ đang lỗi, thử lại sau."),
  ).toBeInTheDocument();
});

it("hides the user's own calorie and kg numbers, also inside Tìm hiểu thêm", async () => {
  openToday([
    200,
    {
      ...TARGETS,
      weekChange: { fromKcal: 2360, toKcal: 2240, undone: false },
      weighIn: { day: "2026-11-02", kg: 79.6, status: "ok" },
      lastWeighIn: { day: "2026-11-02", kg: 79.6, status: "ok" },
      recentWeighIns: [{ day: "2026-11-02", kg: 79.6, status: "ok" }],
      trendKg: 79.4,
    },
  ]);
  await inDetails("Đạm 160 g");
  // The card's own switch (Hôm nay's top bar may carry one too).
  fireEvent.click(within(card()).getByRole("button", { name: "Ẩn số" }));
  expect(card().textContent).not.toMatch(/\d/);
  expect(within(card()).getByRole("button", { name: "Hiện số" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Cách Forge tính chỉ tiêu hôm nay" }));
  const dialog = await screen.findByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(dialog.textContent).toContain("Lượng calo giữ cân");
  expect(dialog.textContent).not.toMatch(/2\.?801|2\.?710|2\.?810|1\.?750|1,6/);
  expect(dialog.textContent).toContain("480 kcal");
  expect(localStorage.getItem(HIDE_NUMBERS_KEY)).toBe("1");
  fireEvent.click(within(dialog).getByRole("button", { name: "Đóng" }));

  // A fresh render reads the stored flag.
  cleanup();
  openToday([200, TARGETS]);
  await openDetails();
  await within(card()).findByRole("button", { name: "Hiện số" });
  expect(card().textContent).not.toMatch(/\d/);
  fireEvent.click(within(card()).getByRole("button", { name: "Hiện số" }));
  expect(await inDetails("Đạm 160 g")).toBeInTheDocument();
  expect(localStorage.getItem(HIDE_NUMBERS_KEY)).not.toBe("1");
});

it("waits for the profile check before asking a brand-new user's targets", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER)); // just registered: no profile flag
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: null }],
    "/api/targets/today": [409, { error: "http_error", message: "Cần điền hồ sơ trước" }],
  });
  renderAt("/");
  expect(await screen.findByRole("textbox", { name: "Bạn bao nhiêu tuổi?" })).toBeInTheDocument();
  await new Promise((r) => setTimeout(r, 50));
  expect(calledPaths(fetchMock)).not.toContain("/api/targets/today");
});
