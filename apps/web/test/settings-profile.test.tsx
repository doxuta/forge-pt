import { readGirths, SITES } from "@forge/engine";
import { onlineManager } from "@tanstack/react-query";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { START_WEIGHT_NOTE } from "../src/components/settings/ProfileFields.tsx";
import type { BodyView } from "../src/data/body.ts";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { HIDE_NUMBERS_KEY } from "../src/lib/hideNumbers.ts";
import { bodiesOf, calledPaths, mockFetch, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };
const PROFILE = {
  userId: "u1",
  sex: "male",
  birthYear: 1996,
  heightCm: 172.5,
  weightKg: 70,
  waistCm: 82,
  neckCm: null,
  jobActivity: "sedentary",
  goal: "gain",
  ratePctPerWeek: 0.25,
  level: "intermediate",
  daysPerWeek: 4,
  minutesPerSession: 60,
  preferredTime: "18:30",
  gymHasAc: true,
  measureCadenceDays: 7,
  updatedAt: "2026-10-28T00:00:00.000Z",
};
// Only what Hồ sơ reads from today's targets.
const TARGETS = {
  day: "2026-10-29",
  targetKcal: 2900,
  trendKg: 70.44,
  weighIn: null,
  lastWeighIn: { day: "2026-10-28", kg: 70.2, status: "ok" },
};

// The API counts age by the Vietnam calendar year.
const VN_YEAR = Number(
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric" }).format(
    new Date(),
  ),
);
const YEAR_ERROR = `Nhập năm sinh từ ${VN_YEAR - 130} đến ${VN_YEAR - 18}`;

function signIn() {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
}

const girths = Object.fromEntries(SITES.map((s) => [s, []])) as unknown as BodyView["series"];
girths.chest = [{ day: "2026-11-20", cm: 92.3 }];
girths.waist = [{ day: "2026-11-27", cm: 78 }];
girths.arm = [{ day: "2026-11-27", cm: 33.2 }];
const BODY: BodyView = {
  today: "2026-11-29",
  cadenceDays: 7,
  due: false,
  lastDay: "2026-11-27",
  series: girths,
  readings: readGirths(girths),
};

/** PUT /api/profile echoes its body, as the API does. */
function mockSettings(targets: [number, unknown] = [200, TARGETS], profile = PROFILE) {
  return mockFetch({
    "/api/body": [200, BODY],
    "/api/me": [200, { user: OWNER }],
    "/api/profile": (init) =>
      init?.method === "PUT"
        ? [200, { profile: JSON.parse(String(init.body)) }]
        : [200, { profile }],
    "/api/equipment": [200, { equipmentIds: ["barbell"] }],
    "/api/targets/today": targets,
  });
}

// Cài đặt is a long form: under a busy `pnpm -r test` one run of the first test below passed the
// 1 s default of a find. Waits on its renders get more room; nothing here waits on a real timer.
const SLOW = { timeout: 3000 };

async function profileSection() {
  return within((await screen.findByRole("region", { name: "Hồ sơ" }, SLOW)) as HTMLElement);
}

const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });

it("fills Hồ sơ from the profile and saves the edits with the rest of the form", async () => {
  signIn();
  const fetchMock = mockSettings();
  renderAt("/cai-dat#ho-so");
  const hoSo = await profileSection();
  expect(hoSo.getByRole("radio", { name: "Nam" })).toBeChecked();
  expect(hoSo.getByRole("textbox", { name: "Năm sinh" })).toHaveValue("1996");
  expect(hoSo.getByRole("textbox", { name: "Chiều cao (cm)" })).toHaveValue("172,5");
  expect(hoSo.getByRole("radio", { name: "Ngồi nhiều" })).toBeChecked();
  expect(hoSo.getByRole("textbox", { name: "Cân nặng lúc bắt đầu (kg)" })).toHaveValue("70");

  fireEvent.click(hoSo.getByRole("radio", { name: "Nữ" }));
  type(hoSo.getByRole("textbox", { name: "Năm sinh" }), "1990");
  type(hoSo.getByRole("textbox", { name: "Chiều cao (cm)" }), "175");
  fireEvent.click(hoSo.getByRole("radio", { name: "Vận động vừa" }));
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText("Đã lưu.", {}, SLOW)).toBeInTheDocument();

  // Start weight, waist, neck and level go back as they were.
  expect(bodiesOf(fetchMock, "PUT", "/api/profile")).toEqual([
    { ...PROFILE, sex: "female", birthYear: 1990, heightCm: 175, jobActivity: "moderate" },
  ]);
  // The server may have restarted the target from the new body: today's targets are asked again.
  await waitFor(
    () => expect(calledPaths(fetchMock).filter((p) => p === "/api/targets/today")).toHaveLength(2),
    SLOW,
  );

  // An edit after saving makes "Đã lưu." stale.
  type(hoSo.getByRole("textbox", { name: "Năm sinh" }), "1991");
  expect(screen.queryByText("Đã lưu.")).toBeNull();
});

it("refuses a birth year or height the targets cannot use, in Vietnamese, and sends nothing", async () => {
  signIn();
  const fetchMock = mockSettings();
  renderAt("/cai-dat#ho-so");
  const hoSo = await profileSection();
  const year = hoSo.getByRole("textbox", { name: "Năm sinh" });
  const height = hoSo.getByRole("textbox", { name: "Chiều cao (cm)" });

  // Adults only, as the screening: 18 this year passes, 17 does not.
  type(year, String(VN_YEAR - 18));
  expect(hoSo.queryByText(YEAR_ERROR)).toBeNull();
  type(year, String(VN_YEAR - 17));
  expect(hoSo.getByText(YEAR_ERROR)).toBeInTheDocument();
  type(height, "90");
  expect(hoSo.getByText("Nhập số từ 100 đến 250")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  expect(
    await screen.findByText("Chưa lưu. Kiểm tra lại Năm sinh và Chiều cao ở mục Hồ sơ.", {}, SLOW),
  ).toBeInTheDocument();
  expect(year).toHaveFocus();
  expect(bodiesOf(fetchMock, "PUT", "/api/profile")).toHaveLength(0);

  // After a refused Lưu an emptied field is flagged too.
  type(year, "");
  expect(hoSo.getByText(YEAR_ERROR)).toBeInTheDocument();

  type(year, "1996");
  type(height, "172.5");
  expect(hoSo.queryByText(YEAR_ERROR)).toBeNull();
  expect(hoSo.queryByText("Nhập số từ 100 đến 250")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText("Đã lưu.", {}, SLOW)).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "PUT", "/api/profile")).toEqual([
    expect.objectContaining({ birthYear: 1996, heightCm: 172.5 }),
  ]);
});

it("edits the start weight with a decimal comma, apart from the weigh-ins", async () => {
  signIn();
  // Two decimals, as the column keeps: a Lưu that leaves the field alone sends the same number.
  const fetchMock = mockSettings([200, TARGETS], { ...PROFILE, weightKg: 62.25 });
  renderAt("/cai-dat#ho-so");
  const hoSo = await profileSection();
  const weight = hoSo.getByRole("textbox", { name: "Cân nặng lúc bắt đầu (kg)" });
  expect(weight).toHaveValue("62,25");
  // One line says which number is which.
  expect(
    hoSo.getByText(
      "Số cân lúc bạn mới bắt đầu; Forge chỉ dùng nó tới lần cân đầu tiên. Cân mỗi sáng thì dùng nút cân ở cuối mục này, ô này vẫn giữ nguyên.",
    ),
  ).toBeInTheDocument();
  expect(hoSo.getByRole("button", { name: "Nhập cân nặng hôm nay" })).toBeInTheDocument();

  type(hoSo.getByRole("textbox", { name: "Chiều cao (cm)" }), "173");
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText("Đã lưu.", {}, SLOW)).toBeInTheDocument();

  // Onboarding's range and wording; nothing is sent, and the field takes the focus.
  type(weight, "300");
  expect(hoSo.getByText("Nhập số kg từ 30 đến 250, ví dụ 62,5")).toBeInTheDocument();
  // The line telling the two weights apart stays under the error.
  expect(hoSo.getByText(START_WEIGHT_NOTE)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  expect(
    await screen.findByText("Chưa lưu. Kiểm tra lại Cân nặng lúc bắt đầu ở mục Hồ sơ.", {}, SLOW),
  ).toBeInTheDocument();
  expect(weight).toHaveFocus();

  type(weight, "68,6");
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText("Đã lưu.", {}, SLOW)).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "PUT", "/api/profile")).toEqual([
    { ...PROFILE, heightCm: 173, weightKg: 62.25 },
    { ...PROFILE, heightCm: 173, weightKg: 68.6 },
  ]);
  // Never a weigh-in: the daily weights stay as they were.
  expect(bodiesOf(fetchMock, "POST", "/api/weigh-ins")).toHaveLength(0);
});

it("shows the last weigh-in and the average read-only, hides them under Ẩn số and weighs in from a sheet", async () => {
  signIn();
  mockSettings();
  const first = renderAt("/cai-dat#ho-so");
  let hoSo = await profileSection();
  // The number last typed leads; the average is its own row, in plain words.
  expect(await hoSo.findByText("70,2 kg")).toBeInTheDocument();
  expect(hoSo.getByText("Lần cân gần nhất · 28/10")).toBeInTheDocument();
  expect(hoSo.getByText("Cân nặng trung bình")).toBeInTheDocument();
  expect(hoSo.getByText("70,4 kg")).toBeInTheDocument();

  fireEvent.click(hoSo.getByRole("button", { name: "Nhập cân nặng hôm nay" }));
  const sheet = await screen.findByRole("dialog", { name: "Nhập cân nặng hôm nay" });
  // Not nested in the settings form (it has its own), nor trapped in a Konsta Block.
  expect(sheet.closest("form")).toBeNull();
  expect(sheet.closest(".k-block")).toBeNull();
  first.unmount();

  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  renderAt("/cai-dat#ho-so");
  hoSo = await profileSection();
  expect(await hoSo.findAllByText("••• kg")).toHaveLength(2);
  expect(hoSo.queryByText(/70/)).toBeNull();
});

it("says today's weigh-in, one left out of the average, and nothing more without targets", async () => {
  signIn();
  const weighIn = { day: "2026-10-29", kg: 70.8, status: "ok" };
  mockSettings([200, { ...TARGETS, trendKg: null, weighIn, lastWeighIn: weighIn }]);
  const first = renderAt("/cai-dat#ho-so");
  let hoSo = await profileSection();
  expect(await hoSo.findByText("70,8 kg")).toBeInTheDocument();
  expect(hoSo.getByText("Lần cân hôm nay")).toBeInTheDocument();
  expect(hoSo.queryByText("Cân nặng trung bình")).toBeNull();
  expect(hoSo.getByRole("button", { name: "Sửa cân nặng hôm nay" })).toBeInTheDocument();
  first.unmount();

  const left = { day: "2026-10-29", kg: 56, status: "excluded" };
  mockSettings([200, { ...TARGETS, weighIn: left, lastWeighIn: left }]);
  const second = renderAt("/cai-dat#ho-so");
  hoSo = await profileSection();
  expect(await hoSo.findByText("56 kg")).toBeInTheDocument();
  expect(hoSo.getByText("Lần cân hôm nay, chưa tính vào trung bình")).toBeInTheDocument();
  second.unmount();

  // Targets unreachable: the start weight field and the button, never an error mid-form.
  mockSettings([500, { error: "internal" }]);
  renderAt("/cai-dat#ho-so");
  hoSo = await profileSection();
  expect(
    await hoSo.findByRole("button", { name: "Nhập cân nặng hôm nay" }, SLOW),
  ).toBeInTheDocument();
  await waitFor(() => expect(hoSo.queryByText("Đang tải…")).toBeNull(), SLOW);
  expect(hoSo.queryByText(/Lần cân/)).toBeNull();
  expect(hoSo.getByRole("textbox", { name: "Cân nặng lúc bắt đầu (kg)" })).toHaveValue("70");
});

it("shows the start weight while offline", async () => {
  signIn();
  // A real "offline" event: TanStack pauses today's targets (profile and equipment still answer).
  onlineManager.setOnline(false);
  const fetchMock = mockSettings();
  renderAt("/cai-dat#ho-so");
  const hoSo = await profileSection();
  expect(hoSo.getByRole("textbox", { name: "Cân nặng lúc bắt đầu (kg)" })).toHaveValue("70");
  expect(hoSo.queryByText("Đang tải…")).toBeNull();
  expect(calledPaths(fetchMock)).not.toContain("/api/targets/today");
});

it("lists Cài đặt as iOS rows with their values, then reminders, other screens and Đăng xuất", async () => {
  signIn();
  mockSettings();
  renderAt("/cai-dat");
  const rows = within(await screen.findByRole("region", { name: "Cài đặt chính" }, SLOW));
  // Each row opens its own page and says what is set now.
  const row = (name: RegExp) => rows.getByRole("link", { name });
  expect(await rows.findByRole("link", { name: "Hồ sơ, Nam · 172,5 cm" })).toHaveAttribute(
    "href",
    "/cai-dat#ho-so",
  );
  expect(row(/^Mục tiêu, Tăng cân$/)).toHaveAttribute("href", "/cai-dat#muc-tieu");
  expect(row(/^Lịch tập, 4 buổi · 60 phút$/)).toHaveAttribute("href", "/cai-dat#lich-tap");
  expect(row(/^Phòng tập, 1\/\d+ dụng cụ$/)).toHaveAttribute("href", "/cai-dat#phong-tap");
  expect(row(/^Kế hoạch “nếu… thì…”/)).toHaveAttribute("href", "/cai-dat#ke-hoach");
  // No form on the top page: every Lưu belongs to its own page.
  expect(screen.queryByRole("button", { name: "Lưu" })).toBeNull();
  expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
    "Nhắc nhở",
    "Khác",
    "Tài khoản",
  ]);

  // Thư viện is a tab of its own now, so Khác only has the rest timer.
  const khac = within(screen.getByRole("region", { name: "Khác" }));
  expect(khac.queryByRole("link", { name: "Thư viện kiến thức" })).toBeNull();
  expect(khac.getByRole("link", { name: "Đồng hồ nghỉ" })).toHaveAttribute("href", "/thu-nghiem");

  const account = within(screen.getByRole("region", { name: "Tài khoản" }));
  expect(account.getByText("Đang đăng nhập: Tài")).toBeInTheDocument();
  // A destructive row, as Settings' Sign Out: red words, no outlined button.
  expect(account.getByRole("button", { name: "Đăng xuất" })).toHaveClass("text-destructive");
});

it("opens each part on its own page with its own Lưu, sending the rest as saved", async () => {
  signIn();
  const fetchMock = mockSettings();
  renderAt("/cai-dat#muc-tieu");
  expect(
    await screen.findByRole("heading", { level: 1, name: "Mục tiêu" }, SLOW),
  ).toBeInTheDocument();
  // The goal radios keep their group name under the page title.
  const muc = within(await screen.findByRole("region", { name: "Mục tiêu" }, SLOW));
  expect(muc.getByRole("group", { name: "Mục tiêu" })).toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "Hồ sơ" })).toBeNull();
  fireEvent.click(muc.getByRole("radio", { name: /^Giảm cân/ }));
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText("Đã lưu.", {}, SLOW)).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "PUT", "/api/profile")).toEqual([
    expect.objectContaining({ ...PROFILE, goal: "lose", ratePctPerWeek: expect.any(Number) }),
  ]);
  // Equipment is Phòng tập's: Mục tiêu never sends it.
  expect(bodiesOf(fetchMock, "PUT", "/api/equipment")).toHaveLength(0);
  cleanup();

  renderAt("/cai-dat#phong-tap");
  const gym = within(await screen.findByRole("region", { name: "Phòng tập" }, SLOW));
  // The ✓ in the top bar is the page's one prominent button; "Chọn tất cả" is a row of the list.
  expect(screen.getByRole("button", { name: "Lưu" })).toHaveClass("rounded-full", "bg-tint");
  expect(gym.getByRole("button", { name: "Chọn tất cả (phòng gym đủ máy)" })).toBeInTheDocument();
});

it("opens the plan page from #ke-hoach, the link on Hôm nay", async () => {
  signIn();
  mockSettings();
  renderAt("/cai-dat#ke-hoach");
  expect(
    await screen.findByRole("heading", { level: 1, name: "Kế hoạch “nếu… thì…”" }, SLOW),
  ).toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Kế hoạch “nếu… thì…”" })).toHaveAttribute(
    "id",
    "ke-hoach",
  );
  expect(screen.queryByRole("region", { name: "Hồ sơ" })).toBeNull();
});

it("keeps Lưu in the page, and says why it is off", async () => {
  signIn();
  mockSettings();
  renderAt("/cai-dat#phong-tap");
  const save = await screen.findByRole("button", { name: "Lưu" }, SLOW);
  // In the top bar of the pushed page, not a bar over the content.
  expect(save.closest(".k-navbar")).not.toBeNull();
  const gym = within(screen.getByRole("region", { name: "Phòng tập" }));
  fireEvent.click(gym.getByRole("checkbox", { name: /Thanh đòn/ }));
  expect(save).toBeDisabled();
  expect(screen.getByRole("status")).toHaveTextContent(
    "Chọn ít nhất một dụng cụ ở Phòng tập để lưu.",
  );
});

it("shows the last tape measurements under the weigh-ins and goes to the measuring page", async () => {
  signIn();
  mockSettings();
  const { router } = renderAt("/cai-dat#ho-so");
  const section = within(
    (await screen.findByRole("region", { name: "Số đo cơ thể" }, SLOW)) as HTMLElement,
  );
  expect(await section.findByText("27/11")).toBeInTheDocument();
  expect(section.getByText("Ngực 92,3 · Eo 78 · Bắp tay 33,2")).toBeInTheDocument();
  fireEvent.click(section.getByRole("button", { name: "Nhập số đo" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/so-do"));
});

it("keeps only the day of the last measurements under Ẩn số", async () => {
  signIn();
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  mockSettings();
  renderAt("/cai-dat#ho-so");
  const section = (await screen.findByRole(
    "region",
    { name: "Số đo cơ thể" },
    SLOW,
  )) as HTMLElement;
  expect(await within(section).findByText("27/11")).toBeInTheDocument();
  expect(section.textContent?.replace("27/11", "")).not.toMatch(/\d/);
});

it("asks for the tape every 3 days once chosen, with the rest of Hồ sơ", async () => {
  signIn();
  const fetchMock = mockSettings();
  renderAt("/cai-dat#ho-so");
  const hoSo = await profileSection();
  const cadence = within(hoSo.getByRole("group", { name: "Nhắc đo số đo" }));
  expect(cadence.getByRole("radio", { name: "Mỗi tuần" })).toBeChecked();
  fireEvent.click(cadence.getByRole("radio", { name: "Mỗi 3 ngày" }));
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText("Đã lưu.", {}, SLOW)).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "PUT", "/api/profile")).toEqual([
    { ...PROFILE, measureCadenceDays: 3 },
  ]);
});
