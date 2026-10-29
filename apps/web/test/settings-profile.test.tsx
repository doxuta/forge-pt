import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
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

/** PUT /api/profile echoes its body, as the API does. */
function mockSettings(targets: [number, unknown] = [200, TARGETS]) {
  return mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": (init) =>
      init?.method === "PUT"
        ? [200, { profile: JSON.parse(String(init.body)) }]
        : [200, { profile: PROFILE }],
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
  renderAt("/cai-dat");
  const hoSo = await profileSection();
  expect(hoSo.getByRole("radio", { name: "Nam" })).toBeChecked();
  expect(hoSo.getByRole("textbox", { name: "Năm sinh" })).toHaveValue("1996");
  expect(hoSo.getByRole("textbox", { name: "Chiều cao (cm)" })).toHaveValue("172,5");
  expect(hoSo.getByRole("radio", { name: "Ngồi nhiều" })).toBeChecked();
  // Weight follows the weigh-ins: nothing to type here.
  expect(hoSo.queryByRole("textbox", { name: /Cân nặng/ })).toBeNull();

  fireEvent.click(hoSo.getByRole("radio", { name: "Nữ" }));
  type(hoSo.getByRole("textbox", { name: "Năm sinh" }), "1990");
  type(hoSo.getByRole("textbox", { name: "Chiều cao (cm)" }), "175");
  fireEvent.click(hoSo.getByRole("radio", { name: "Vận động vừa" }));
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText("Đã lưu.", {}, SLOW)).toBeInTheDocument();

  // Weight, waist, neck and level go back as they were.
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
  renderAt("/cai-dat");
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

it("shows the last weigh-in and the average read-only, hides them under Ẩn số and weighs in from a sheet", async () => {
  signIn();
  mockSettings();
  const first = renderAt("/cai-dat");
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
  renderAt("/cai-dat");
  hoSo = await profileSection();
  expect(await hoSo.findAllByText("••• kg")).toHaveLength(2);
  expect(hoSo.queryByText(/70/)).toBeNull();
});

it("says today's weigh-in, one left out of the average, then the weight typed at the start", async () => {
  signIn();
  const weighIn = { day: "2026-10-29", kg: 70.8, status: "ok" };
  mockSettings([200, { ...TARGETS, trendKg: null, weighIn, lastWeighIn: weighIn }]);
  const first = renderAt("/cai-dat");
  let hoSo = await profileSection();
  expect(await hoSo.findByText("70,8 kg")).toBeInTheDocument();
  expect(hoSo.getByText("Lần cân hôm nay")).toBeInTheDocument();
  expect(hoSo.queryByText("Cân nặng trung bình")).toBeNull();
  expect(hoSo.getByRole("button", { name: "Sửa cân nặng hôm nay" })).toBeInTheDocument();
  first.unmount();

  const left = { day: "2026-10-29", kg: 56, status: "excluded" };
  mockSettings([200, { ...TARGETS, weighIn: left, lastWeighIn: left }]);
  const second = renderAt("/cai-dat");
  hoSo = await profileSection();
  expect(await hoSo.findByText("56 kg")).toBeInTheDocument();
  expect(hoSo.getByText("Lần cân hôm nay, chưa tính vào trung bình")).toBeInTheDocument();
  second.unmount();

  // Targets unreachable: the start weight, never an error in the middle of the form.
  mockSettings([500, { error: "internal" }]);
  renderAt("/cai-dat");
  hoSo = await profileSection();
  expect(await hoSo.findByText("70 kg")).toBeInTheDocument();
  expect(hoSo.getByText("Cân nặng lúc bắt đầu")).toBeInTheDocument();
  expect(hoSo.getByRole("button", { name: "Nhập cân nặng hôm nay" })).toBeInTheDocument();
});

it("shows the start weight while offline, and still scrolls to the plan", async () => {
  signIn();
  const scrolled: string[] = [];
  Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
    scrolled.push(this.id);
  });
  // A real "offline" event: TanStack pauses today's targets (profile and equipment still answer).
  onlineManager.setOnline(false);
  const fetchMock = mockSettings();
  renderAt("/cai-dat#ke-hoach");
  const hoSo = await profileSection();
  expect(await hoSo.findByText("70 kg")).toBeInTheDocument();
  expect(hoSo.getByText("Cân nặng lúc bắt đầu")).toBeInTheDocument();
  expect(hoSo.queryByText("Đang tải…")).toBeNull();
  expect(calledPaths(fetchMock)).not.toContain("/api/targets/today");
  await waitFor(() => expect(scrolled).toContain("ke-hoach"));
  // @ts-expect-error jsdom has no scrollIntoView; drop the stub.
  delete Element.prototype.scrollIntoView;
});

it("scrolls to the plan once per visit, not again when the network comes back", async () => {
  signIn();
  const scrolled: string[] = [];
  Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
    scrolled.push(this.id);
  });
  onlineManager.setOnline(false);
  const fetchMock = mockSettings();
  const reply = fetchMock.getMockImplementation()!;
  // Real latency: the refetch shows fetching, then success, in two renders.
  fetchMock.mockImplementation(async (input, init) => {
    if (String(input) === "/api/targets/today") await new Promise((r) => setTimeout(r, 80));
    return reply(input, init);
  });
  renderAt("/cai-dat#ke-hoach");
  await waitFor(() => expect(scrolled).toContain("ke-hoach"));
  const before = scrolled.filter((id) => id === "ke-hoach").length;
  act(() => onlineManager.setOnline(true));
  expect(await screen.findByText("70,4 kg", {}, SLOW)).toBeInTheDocument();
  await new Promise((r) => setTimeout(r, 100));
  expect(scrolled.filter((id) => id === "ke-hoach")).toHaveLength(before);
  // @ts-expect-error jsdom has no scrollIntoView; drop the stub.
  delete Element.prototype.scrollIntoView;
});

it("groups Cài đặt into titled sections, with other screens and Đăng xuất at the end", async () => {
  signIn();
  mockSettings();
  renderAt("/cai-dat");
  await screen.findByRole("button", { name: "Lưu" }, SLOW);
  expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
    "Hồ sơ",
    "Mục tiêu",
    "Lịch tập",
    "Phòng tập",
    "Kế hoạch “nếu… thì…”",
    "Nhắc nhở",
    "Khác",
    "Tài khoản",
  ]);
  // The goal radios keep their group name under the section title.
  const muc = within(screen.getByRole("region", { name: "Mục tiêu" }));
  expect(muc.getByRole("group", { name: "Mục tiêu" })).toBeInTheDocument();

  const khac = within(screen.getByRole("region", { name: "Khác" }));
  expect(khac.getByRole("link", { name: "Thư viện “Vì sao?”" })).toHaveAttribute(
    "href",
    "/thu-vien",
  );
  expect(khac.getByRole("link", { name: "Đồng hồ nghỉ" })).toHaveAttribute("href", "/thu-nghiem");

  const account = within(screen.getByRole("region", { name: "Tài khoản" }));
  expect(account.getByText("Đang đăng nhập: Tài")).toBeInTheDocument();
  expect(account.getByRole("button", { name: "Đăng xuất" })).toBeInTheDocument();

  // One button shape on the page; "Chọn tất cả" is a full touch target too.
  for (const name of ["Lưu", "Đăng xuất", "Chọn tất cả (phòng gym đủ máy)"])
    expect(screen.getByRole("button", { name }), name).toHaveClass("rounded-full");
  expect(screen.getByRole("button", { name: "Chọn tất cả (phòng gym đủ máy)" })).toHaveClass(
    "min-h-11",
  );
});

it("pins Lưu to the bottom once something changed, and says why it is off", async () => {
  signIn();
  mockSettings();
  renderAt("/cai-dat");
  const save = await screen.findByRole("button", { name: "Lưu" }, SLOW);
  const bar = save.parentElement as HTMLElement;
  expect(bar.className).not.toContain("sticky");
  expect(bar).not.toHaveAttribute("data-save-bar");
  const gym = within(screen.getByRole("region", { name: "Phòng tập" }));
  fireEvent.click(gym.getByRole("checkbox", { name: /Thanh đòn/ }));
  expect(bar.className).toContain("sticky");
  // styles.css lifts the root notes above the bar while it carries this.
  expect(bar).toHaveAttribute("data-save-bar");
  expect(save).toBeDisabled();
  expect(within(bar).getByRole("status")).toHaveTextContent(
    "Chọn ít nhất một dụng cụ ở Phòng tập để lưu.",
  );
});

it("scrolls to the plan again once Hồ sơ's weight has loaded", async () => {
  signIn();
  const scrolled: { id: string; weightShown: boolean }[] = [];
  Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
    scrolled.push({ id: this.id, weightShown: screen.queryByText("70,4 kg") !== null });
  });
  const fetchMock = mockSettings();
  let answer = () => {};
  const held = new Promise<void>((r) => {
    answer = r;
  });
  const reply = fetchMock.getMockImplementation()!;
  fetchMock.mockImplementation(async (input, init) => {
    if (String(input) === "/api/targets/today") await held;
    return reply(input, init);
  });
  renderAt("/cai-dat#ke-hoach");
  await screen.findByRole("button", { name: "Lưu" }, SLOW);
  answer();
  await screen.findByText("70,4 kg");
  await waitFor(() => expect(scrolled.at(-1)).toEqual({ id: "ke-hoach", weightShown: true }));
  // @ts-expect-error jsdom has no scrollIntoView; drop the stub.
  delete Element.prototype.scrollIntoView;
});
