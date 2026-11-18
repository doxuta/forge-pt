import type { WeekOverview } from "@forge/engine";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { ScheduleStep } from "../src/components/onboarding/ScheduleStep.tsx";
import { offerKept } from "../src/components/ProgrammeOffer.tsx";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { setLangForTest } from "../src/lib/i18n.ts";
import { bodiesOf, mockFetch, renderAt } from "./utils.tsx";

// The 2- and 3-day programmes on the screens (round 3, idea 2): the days choice, Tuần này's offer
// after two thin weeks, and the line that keeps a full-body week's bars from reading as a fault.

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };
const PROFILE = {
  sex: "male",
  birthYear: 2002,
  heightCm: 173,
  weightKg: 55.5,
  waistCm: null,
  neckCm: null,
  jobActivity: "sedentary",
  goal: "gain",
  ratePctPerWeek: 0.25,
  level: "intermediate",
  daysPerWeek: 4,
  minutesPerSession: 60,
  preferredTime: "20:00",
  gymHasAc: null,
};
const WEEK: WeekOverview = {
  weekStart: "2026-11-16",
  templateKey: "ul4",
  offered: "upper_a",
  sessions: [
    { slotKey: "upper_a", nameVi: "Thân trên A", status: "planned", day: null, minutes: 58 },
  ],
  volume: [{ muscle: "chest", done: 0, planned: 5, min: 10, max: 16 }],
  deload: null,
  weekTarget: 3,
  templateSlots: 4,
  stalls: [],
};
// The owner's own two weeks: 3 sessions, then none, of 4.
const OFFER: WeekOverview["programme"] = {
  days: 2,
  planned: 4,
  weeks: [
    { weekStart: "2026-11-02", done: 3 },
    { weekStart: "2026-11-09", done: 0 },
  ],
};
const FULL_BODY: WeekOverview = {
  ...WEEK,
  templateKey: "fb2",
  offered: "full_a",
  sessions: [
    { slotKey: "full_a", nameVi: "Toàn thân A", status: "planned", day: null, minutes: 58 },
    { slotKey: "full_b", nameVi: "Toàn thân B", status: "planned", day: null, minutes: 57 },
  ],
  weekTarget: 1,
  templateSlots: 2,
};
const KEPT_KEY = "forge.saved.u1.programme.kept";
const NOTE =
  "Giáo án 2 buổi tập ít hiệp hơn khoảng nên tập ở mỗi nhóm cơ. Đó là do số buổi của giáo án, không phải bạn tập thiếu.";

type Reply = [number, unknown];
function openWeek(routes: Record<string, Reply | ((init?: RequestInit) => Reply)> = {}) {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: PROFILE }],
    "/api/week": [200, { ...WEEK, programme: OFFER }],
    "/api/sessions/next": [409, { error: "conflict", message: "" }],
    ...routes,
  });
  return { fetchMock, ...renderAt("/tuan-nay") };
}
const offer = () => screen.findByRole("region", { name: "Giáo án 2 buổi mỗi tuần" });

afterEach(() => {
  cleanup();
  localStorage.clear();
  setLangForTest("vi");
});

it("offers the 2-day programme with the two weeks it read, and changes nothing by itself", async () => {
  const { fetchMock } = openWeek();
  const card = within(await offer());
  expect(
    card.getByText(
      "Tuần trước nữa bạn tập 3 buổi, tuần trước 0 buổi; kế hoạch là 4 buổi mỗi tuần.",
    ),
  ).toBeInTheDocument();
  expect(
    card.getByText(
      "Giáo án 2 buổi tập toàn thân mỗi buổi, nên tuần ít buổi vẫn tập được mọi nhóm cơ lớn; muốn đổi lại thì vào Cài đặt.",
    ),
  ).toBeInTheDocument();
  expect(card.getByRole("button", { name: "Đổi sang 2 buổi" })).toBeEnabled();
  expect(card.getByRole("button", { name: "Giữ 4 buổi" })).toBeEnabled();
  // It leads the page, above the sessions it is about.
  const headings = screen.getAllByRole("heading").map((h) => h.textContent);
  expect(headings.indexOf("Giáo án 2 buổi mỗi tuần")).toBeLessThan(headings.indexOf("Buổi tập"));
  // Showing it saved nothing.
  expect(bodiesOf(fetchMock, "PUT", "/api/profile")).toEqual([]);
  // No exclamation mark, no word of blame.
  expect((await offer()).textContent).not.toMatch(/!|thiếu|lười|bỏ/);
});

it("“Đổi sang 2 buổi” saves the days through the profile and the week is planned again", async () => {
  let saved = false;
  const { fetchMock } = openWeek({
    "/api/profile": (init) => {
      if (init?.method !== "PUT") return [200, { profile: PROFILE }];
      saved = true;
      return [200, { profile: JSON.parse(String(init.body)) }];
    },
    "/api/week": () => [200, saved ? FULL_BODY : { ...WEEK, programme: OFFER }],
  });
  fireEvent.click(within(await offer()).getByRole("button", { name: "Đổi sang 2 buổi" }));
  // The whole profile as it is, with only the days changed: the save Cài đặt makes.
  await waitFor(() =>
    expect(bodiesOf(fetchMock, "PUT", "/api/profile")).toEqual([{ ...PROFILE, daysPerWeek: 2 }]),
  );
  // The server switched the programme: the week comes back as full-body sessions, with no offer.
  expect(await screen.findByText("Toàn thân A")).toBeInTheDocument();
  expect(screen.getByText("Toàn thân B")).toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "Giáo án 2 buổi mỗi tuần" })).toBeNull();
  expect(screen.getByText("Tập đủ 1 trong 2 buổi là giữ được chuỗi tuần.")).toBeInTheDocument();
  expect(screen.getByText(NOTE)).toBeInTheDocument();
  // Nothing was kept away: the choice was made, not put off.
  expect(localStorage.getItem(KEPT_KEY)).toBeNull();
});

it("a save that fails says so and leaves the offer and the plan as they were", async () => {
  openWeek({
    "/api/profile": (init) =>
      init?.method === "PUT"
        ? [500, { error: "internal", message: "" }]
        : [200, { profile: PROFILE }],
  });
  fireEvent.click(within(await offer()).getByRole("button", { name: "Đổi sang 2 buổi" }));
  const card = within(await offer());
  expect(await card.findByRole("alert")).toHaveTextContent("Không lưu được. Thử lại.");
  expect(card.getByRole("button", { name: "Đổi sang 2 buổi" })).toBeEnabled();
  expect(screen.getByText("Thân trên A")).toBeInTheDocument();
});

it("“Giữ 4 buổi” puts the offer away on this device for 4 weeks, and saves nothing", async () => {
  const { fetchMock } = openWeek();
  fireEvent.click(within(await offer()).getByRole("button", { name: "Giữ 4 buổi" }));
  expect(screen.queryByRole("region", { name: "Giáo án 2 buổi mỗi tuần" })).toBeNull();
  expect(bodiesOf(fetchMock, "PUT", "/api/profile")).toEqual([]);
  expect(localStorage.getItem(KEPT_KEY)).not.toBeNull();
  // Opened again, it stays away.
  cleanup();
  openWeek();
  expect(await screen.findByRole("region", { name: "Buổi tập" })).toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "Giáo án 2 buổi mỗi tuần" })).toBeNull();

  // 27 days on it is still away; on the 28th it may be offered again.
  localStorage.setItem(KEPT_KEY, JSON.stringify("2026-11-18"));
  expect(offerKept("2026-11-18")).toBe(true);
  expect(offerKept("2026-12-15")).toBe(true);
  expect(offerKept("2026-12-16")).toBe(false);
  // A date from a clock set ahead never hides it for good.
  expect(offerKept("2026-11-17")).toBe(false);
  localStorage.removeItem(KEPT_KEY);
  expect(offerKept("2026-11-18")).toBe(false);
});

it("shows no offer without one, and none on a saved copy of the week (the save needs the server)", async () => {
  openWeek({ "/api/week": [200, WEEK] });
  expect(await screen.findByRole("region", { name: "Buổi tập" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /^Đổi sang/ })).toBeNull();
  // A 4-day week says nothing about sets under the band either.
  expect(screen.queryByText(/không phải bạn tập thiếu/)).toBeNull();
});

it("opens the evidence card of the choice from the offer", async () => {
  openWeek();
  fireEvent.click(
    within(await offer()).getByRole("button", { name: "Tìm hiểu thêm về giáo án 2 buổi" }),
  );
  const sheet = within(await screen.findByRole("dialog", { name: "Tìm hiểu thêm" }));
  expect(sheet.getByText("Giáo án 2 hoặc 3 buổi mỗi tuần")).toBeInTheDocument();
});

it("says the offer in English when the app is in English", async () => {
  setLangForTest("en");
  openWeek();
  const card = within(await screen.findByRole("region", { name: "The 2-day program" }));
  expect(
    card.getByText("Workouts two weeks ago: 3; last week: 0. Your plan is 4 a week."),
  ).toBeInTheDocument();
  expect(card.getByRole("button", { name: "Switch to 2 days" })).toBeInTheDocument();
  expect(card.getByRole("button", { name: "Keep 4 days" })).toBeInTheDocument();
  expect(card.getByRole("button", { name: "Learn more about the 2-day program" })).toBeEnabled();
});

it("a full-body week says once that its sets sit under the range by design", async () => {
  openWeek({ "/api/week": [200, FULL_BODY] });
  expect(await screen.findByText(NOTE)).toBeInTheDocument();
  expect(
    screen.getAllByRole("listitem").filter((li) => li.textContent?.startsWith("Tiếp theo")),
  ).toHaveLength(1);
});

it("lets the days be 2 to 5, each with what a week of it is", () => {
  const picked: number[] = [];
  render(
    <ScheduleStep
      value={{ daysPerWeek: 4, minutesPerSession: 60, preferredTime: null }}
      onChange={(v) => picked.push(v.daysPerWeek)}
    />,
  );
  const days = within(screen.getByRole("group", { name: "Số buổi mỗi tuần" }));
  expect(days.getAllByRole("radio").map((r) => r.closest("label")?.textContent)).toEqual([
    "2 buổi: toàn thân mỗi buổi",
    "3 buổi: toàn thân mỗi buổi",
    "4 buổi: thân trên và thân dưới xen kẽ",
    "5 buổi: thân trên, thân dưới, đẩy, kéo, chân",
  ]);
  expect(days.getByRole("radio", { name: /^4 buổi/ })).toBeChecked();
  fireEvent.click(days.getByRole("radio", { name: /^2 buổi/ }));
  fireEvent.click(days.getByRole("radio", { name: /^3 buổi/ }));
  expect(picked).toEqual([2, 3]);
});

it("lists the programme's evidence card in the library, under Tập luyện", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  mockFetch({ "/api/me": [200, { user: OWNER }] });
  renderAt("/thu-vien?chuDe=tap-luyen");
  expect(await screen.findByText("Giáo án 2 hoặc 3 buổi mỗi tuần")).toBeInTheDocument();
});
