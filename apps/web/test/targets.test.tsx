import type { TodayTargets, WeighIn } from "@forge/engine";
import { onlineManager } from "@tanstack/react-query";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { HIDE_NUMBERS_KEY } from "../src/lib/hideNumbers.ts";
import { bodiesOf, calledPaths, mockFetch, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };
const FLAG = "forge.hasProfile.u1";

const TARGETS: TodayTargets = {
  day: "2026-11-02",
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
  surplusHeld: false,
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

const card = () => screen.getByRole("region", { name: "Chỉ tiêu hôm nay" });
/** The card's own weigh-in button: the quick-action tile under it has the same name. */
const weighButton = async (name = "Cân hôm nay") =>
  within(await screen.findByRole("region", { name: "Chỉ tiêu hôm nay" })).getByRole("button", {
    name,
  });
const targetCalls = (fetchMock: ReturnType<typeof mockFetch>) =>
  calledPaths(fetchMock).filter((p) => p === "/api/targets/today").length;

it("shows today's calories, protein and the weigh-in button", async () => {
  openToday([200, TARGETS]);
  expect(await screen.findByText("Đạm 160 g")).toBeInTheDocument();
  expect(within(card()).getByText("2360")).toBeInTheDocument(); // the kcal figure
  expect(within(card()).getByText("Béo 71 g")).toBeInTheDocument();
  expect(within(card()).getByText("Tinh bột 270 g")).toBeInTheDocument();
  expect(within(card()).getByText("Chất xơ 21–33 g")).toBeInTheDocument();
  expect(screen.getByText("Đang hiệu chỉnh theo cân nặng của bạn.")).toBeInTheDocument();
  const weigh = within(card()).getByRole("button", { name: "Cân hôm nay" });
  expect(weigh).toHaveAttribute("type", "button");
  for (const b of within(card()).getAllByRole("button")) {
    expect(b).toHaveAttribute("type", "button");
    expect(b.className).toMatch(/min-h-11/);
  }
  expect(within(card()).queryAllByRole("link")).toHaveLength(0);
});

it("caps protein for kidney disease and shows today's weight and the trend", async () => {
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
  expect(await screen.findByText("Đạm tối đa 56 g")).toBeInTheDocument();
  expect(within(card()).getByText("Đạm, tối đa")).toBeInTheDocument();
  expect(within(card()).getByText("Chất xơ 21 g")).toBeInTheDocument();
  expect(screen.getByText("Cân sáng nay: 70,5 kg (chưa tính, cần xác nhận)")).toBeInTheDocument();
  expect(screen.getByText("Cân xu hướng: 79,6 kg")).toBeInTheDocument();
  expect(within(card()).getByRole("button", { name: "Sửa cân hôm nay" })).toBeInTheDocument();
  expect(within(card()).queryByRole("button", { name: "Cân hôm nay" })).not.toBeInTheDocument();
});

it("hides the card on a server error and when offline", async () => {
  const fetchMock = openToday([500, { error: "http_error" }]);
  await waitFor(() => expect(targetCalls(fetchMock)).toBe(1));
  await new Promise((r) => setTimeout(r, 20));
  expect(screen.queryByText("Chỉ tiêu hôm nay")).not.toBeInTheDocument();
});

it("hides the card while offline", async () => {
  onlineManager.setOnline(false);
  openToday([200, TARGETS]);
  await screen.findByRole("heading", { name: "Hôm nay" });
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.queryByText("Chỉ tiêu hôm nay")).not.toBeInTheDocument();
});

it("says why the target is held", async () => {
  openToday([200, { ...TARGETS, status: "intake_off" }]);
  expect(
    await screen.findByText("Chỉ tiêu giữ nguyên theo câu trả lời của bạn về tuần qua."),
  ).toBeInTheDocument();
  expect(screen.queryByText(/Tuần qua bạn ăn/)).not.toBeInTheDocument();
});

it("asks to recheck at the band edge", async () => {
  openToday([200, { ...TARGETS, status: "recheck" }]);
  expect(
    await screen.findByText("Forge nhờ bạn kiểm tra lại cách ăn và cách cân trước khi chỉnh tiếp."),
  ).toBeInTheDocument();
  expect(screen.queryByText(/Tuần qua bạn ăn/)).not.toBeInTheDocument();
});

it("explains a screening pause and the warnings", async () => {
  openToday([
    200,
    { ...TARGETS, status: "paused_screening", warnings: ["fast_loss", "at_floor", "lean_cut"] },
  ]);
  expect(
    await screen.findByText("Chỉ tiêu giữ ở mức duy trì theo kết quả sàng lọc sức khỏe."),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "Bạn đang giảm cân nhanh hơn mức nên có. Giảm chậm lại giúp giữ cơ và sức tập.",
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByText("Chỉ tiêu đang ở mức sàn an toàn. Nếu thấy mệt, hãy chọn tốc độ chậm hơn."),
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "Cân nặng của bạn đã khá thấp so với chiều cao. Có thể cân nhắc chuyển sang mục tiêu Thể trạng đẹp.",
    ),
  ).toBeInTheDocument();
});

it("points a surplus-held gainer to the eating question (NUM-1)", async () => {
  openToday([
    200,
    { ...TARGETS, status: "on_track", targetKcal: 2950, surplusHeld: true, weekChange: null },
  ]);
  expect(
    await screen.findByText(
      "Cân cho thấy bạn có thể cần nhiều calo hơn. Trả lời câu hỏi ăn so với chỉ tiêu ở Kế hoạch tuần để Forge tăng tiếp.",
    ),
  ).toBeInTheDocument();
  expect(screen.queryByText(/Tuần này/)).toBeNull();
});

it("never says 'Tuần này' on Hôm nay", async () => {
  openToday([
    200,
    { ...TARGETS, status: "adjusted", weekChange: { fromKcal: 2360, toKcal: 2240, undone: false } },
  ]);
  expect(
    await screen.findByText("Chỉ tiêu mới từ thứ Hai: 2240 kcal (trước 2360 kcal)."),
  ).toBeInTheDocument();
  expect(screen.queryByText(/Tuần này/)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Vì sao chỉ tiêu này?" }));
  expect(await screen.findByRole("dialog", { name: "Vì sao?" })).toBeInTheDocument();
  expect(screen.queryByText(/Tuần này/)).toBeNull();
});

it("does not repeat a week change that was undone", async () => {
  openToday([
    200,
    { ...TARGETS, status: "adjusted", weekChange: { fromKcal: 2360, toKcal: 2240, undone: true } },
  ]);
  await screen.findByText("Đạm 160 g");
  expect(screen.queryByText(/Chỉ tiêu mới từ thứ Hai/)).toBeNull();
});

it("logs a weigh-in typed with a decimal comma", async () => {
  const fetchMock = openToday([200, TARGETS], {
    "/api/weigh-ins": [200, { weighIn: { day: "2026-11-02", kg: 79.6, status: "ok" }, refKg: 80 }],
  });
  fireEvent.click(await weighButton());
  const sheet = screen.getByRole("dialog", { name: "Cân hôm nay" });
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
    expect(screen.queryByRole("dialog", { name: "Cân hôm nay" })).not.toBeInTheDocument(),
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
  const sheet = screen.getByRole("dialog", { name: "Cân hôm nay" });
  fireEvent.change(within(sheet).getByLabelText("Cân nặng (kg)"), { target: { value: "70,5" } });
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu cân nặng" }));
  expect(
    await within(sheet).findByText(
      "Số này lệch nhiều so với cân tham chiếu (80 kg). Cân tham chiếu là xu hướng cân; khi chưa có xu hướng thì là trung bình các lần cân trước, hoặc cân trong hồ sơ. Nếu đúng là số trên cân, hãy xác nhận; nếu không, hãy cân lại.",
    ),
  ).toBeInTheDocument();
  expect(within(sheet).getByRole("button", { name: "Cân lại" })).toBeInTheDocument();
  fireEvent.click(within(sheet).getByRole("button", { name: "Đúng, dùng số này" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog", { name: "Cân hôm nay" })).not.toBeInTheDocument(),
  );
  expect(bodiesOf(fetchMock, "POST", "/api/weigh-ins")).toEqual([
    { kg: 70.5 },
    { kg: 70.5, confirm: true },
  ]);
});

it("keeps the user's weights out of the weigh-in sheet while numbers are hidden (UX-5, RB-6)", async () => {
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  openToday([200, { ...TARGETS, weighIn: { day: "2026-11-02", kg: 70.5, status: "ok" } }], {
    "/api/weigh-ins": [
      200,
      { weighIn: { day: "2026-11-02", kg: 60, status: "excluded" }, refKg: 79.6 },
    ],
  });
  fireEvent.click(await weighButton("Sửa cân hôm nay"));
  const sheet = screen.getByRole("dialog", { name: "Cân hôm nay" });
  const input = within(sheet).getByLabelText("Cân nặng (kg)");
  expect(input).toHaveValue(""); // not prefilled with 70,5
  fireEvent.change(input, { target: { value: "60" } });
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu cân nặng" }));
  const question = await within(sheet).findByText(/^Số này lệch nhiều so với cân tham chiếu\./);
  expect(question.textContent).not.toMatch(/\d/); // no 79,6 trend weight
});

it("clears the field on Cân lại", async () => {
  openToday([200, TARGETS], {
    "/api/weigh-ins": [
      200,
      { weighIn: { day: "2026-11-02", kg: 70.5, status: "excluded" }, refKg: 80 },
    ],
  });
  fireEvent.click(await weighButton());
  const sheet = screen.getByRole("dialog", { name: "Cân hôm nay" });
  fireEvent.change(within(sheet).getByLabelText("Cân nặng (kg)"), { target: { value: "70,5" } });
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu cân nặng" }));
  fireEvent.click(await within(sheet).findByRole("button", { name: "Cân lại" }));
  expect(within(sheet).getByLabelText("Cân nặng (kg)")).toHaveValue("");
  expect(within(sheet).queryByText(/cân tham chiếu/)).not.toBeInTheDocument();
});

it("refuses 25 kg without calling the server", async () => {
  const fetchMock = openToday([200, TARGETS]);
  fireEvent.click(await weighButton());
  const sheet = screen.getByRole("dialog", { name: "Cân hôm nay" });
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
  const sheet = screen.getByRole("dialog", { name: "Cân hôm nay" });
  fireEvent.change(within(sheet).getByLabelText("Cân nặng (kg)"), { target: { value: "79,6" } });
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu cân nặng" }));
  expect(
    await within(sheet).findByText("Không lưu được cân nặng. Máy chủ đang lỗi, thử lại sau."),
  ).toBeInTheDocument();
});

it("hides the user's own calorie and kg numbers, also inside Vì sao", async () => {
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
  await screen.findByText("Đạm 160 g");
  fireEvent.click(screen.getByRole("button", { name: "Ẩn số" }));
  expect(card().textContent).not.toMatch(/\d/);
  expect(screen.getByRole("button", { name: "Hiện số" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Vì sao chỉ tiêu này?" }));
  const dialog = await screen.findByRole("dialog", { name: "Vì sao?" });
  expect(dialog.textContent).toContain("Mức duy trì");
  expect(dialog.textContent).not.toMatch(/2801|2710|2810|1750|1,6/);
  expect(dialog.textContent).toContain("480 kcal");
  expect(localStorage.getItem(HIDE_NUMBERS_KEY)).toBe("1");
  fireEvent.click(within(dialog).getByRole("button", { name: "Đóng" }));

  // A fresh render reads the stored flag.
  cleanup();
  openToday([200, TARGETS]);
  await screen.findByRole("button", { name: "Hiện số" });
  expect(card().textContent).not.toMatch(/\d/);
  fireEvent.click(screen.getByRole("button", { name: "Hiện số" }));
  expect(await screen.findByText("Đạm 160 g")).toBeInTheDocument();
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
