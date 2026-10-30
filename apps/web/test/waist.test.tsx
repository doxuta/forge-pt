import type { ProgressView } from "@forge/engine";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { HIDE_NUMBERS_KEY } from "../src/lib/hideNumbers.ts";
import { bodiesOf, calledPaths, mockFetch, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };

const VIEW: ProgressView = {
  weighIns: [],
  trend: [],
  rateKgPerWeek: null,
  projection: null,
  projectionHeld: null,
  body: { bmi: 26.1, bmiBand: "obese", whtr: 0.49, waistCm: 86.5, waistDay: "2026-11-20" },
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
  level: "intermediate",
  goal: "lose",
  ratePctPerWeek: 0.5,
  reasons: [],
};

const body = (over: Partial<ProgressView["body"]>, waist = VIEW.waist): ProgressView => ({
  ...VIEW,
  body: { ...VIEW.body, ...over },
  waist,
});

beforeEach(() => {
  // 12:00 in Asia/Ho_Chi_Minh on 2026-12-10; timers stay real.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-10T05:00:00Z") });
});

function open(view: ProgressView, waistPost?: unknown, waistStatus = 200) {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: { sex: "male" } }],
    "/api/progress": [200, view],
    "/api/waist": [
      waistStatus,
      waistPost ?? { saved: true, waist: { day: "2026-12-10", cm: 86.5 } },
    ],
  });
  return { fetchMock, ...renderAt("/tien-do") };
}

const region = () => screen.findByRole("region", { name: "Chỉ số cơ thể" });
const dialog = () => screen.findByRole("dialog", { name: "Đo vòng eo" });
const type = (value: string) =>
  fireEvent.change(screen.getByLabelText("Vòng eo (cm)"), { target: { value } });

async function openSheet() {
  fireEvent.click(within(await region()).getByRole("button", { name: "Đo vòng eo" }));
  await dialog();
}

it("shows the newest waist with its day, the reminder and the trend", async () => {
  open(VIEW);
  const body1 = await region();
  expect(within(body1).getByText("Vòng eo 86,5 cm (đo ngày 20/11)")).toBeInTheDocument();
  expect(within(body1).getByText("Đã đến lúc đo lại vòng eo.")).toBeInTheDocument();
  const chart = within(body1).getByRole("img", { name: "Biểu đồ vòng eo" });
  expect(chart.querySelector("polyline")).not.toBeNull();
  expect(chart.innerHTML).not.toContain("NaN");
});

it("does not remind within 14 days and omits the chart for a single waist", async () => {
  open(body({ waistDay: "2026-12-01" }, [{ day: "2026-12-01", cm: 86.5 }]));
  const body1 = await region();
  await within(body1).findByText("Vòng eo 86,5 cm (đo ngày 01/12)");
  expect(within(body1).queryByText("Đã đến lúc đo lại vòng eo.")).not.toBeInTheDocument();
  expect(within(body1).queryByRole("img")).not.toBeInTheDocument();
});

it("labels a registration waist and reminds to measure", async () => {
  open(body({ waistCm: 88, waistDay: null }, []));
  const body1 = await region();
  expect(await within(body1).findByText("Vòng eo 88 cm (lúc bắt đầu)")).toBeInTheDocument();
  expect(within(body1).getByText("Đã đến lúc đo lại vòng eo.")).toBeInTheDocument();
  expect(within(body1).queryByRole("img")).not.toBeInTheDocument();
});

it("logs a waist written with a decimal comma and refreshes progress and targets", async () => {
  const { fetchMock, queryClient } = open(VIEW);
  queryClient.setQueryData(["targets", "today"], { targetKcal: 2360 });
  await openSheet();
  type("86,5");
  const progressBefore = calledPaths(fetchMock).filter((p) => p === "/api/progress").length;
  fireEvent.click(screen.getByRole("button", { name: "Lưu vòng eo" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Đo vòng eo" })).toBeNull());
  expect(bodiesOf(fetchMock, "POST", "/api/waist")).toEqual([{ cm: 86.5 }]);
  expect(queryClient.getQueryState(["targets", "today"])?.isInvalidated).toBe(true);
  await waitFor(() =>
    expect(calledPaths(fetchMock).filter((p) => p === "/api/progress").length).toBeGreaterThan(
      progressBefore,
    ),
  );
});

it("asks before saving a jump of more than 3 cm and sends confirm on yes", async () => {
  const jump = { saved: false, previous: { day: "2026-12-01", cm: 88 } };
  const { fetchMock } = open(VIEW, jump);
  await openSheet();
  type("84,5");
  fireEvent.click(screen.getByRole("button", { name: "Lưu vòng eo" }));
  const question = await screen.findByText(/Số này lệch hơn 3 cm/);
  expect(question.textContent).toBe(
    "Số này lệch hơn 3 cm so với lần đo ngày 01/12 (88 cm). Hãy đo lại theo hướng dẫn. Nếu đúng là số trên thước, hãy xác nhận.",
  );
  fireEvent.click(screen.getByRole("button", { name: "Đúng, lưu số này" }));
  await waitFor(() => expect(bodiesOf(fetchMock, "POST", "/api/waist")).toHaveLength(2));
  expect(bodiesOf(fetchMock, "POST", "/api/waist")[1]).toEqual({ cm: 84.5, confirm: true });
});

it("clears the field and the question on Đo lại, and names the registration number", async () => {
  open(VIEW, { saved: false, previous: { day: null, cm: 88 } });
  await openSheet();
  type("84,5");
  fireEvent.click(screen.getByRole("button", { name: "Lưu vòng eo" }));
  expect(await screen.findByText(/số đo lúc bắt đầu \(88 cm\)/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Đo lại" }));
  expect(screen.getByLabelText("Vòng eo (cm)")).toHaveValue("");
  expect(screen.queryByText(/Số này lệch hơn 3 cm/)).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Lưu vòng eo" })).toBeDisabled();
});

it("refuses 5 cm without calling the server", async () => {
  const { fetchMock } = open(VIEW);
  await openSheet();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  type("5");
  // UX-7: quiet while typing, shown on blur
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  fireEvent.blur(screen.getByLabelText("Vòng eo (cm)"));
  expect(screen.getByRole("alert")).toHaveTextContent("Nhập vòng eo từ 10 đến 300 cm, ví dụ 82,5.");
  fireEvent.click(screen.getByRole("button", { name: "Lưu vòng eo" }));
  expect(bodiesOf(fetchMock, "POST", "/api/waist")).toHaveLength(0);
});

it("says so when saving fails and keeps the sheet open", async () => {
  open(VIEW, { error: "internal" }, 500);
  await openSheet();
  type("86");
  fireEvent.click(screen.getByRole("button", { name: "Lưu vòng eo" }));
  expect(await screen.findByText(/^Không lưu được vòng eo\./)).toBeInTheDocument();
  expect(screen.getByRole("dialog", { name: "Đo vòng eo" })).toBeInTheDocument();
});

it("keeps the previous waist out of the jump question while numbers are hidden (UX-5)", async () => {
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  open(VIEW, { saved: false, previous: { day: null, cm: 88 } });
  await openSheet();
  type("84,5");
  fireEvent.click(screen.getByRole("button", { name: "Lưu vòng eo" }));
  const question = await screen.findByText(/Số này lệch hơn 3 cm/);
  expect(question.textContent).toBe(
    "Số này lệch hơn 3 cm so với số đo lúc bắt đầu. Hãy đo lại theo hướng dẫn. Nếu đúng là số trên thước, hãy xác nhận.",
  );
});

it("hides the waist numbers but keeps the button", async () => {
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  open(VIEW);
  const body1 = await region();
  expect(within(body1).getByText("Đã ẩn chỉ số cơ thể.")).toBeInTheDocument();
  expect(body1.textContent).not.toMatch(/\d/);
  expect(within(body1).queryByRole("img")).toBeNull();
  expect(within(body1).getByRole("button", { name: "Đo vòng eo" })).toBeInTheDocument();
});
