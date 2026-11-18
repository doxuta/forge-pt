import { explainTopic } from "@forge/content";
import { readGirths, SITES } from "@forge/engine";
import { focusManager, onlineManager } from "@tanstack/react-query";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import {
  PROFILE_WEIGHT_TOPIC,
  START_WEIGHT_NOTE,
} from "../src/components/settings/ProfileFields.tsx";
import type { BodyView } from "../src/data/body.ts";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { HIDE_NUMBERS_KEY } from "../src/lib/hideNumbers.ts";
import { setLangForTest } from "../src/lib/i18n.ts";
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
  readings: readGirths(girths, "2026-11-29"),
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
    "/api/weigh-ins": (init) => [
      200,
      { weighIn: { day: "2026-10-30", ...JSON.parse(String(init?.body)), status: "confirmed" } },
    ],
  });
}

// Cài đặt is a long form: under a busy `pnpm -r test` one run of the first test below passed the
// 1 s default of a find. Waits on its renders get more room; nothing here waits on a real timer.
const SLOW = { timeout: 3000 };

/** A letter only Vietnamese spelling uses: none may be left on a screen in English. */
const VI_MARKS = /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;

async function profileSection() {
  return within((await screen.findByRole("region", { name: "Hồ sơ" }, SLOW)) as HTMLElement);
}

/** Type a value and leave the field, as a person does before reading its error. */
const type = (field: HTMLElement, value: string) => {
  fireEvent.change(field, { target: { value } });
  fireEvent.blur(field);
};

it("fills Hồ sơ from the profile and saves the edits with the rest of the form", async () => {
  signIn();
  const fetchMock = mockSettings();
  renderAt("/cai-dat#ho-so");
  const hoSo = await profileSection();
  expect(hoSo.getByRole("radio", { name: "Nam" })).toBeChecked();
  expect(hoSo.getByRole("textbox", { name: "Năm sinh" })).toHaveValue("1996");
  expect(hoSo.getByRole("textbox", { name: "Chiều cao (cm)" })).toHaveValue("172,5");
  expect(hoSo.getByRole("radio", { name: "Ngồi nhiều" })).toBeChecked();
  // The weight now: the last weigh-in (70,2 on 28/10), not the 70 kg typed at the start.
  expect(hoSo.getByRole("textbox", { name: "Cân nặng hiện tại (kg)" })).toHaveValue("70,2");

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
  // The weight was left alone: no weigh-in.
  expect(bodiesOf(fetchMock, "POST", "/api/weigh-ins")).toHaveLength(0);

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
    await screen.findByText("Chưa lưu. Xem lại năm sinh và chiều cao ở Hồ sơ.", {}, SLOW),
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

it("edits the weight with a decimal comma before any weigh-in: the start weight itself", async () => {
  signIn();
  // Two decimals, as the column keeps: a Lưu that leaves the field alone sends the same number.
  const fetchMock = mockSettings([200, { ...TARGETS, lastWeighIn: null, weighIn: null }], {
    ...PROFILE,
    weightKg: 62.25,
  });
  renderAt("/cai-dat#ho-so");
  const hoSo = await profileSection();
  const weight = hoSo.getByRole("textbox", { name: "Cân nặng hiện tại (kg)" });
  expect(weight).toHaveValue("62,25");
  // One line says what saving a new number does.
  expect(hoSo.getByText(START_WEIGHT_NOTE)).toBeInTheDocument();

  type(hoSo.getByRole("textbox", { name: "Chiều cao (cm)" }), "173");
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText("Đã lưu.", {}, SLOW)).toBeInTheDocument();

  // Mid-typing is not an error: the "5" of "57" stays quiet until the field is left.
  fireEvent.change(weight, { target: { value: "5" } });
  expect(hoSo.queryByText("Nhập số kg từ 30 đến 250, ví dụ 62,5")).toBeNull();
  // Onboarding's range and wording; nothing is sent, and the field takes the focus.
  type(weight, "300");
  expect(hoSo.getByText("Nhập số kg từ 30 đến 250, ví dụ 62,5")).toBeInTheDocument();
  // The line saying what the number does stays under the error.
  expect(hoSo.getByText(START_WEIGHT_NOTE)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  expect(
    await screen.findByText("Chưa lưu. Xem lại cân nặng hiện tại ở Hồ sơ.", {}, SLOW),
  ).toBeInTheDocument();
  expect(weight).toHaveFocus();

  type(weight, "68,6");
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText("Đã lưu.", {}, SLOW)).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "PUT", "/api/profile")).toEqual([
    { ...PROFILE, heightCm: 173, weightKg: 62.25 },
    { ...PROFILE, heightCm: 173, weightKg: 68.6 },
  ]);
  // No weigh-in yet: the start weight is the weight, and the server restarts the target from it.
  expect(bodiesOf(fetchMock, "POST", "/api/weigh-ins")).toHaveLength(0);
});

it("restarts everything from a new weight typed in Hồ sơ once weigh-ins exist", async () => {
  signIn();
  const fetchMock = mockSettings();
  renderAt("/cai-dat#ho-so");
  const hoSo = await profileSection();
  type(hoSo.getByRole("textbox", { name: "Cân nặng hiện tại (kg)" }), "56");
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText("Đã lưu.", {}, SLOW)).toBeInTheDocument();
  // The start weight stays history; 56 kg becomes today's weigh-in the average, BMI and calories
  // restart from, so Hôm nay and Tiến độ change with it.
  expect(bodiesOf(fetchMock, "PUT", "/api/profile")).toEqual([PROFILE]);
  expect(bodiesOf(fetchMock, "POST", "/api/weigh-ins")).toEqual([{ kg: 56, restart: true }]);
});

it("shows one weight in Hồ sơ: no second weigh-in block beside it", async () => {
  signIn();
  mockSettings();
  renderAt("/cai-dat#ho-so");
  const hoSo = await profileSection();
  expect(hoSo.getByRole("textbox", { name: "Cân nặng hiện tại (kg)" })).toHaveValue("70,2");
  // Two numbers called "cân nặng" on one page read as a contradiction; the daily ones are on Hôm nay.
  expect(screen.queryByText("Cân nặng trung bình")).toBeNull();
  expect(screen.queryByText(/Lần cân/)).toBeNull();
  expect(screen.queryByRole("button", { name: "Nhập cân nặng hôm nay" })).toBeNull();
});

it("shows the start weight while offline", async () => {
  signIn();
  // A real "offline" event: TanStack pauses today's targets (profile and equipment still answer).
  onlineManager.setOnline(false);
  const fetchMock = mockSettings();
  renderAt("/cai-dat#ho-so");
  const hoSo = await profileSection();
  expect(hoSo.getByRole("textbox", { name: "Cân nặng hiện tại (kg)" })).toHaveValue("70");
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
  expect(row(/^Số bước từ iPhone/)).toHaveAttribute("href", "/cai-dat#iphone");
  // No form on the top page: every Lưu belongs to its own page.
  expect(screen.queryByRole("button", { name: "Lưu" })).toBeNull();
  expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
    "Nhắc nhở",
    // Whether Hôm nay asks for food ("Forge đang nhớ" shows only once a note is kept).
    "Ghi món ăn",
    "Khác",
    "Ngôn ngữ · Language",
    "Tài khoản",
  ]);

  // InBody took Thư viện's tab, so the library lives under Khác with the rest timer.
  const khac = within(screen.getByRole("region", { name: "Khác" }));
  expect(khac.getByRole("link", { name: "Thư viện kiến thức" })).toHaveAttribute(
    "href",
    "/thu-vien",
  );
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

it("judges a cut under BMI 20 on Mục tiêu by the server's BMI, never the start weight or a left-out typo", async () => {
  const held = /dưới 20, nên Forge không cắt calo/;
  // A: opened straight on Mục tiêu; start weight 70 kg (BMI 23,5), the average now BMI 19,7.
  signIn();
  mockSettings([200, { ...TARGETS, bmi: 19.74 }]);
  renderAt("/cai-dat#muc-tieu");
  let muc = within(await screen.findByRole("region", { name: "Mục tiêu" }, SLOW));
  fireEvent.click(muc.getByRole("radio", { name: /^Giảm cân/ }));
  expect(muc.getByText(held)).toHaveTextContent("BMI của bạn là 19,7");
  expect(muc.queryByRole("group", { name: "Tốc độ giảm cân" })).toBeNull();
  cleanup();
  // B: the last number typed is a far-off 52 kg left out (BMI 17,5); the server's BMI is 23,1.
  signIn();
  const excluded = { day: "2026-10-29", kg: 52, status: "excluded" };
  mockSettings([200, { ...TARGETS, lastWeighIn: excluded, bmi: 23.1 }]);
  renderAt("/cai-dat#muc-tieu");
  muc = within(await screen.findByRole("region", { name: "Mục tiêu" }, SLOW));
  fireEvent.click(muc.getByRole("radio", { name: /^Giảm cân/ }));
  expect(muc.queryByText(held)).toBeNull();
  expect(muc.getByRole("group", { name: "Tốc độ giảm cân" })).toBeInTheDocument();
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
  expect(screen.getByRole("status")).toHaveTextContent("Chọn ít nhất một dụng cụ để lưu.");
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
  const cadence = within(hoSo.getByRole("group", { name: "Bao lâu đo một lần" }));
  expect(cadence.getByRole("radio", { name: "Mỗi tuần" })).toBeChecked();
  fireEvent.click(cadence.getByRole("radio", { name: "Mỗi 3 ngày" }));
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText("Đã lưu.", {}, SLOW)).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "PUT", "/api/profile")).toEqual([
    { ...PROFILE, measureCadenceDays: 3 },
  ]);
});

it("keeps one line under the weight and the rest in the library", async () => {
  signIn();
  const fetchMock = mockSettings();
  renderAt("/cai-dat#ho-so");
  const hoSo = await profileSection();
  expect(hoSo.getByText(START_WEIGHT_NOTE)).toBeInTheDocument();
  fireEvent.click(hoSo.getByRole("button", { name: "Tìm hiểu thêm về cân nặng hiện tại" }));
  const sheet = within(await screen.findByRole("dialog", { name: "Tìm hiểu thêm" }));
  expect(sheet.getByText(explainTopic(PROFILE_WEIGHT_TOPIC)!.titleVi)).toBeInTheDocument();
  // The row and the sheet sit inside Hồ sơ's form: neither opening nor closing submits it.
  fireEvent.click(sheet.getByRole("button", { name: "Đóng" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Tìm hiểu thêm" })).toBeNull());
  expect(bodiesOf(fetchMock, "PUT", "/api/profile")).toHaveLength(0);
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});

it("speaks English on Cài đặt once English is picked", async () => {
  setLangForTest("en");
  try {
    signIn();
    mockSettings();
    renderAt("/cai-dat");
    const main = await screen.findByRole("region", { name: "Main settings" }, SLOW);
    expect(
      await within(main).findByRole("link", { name: /^Profile, Male · 172[,.]5 cm$/ }),
    ).toHaveAttribute("href", "/cai-dat#ho-so");
    expect(within(main).getByRole("link", { name: "Goal, Gain weight" })).toBeInTheDocument();
    expect(
      within(main).getByRole("link", { name: "Schedule, 4 sessions · 60 min" }),
    ).toBeInTheDocument();
    expect(within(main).getByRole("link", { name: /^Gym, 1\/\d+ items$/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Settings" })).toBeInTheDocument();
    const other = screen.getByRole("region", { name: "Other" });
    expect(within(other).getByRole("link", { name: "Rest timer" })).toBeInTheDocument();
    const account = screen.getByRole("region", { name: "Account" });
    expect(within(account).getByText("Signed in as Tài")).toBeInTheDocument();
    expect(within(account).getByRole("button", { name: "Sign out" })).toBeInTheDocument();
    const reminders = await screen.findByRole("region", { name: "Reminders" });
    expect(await within(reminders).findByText(/^To turn on reminders, add Forge/)).toBeVisible();
    for (const region of [main, other, reminders]) expect(region.textContent).not.toMatch(VI_MARKS);
    // The name is the user's own.
    expect(account.textContent?.replace("Tài", "")).not.toMatch(VI_MARKS);
    // The language section stays bilingual, each choice in its own language.
    const language = within(screen.getByRole("region", { name: "Ngôn ngữ · Language" }));
    expect(language.getByRole("button", { name: "Tiếng Việt" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(language.getByRole("button", { name: "English" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  } finally {
    setLangForTest("vi");
  }
});

it("speaks English on Hồ sơ once English is picked", async () => {
  setLangForTest("en");
  try {
    signIn();
    const fetchMock = mockSettings();
    renderAt("/cai-dat#ho-so");
    const region = await screen.findByRole("region", { name: "Profile" }, SLOW);
    const hoSo = within(region);
    // The loaded page keeps its English heading (TabPage prints the title as given).
    expect(screen.getByRole("heading", { level: 1, name: "Profile" })).toBeInTheDocument();
    expect(hoSo.getByRole("radio", { name: "Male" })).toBeChecked();
    expect(hoSo.getByRole("radio", { name: "Mostly sitting" })).toBeChecked();
    expect(hoSo.getByRole("textbox", { name: "Birth year" })).toHaveValue("1996");
    // A number to edit keeps every decimal, written the English way.
    expect(hoSo.getByRole("textbox", { name: "Height (cm)" })).toHaveValue("172.5");
    expect(hoSo.getByRole("textbox", { name: "Current weight (kg)" })).toHaveValue("70.2");
    expect(
      hoSo.getByText(
        "Save a new weight and Forge recalculates from it; once it knows your body, calories are reviewed at the Monday check-in.",
      ),
    ).toBeInTheDocument();
    expect(hoSo.getByRole("group", { name: "How often to measure" })).toBeInTheDocument();
    expect(hoSo.getByRole("radio", { name: "Every week" })).toBeChecked();

    type(hoSo.getByRole("textbox", { name: "Height (cm)" }), "90");
    expect(hoSo.getByText("Enter a number from 100 to 250")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(
      await screen.findByText("Not saved. Check height in Profile.", {}, SLOW),
    ).toBeInTheDocument();
    expect(bodiesOf(fetchMock, "PUT", "/api/profile")).toHaveLength(0);

    // The tape: its heading and rows are English; the site names come from the content catalog.
    const measures = within(
      (await screen.findByRole("region", { name: "Body measurements" }, SLOW)) as HTMLElement,
    );
    expect(await measures.findByText("Last measured")).toBeInTheDocument();
    expect(measures.getByRole("button", { name: "Log measurements" })).toBeInTheDocument();
    const own = [...region.children].filter(
      (el) => el.getAttribute("aria-labelledby") !== "measures",
    );
    expect(own.map((el) => el.textContent).join(" ")).not.toMatch(VI_MARKS);
  } finally {
    setLangForTest("vi");
  }
});

it("shows the weight that counts in Hồ sơ, never a left-out typo, and never restarts from it", async () => {
  signIn();
  const excluded = { day: "2026-10-29", kg: 58, status: "excluded" };
  const fetchMock = mockSettings([
    200,
    {
      ...TARGETS,
      lastWeighIn: excluded,
      recentWeighIns: [{ day: "2026-10-28", kg: 70.2, status: "ok" }],
    },
  ]);
  renderAt("/cai-dat#ho-so");
  const hoSo = await profileSection();
  expect(hoSo.getByRole("textbox", { name: "Cân nặng hiện tại (kg)" })).toHaveValue("70,2");
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText("Đã lưu.", {}, SLOW)).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "POST", "/api/weigh-ins")).toEqual([]);
});

it("falls back to the average when the weigh-ins that count are over a month old", async () => {
  signIn();
  mockSettings([
    200,
    {
      ...TARGETS,
      trendKg: 69.5,
      recentWeighIns: [],
      lastWeighIn: { day: "2026-10-29", kg: 58, status: "excluded" },
    },
  ]);
  renderAt("/cai-dat#ho-so");
  const hoSo = await profileSection();
  expect(hoSo.getByRole("textbox", { name: "Cân nặng hiện tại (kg)" })).toHaveValue("69,5");
});

it("saves only the open page's fields over a profile another device changed", async () => {
  signIn();
  let server: Record<string, unknown> = { ...PROFILE };
  const fetchMock = mockFetch({
    "/api/body": [200, BODY],
    "/api/me": [200, { user: OWNER }],
    "/api/profile": (init) => {
      if (init?.method === "PUT") server = JSON.parse(String(init.body));
      return [200, { profile: server }];
    },
    "/api/equipment": [200, { equipmentIds: ["barbell"] }],
    "/api/targets/today": [200, TARGETS],
  });
  const { queryClient } = renderAt("/cai-dat#ho-so");
  const hoSo = await profileSection();
  // The phone sleeps, the iPad changes the goal and days, the phone comes back: the query refetches.
  act(() => focusManager.setFocused(false));
  server = { ...server, goal: "lose", ratePctPerWeek: 0.5, daysPerWeek: 5 };
  act(() => focusManager.setFocused(true));
  await waitFor(() =>
    expect(
      queryClient.getQueryData<{ profile: typeof PROFILE }>(["profile"])?.profile.daysPerWeek,
    ).toBe(5),
  );
  act(() => focusManager.setFocused(undefined as unknown as boolean));
  type(hoSo.getByRole("textbox", { name: "Chiều cao (cm)" }), "173");
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText("Đã lưu.", {}, SLOW)).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "PUT", "/api/profile")).toEqual([
    expect.objectContaining({ heightCm: 173, goal: "lose", ratePctPerWeek: 0.5, daysPerWeek: 5 }),
  ]);
  expect(bodiesOf(fetchMock, "POST", "/api/program")).toEqual([]);
});

it("Ẩn số: no weight in Hồ sơ, blank saves it unchanged, a typed one still restarts", async () => {
  signIn();
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  const fetchMock = mockSettings();
  renderAt("/cai-dat#ho-so");
  const hoSo = await profileSection();
  const weight = hoSo.getByRole("textbox", { name: "Cân nặng hiện tại (kg)" });
  expect(weight).toHaveValue("");
  expect(document.body.textContent).not.toContain("70,2");
  type(weight, "");
  type(hoSo.getByRole("textbox", { name: "Chiều cao (cm)" }), "173");
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText("Đã lưu.", {}, SLOW)).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "PUT", "/api/profile")).toEqual([
    expect.objectContaining({ heightCm: 173, weightKg: 70 }),
  ]);
  expect(bodiesOf(fetchMock, "POST", "/api/weigh-ins")).toEqual([]);

  type(weight, "68");
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  await waitFor(() => expect(bodiesOf(fetchMock, "POST", "/api/weigh-ins")).toHaveLength(1));
  expect(bodiesOf(fetchMock, "POST", "/api/weigh-ins")[0]).toEqual({ kg: 68, restart: true });
  localStorage.removeItem(HIDE_NUMBERS_KEY);
});

it("Ẩn số: Mục tiêu says a cut is held under BMI 20 without the number", async () => {
  signIn();
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  mockSettings([200, { ...TARGETS, bmi: 19.1 }], { ...PROFILE, goal: "lose", ratePctPerWeek: 0.5 });
  renderAt("/cai-dat#muc-tieu");
  expect(await screen.findByText(/^BMI của bạn dưới 20/, {}, SLOW)).toBeInTheDocument();
  expect(screen.queryByText(/19,1/)).toBeNull();
  localStorage.removeItem(HIDE_NUMBERS_KEY);
});

it("reads the height and weight together: asks once about a rare pair, refuses an impossible one", async () => {
  signIn();
  const fetchMock = mockSettings();
  renderAt("/cai-dat#ho-so");
  const hoSo = await profileSection();
  const height = hoSo.getByRole("textbox", { name: "Chiều cao (cm)" });
  // 100 for 172: BMI 70, rare but real.
  type(height, "100");
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText(/rất hiếm gặp/, {}, SLOW)).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "PUT", "/api/profile")).toEqual([]);
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText("Đã lưu.", {}, SLOW)).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "PUT", "/api/profile")).toHaveLength(1);

  // 250 cm at 70,2 kg is fine; at 30 kg it is no one, and a second tap does not pass it.
  type(height, "250");
  type(hoSo.getByRole("textbox", { name: "Cân nặng hiện tại (kg)" }), "30");
  for (let i = 0; i < 2; i++) {
    fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
    expect(await screen.findByText(/không thể cùng đúng/, {}, SLOW)).toBeInTheDocument();
  }
  expect(bodiesOf(fetchMock, "PUT", "/api/profile")).toHaveLength(1);
});
