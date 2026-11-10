import { SITE_HOW_VI, SITE_SHORT_VI, SITE_VI } from "@forge/content";
import { addDays, type ProgressView, readGirths, SITES, type Site } from "@forge/engine";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import type { BodyView } from "../src/data/body.ts";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { HIDE_NUMBERS_KEY } from "../src/lib/hideNumbers.ts";
import { setLangForTest, t as tr } from "../src/lib/i18n.ts";
import { mockFetch, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };

const VIEW: ProgressView = {
  weighIns: [],
  trend: [],
  rateKgPerWeek: null,
  projection: null,
  projectionHeld: null,
  body: {
    bmi: 26.1,
    bmiBand: "obese",
    heightCm: 175,
    whtr: 0.49,
    waistCm: 86.5,
    waistDay: "2026-11-20",
  },
  waist: [
    { day: "2026-11-02", cm: 88 },
    { day: "2026-11-20", cm: 86.5 },
  ],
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

// Five weekly sessions up to 2026-12-01: the waist down 2,6 cm, the arm up 1,2, the hip in the
// tape's error, the calf measured once, the rest never.
const day = (week: number) => addDays("2026-11-03", 7 * week);
const series = Object.fromEntries(SITES.map((s) => [s, []])) as unknown as BodyView["series"];
series.waist = [88.6, 88.2, 87.4, 86.4, 85.6].map((cm, w) => ({ day: day(w), cm }));
series.arm = [33, 33, 33.4, 34, 34.2].map((cm, w) => ({ day: day(w), cm }));
series.hip = [95, 95.2, 95, 94.6, 94.4].map((cm, w) => ({ day: day(w), cm }));
series.calf = [{ day: day(4), cm: 37 }];
const body = (over: Partial<BodyView> = {}): BodyView => ({
  today: "2026-12-10",
  cadenceDays: 7,
  due: true,
  lastDay: day(4),
  series,
  readings: readGirths(series, "2026-12-10"),
  ...over,
});

beforeEach(() => {
  // 12:00 in Asia/Ho_Chi_Minh on 2026-12-10; timers stay real.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-10T05:00:00Z") });
});

function open(view = body()) {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: { sex: "male" } }],
    "/api/progress": [200, VIEW],
    "/api/body": [200, view],
  });
  return renderAt("/tien-do");
}

const girths = async () =>
  within((await screen.findByRole("region", { name: "Số đo" })) as HTMLElement);

it("lists every measured site with its latest value and its change over 4 weeks in words", async () => {
  open();
  const s = await girths();
  const row = async (name: string) => (await s.findByText(name)).closest(".row") as HTMLElement;
  expect((await row("Vòng 2 – eo")).textContent).toBe(
    "Vòng 2 – eoGiảm 2,6 cm so với 4 tuần trước85,6 cm",
  );
  expect((await row("Bắp tay (gồng)")).textContent).toContain("Tăng 1,1 cm so với 4 tuần trước");
  expect((await row("Vòng 3 – mông")).textContent).toContain(
    "Gần như giữ nguyên so với 4 tuần trước",
  );
  expect((await row("Bắp chân")).textContent).toContain("Mới đo, cần thêm vài tuần để so");
  // The seven sites never measured are one row that names them, not seven "Chưa đo" rows.
  expect(
    s.getByText("Chưa đo: ngực, vai, cẳng tay, cổ tay, cổ, đùi, cổ chân."),
  ).toBeInTheDocument();
  expect(s.queryByText("Chưa đo")).toBeNull();
  expect(s.getByText("Đến lịch đo số đo (mỗi tuần). Mất khoảng 5 phút.")).toBeInTheDocument();
});

it("is one sentence and the way to the measuring page while nothing is measured", async () => {
  const none = Object.fromEntries(SITES.map((site) => [site, []])) as unknown as BodyView["series"];
  const { router } = open(
    body({ series: none, readings: readGirths(none, "2026-12-10"), due: false, lastDay: null }),
  );
  const s = await girths();
  expect(
    await s.findByText("Chưa có số đo nào. Thước dây cho thấy lên cơ hay lên mỡ rõ hơn cái cân."),
  ).toBeInTheDocument();
  // No list of empty rows, and one action only.
  expect(s.queryByText(/Chưa đo/)).toBeNull();
  const actions = s.getAllByRole("button");
  expect(actions.map((b) => b.textContent)).toEqual(["Nhập số đo"]);
  fireEvent.click(actions[0] as HTMLElement);
  await waitFor(() => expect(router.state.location.pathname).toBe("/so-do"));
});

it("opens a site's history with the change in full", async () => {
  open();
  const s = await girths();
  fireEvent.click(await s.findByRole("button", { name: /^Vòng 2 – eo/ }));
  const sheet = await screen.findByRole("dialog", { name: "Vòng 2 – eo" });
  expect(within(sheet).getByText(/giảm 2,6 cm so với 4 tuần trước/)).toBeInTheDocument();
  const chart = within(sheet).getByRole("img", { name: "Biểu đồ Vòng 2 – eo" });
  expect(chart.querySelectorAll("circle")).toHaveLength(5);
  expect(chart.innerHTML).not.toContain("NaN");
  // The one style: round gridlines, a date under each session, touch for the number.
  expect(chart.querySelectorAll("line[stroke-dasharray]").length).toBeGreaterThanOrEqual(3);
  expect(chart.querySelectorAll("line:not([stroke-dasharray])").length).toBeGreaterThanOrEqual(3);
  chart.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 320, height: 178, right: 320, bottom: 178 }) as DOMRect;
  fireEvent.pointerDown(chart, { clientX: 320, buttons: 1 });
  expect(chart.querySelector("[data-readout] text")?.textContent).toMatch(
    /^\d\d\/\d\d · [\d,]+ cm$/,
  );
  fireEvent.click(within(sheet).getByRole("button", { name: "Đóng" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  // A site never measured opens nothing.
  expect(s.queryByRole("button", { name: /^Cổ chân/ })).toBeNull();
});

it("goes to the measuring page, and says nothing about the day when not due", async () => {
  const { router } = open(body({ due: false }));
  const s = await girths();
  await s.findByText("Vòng 2 – eo");
  expect(s.queryByText(/Đến lịch đo/)).toBeNull();
  fireEvent.click(s.getByRole("button", { name: "Nhập số đo" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/so-do"));
});

it("keeps every number out under Ẩn số, the chart too", async () => {
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  open(body({ due: false }));
  const s = await girths();
  await s.findByText("Vòng 2 – eo");
  // "4 tuần" is a duration and "Vòng 1" a name, not body numbers.
  const bare = (t: string | null | undefined) => t?.replaceAll(/4 tuần|Vòng \d/g, "");
  expect(bare((await screen.findByRole("region", { name: "Số đo" })).textContent)).not.toMatch(
    /\d/,
  );
  fireEvent.click(s.getByRole("button", { name: /^Vòng 2 – eo/ }));
  const sheet = await screen.findByRole("dialog", { name: "Vòng 2 – eo" });
  expect(within(sheet).queryByRole("img")).toBeNull();
  expect(bare(sheet.textContent)).not.toMatch(/\d/);
});

it("keeps the newest waist by the waist-to-height gauge", async () => {
  open();
  const region = await screen.findByRole("region", { name: "Chỉ số cơ thể" });
  expect(within(region).getByText("Vòng eo 86,5 cm (đo ngày 20/11)")).toBeInTheDocument();
  expect(within(region).queryByText(/Đã đến lúc đo lại/)).toBeNull();
});

/** A letter only Vietnamese spelling uses: none may be left in English. */
const VI_MARKS = /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;
/**
 * Text with the site names and how-to lines taken out: the content agent's catalog translates
 * those, everything else on the card and sheet is this screen's. Longest first, so "Cổ" never eats
 * the start of "Cổ chân".
 */
const ownWords = (text: string | null | undefined, sites: readonly Site[] = SITES) =>
  sites
    .flatMap((s) => [tr(SITE_VI[s]), tr(SITE_HOW_VI[s])])
    .sort((a, b) => b.length - a.length)
    .reduce((rest, words) => rest.replaceAll(words, ""), text ?? "");

it("speaks English on the measurements card and its sheet", async () => {
  setLangForTest("en");
  try {
    open();
    const region = (await screen.findByRole("region", { name: "Measurements" })) as HTMLElement;
    const s = within(region);
    expect(s.getByRole("button", { name: "Log measurements" })).toBeInTheDocument();
    expect(
      await s.findByText("Time to take your measurements (weekly). It takes about 5 minutes."),
    ).toBeInTheDocument();
    const waist = tr(SITE_VI.waist);
    const row = (await s.findByText(waist)).closest(".row") as HTMLElement;
    expect(row.textContent).toBe(`${waist}Down 2,6 cm from 4 weeks ago85,6 cm`);
    // The sites never measured, named in one row.
    const left = (["chest", "shoulder", "forearm", "wrist", "neck", "thigh", "ankle"] as const)
      .map((site) => tr(SITE_SHORT_VI[site]).toLowerCase())
      .join(", ");
    expect(left).toContain("shoulders");
    expect(await s.findByText(`Not measured: ${left}.`)).toBeInTheDocument();
    expect(ownWords(region.textContent)).not.toMatch(VI_MARKS);
    // The site's name comes from the content catalog; the sheet's own words are English.
    fireEvent.click(await s.findByRole("button", { name: /85,6 cm$/ }));
    const sheet = await screen.findByRole("dialog");
    expect(
      within(sheet).getByText(
        `${waist} 85,6 cm, down 2,6 cm from 4 weeks ago. That's more than the tape's margin of error (2,5 cm), so it's most likely a real change.`,
        { exact: false },
      ),
    ).toBeInTheDocument();
    expect(within(sheet).getByText("5 measurements")).toBeInTheDocument();
    expect(within(sheet).getByRole("img", { name: / chart$/ })).toBeInTheDocument();
    expect(ownWords(sheet.textContent, ["waist"])).not.toMatch(VI_MARKS);
  } finally {
    setLangForTest("vi");
  }
});
