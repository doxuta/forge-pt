import type { TodayTargets, WeighIn } from "@forge/engine";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { HIDE_NUMBERS_KEY } from "../src/lib/hideNumbers.ts";
import { bodiesOf, mockFetch, pathOf, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };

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
  trendKg: 80,
  rateKgPerWeek: null,
  intake: null,
  reasons: [],
};

type Reply = [number, unknown];
const ok = (day: string, kg: number): WeighIn => ({ day, kg, status: "ok" });
/** A POST /api/weigh-ins reply for today. */
const saved = (kg: number, status: WeighIn["status"], extra: object = {}): Reply => [
  200,
  { weighIn: { day: "2026-11-02", kg, status }, refKg: 80, ...extra },
];

/** Hôm nay for a returning user, the weigh-in sheet opened from the weight card. */
async function openSheet(
  targets: TodayTargets,
  routes: Record<string, Reply | ((init?: RequestInit) => Reply)> = {},
) {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: { sex: "male" } }],
    "/api/targets/today": [200, targets],
    ...routes,
  });
  renderAt("/");
  const title = targets.weighIn ? "Sửa cân nặng hôm nay" : "Nhập cân nặng hôm nay";
  const card = await screen.findByRole("region", { name: "Cân nặng" });
  fireEvent.click(within(card).getByRole("button", { name: title }));
  const sheet = screen.getByRole("dialog", { name: title });
  const closed = () =>
    waitFor(() => expect(screen.queryByRole("dialog", { name: title })).not.toBeInTheDocument());
  return { fetchMock, sheet, closed };
}

function typeAndSave(sheet: HTMLElement, value: string) {
  fireEvent.change(within(sheet).getByLabelText("Cân nặng (kg)"), { target: { value } });
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu cân nặng" }));
}

/** Requests in the order sent, as "METHOD /path". */
const calls = (fetchMock: ReturnType<typeof mockFetch>, prefix: string) =>
  fetchMock.mock.calls
    .map(([input, init]) => `${init?.method ?? "GET"} ${pathOf(input)}`)
    .filter((c) => c.includes(prefix));

/** Konsta's filled button (iOS): the only one on the tint, white text on it. */
const filled = (b: HTMLElement) => b.className.split(/\s+/).includes("bg-primary");

it("puts weighing again first and filled, and a yes still confirms the number", async () => {
  const { fetchMock, sheet, closed } = await openSheet(
    { ...TARGETS, recentWeighIns: [ok("2026-11-01", 80.1)] },
    {
      "/api/weigh-ins": (init) => {
        const body = JSON.parse(String(init?.body)) as { kg: number; confirm?: boolean };
        return saved(body.kg, body.confirm ? "confirmed" : "excluded");
      },
    },
  );
  expect(within(sheet).getByRole("region", { name: "Lần cân 7 ngày qua" })).toBeInTheDocument();
  typeAndSave(sheet, "70,5");
  await within(sheet).findByText(/^70,5 kg khác khá xa/);
  expect(
    within(sheet).getByText("Ăn mặn hay giữ nước có thể làm cân buổi sáng tăng 1–2 kg."),
  ).toBeInTheDocument();
  const again = within(sheet).getByRole("button", { name: "Cân lại" });
  const yes = within(sheet).getByRole("button", { name: "Đúng, lưu 70,5 kg" });
  const leave = within(sheet).getByRole("button", { name: "Không tính lần này" });
  // Top to bottom: weigh again, yes, leave out; only the first is the filled one.
  expect(again.compareDocumentPosition(yes) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(yes.compareDocumentPosition(leave) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect([again, yes, leave].map(filled)).toEqual([true, false, false]);
  // The 7-day list waits while the question is open.
  expect(within(sheet).queryByRole("region", { name: "Lần cân 7 ngày qua" })).toBeNull();

  fireEvent.click(yes);
  await closed();
  expect(bodiesOf(fetchMock, "POST", "/api/weigh-ins")).toEqual([
    { kg: 70.5 },
    { kg: 70.5, confirm: true },
  ]);
});

it("closes on 'Không tính lần này' and leaves the number out, with no second request", async () => {
  const { fetchMock, sheet, closed } = await openSheet(TARGETS, {
    "/api/weigh-ins": saved(70.5, "excluded"),
  });
  typeAndSave(sheet, "70,5");
  fireEvent.click(await within(sheet).findByRole("button", { name: "Không tính lần này" }));
  await closed();
  expect(calls(fetchMock, "/api/weigh-ins")).toEqual(["POST /api/weigh-ins"]);
});

it("asks whether a jump was the typo, deletes it, then saves today's number again", async () => {
  let posts = 0;
  const { fetchMock, sheet, closed } = await openSheet(TARGETS, {
    "/api/weigh-ins": () =>
      ++posts === 1
        ? saved(79.7, "excluded", { suspect: { day: "2026-10-31", kg: 87.4 } })
        : saved(79.7, "ok"),
    "/api/weigh-ins/2026-10-31": [200, TARGETS],
  });
  typeAndSave(sheet, "79,7");
  expect(
    await within(sheet).findByText(
      "87,4 kg ngày 31/10 khác xa các lần cân trước và sau nó. Có phải bạn nhập nhầm?",
    ),
  ).toBeInTheDocument();
  const yes = within(sheet).getByRole("button", { name: "Đúng, xoá số ngày 31/10" });
  expect(filled(yes)).toBe(true);
  fireEvent.click(yes);
  await closed();
  expect(calls(fetchMock, "/api/weigh-ins")).toEqual([
    "POST /api/weigh-ins",
    "DELETE /api/weigh-ins/2026-10-31",
    "POST /api/weigh-ins",
  ]);
  expect(bodiesOf(fetchMock, "POST", "/api/weigh-ins")).toEqual([{ kg: 79.7 }, { kg: 79.7 }]);
});

it("goes on to save today's number when the jump was deleted already on another device", async () => {
  let posts = 0;
  const { fetchMock, sheet, closed } = await openSheet(TARGETS, {
    "/api/weigh-ins": () =>
      ++posts === 1
        ? saved(79.7, "excluded", { suspect: { day: "2026-10-31", kg: 87.4 } })
        : saved(79.7, "ok"),
    "/api/weigh-ins/2026-10-31": [404, { error: "not_found" }],
  });
  typeAndSave(sheet, "79,7");
  fireEvent.click(await within(sheet).findByRole("button", { name: "Đúng, xoá số ngày 31/10" }));
  await closed();
  expect(calls(fetchMock, "/api/weigh-ins")).toEqual([
    "POST /api/weigh-ins",
    "DELETE /api/weigh-ins/2026-10-31",
    "POST /api/weigh-ins",
  ]);
});

it("asks about the jump again when the weight card reopens today's left-out number", async () => {
  // Closed earlier on the question; "Chưa tính vào trung bình" opens the sheet on it again.
  const left: WeighIn = { day: "2026-11-02", kg: 79.7, status: "excluded" };
  const { fetchMock, sheet, closed } = await openSheet(
    {
      ...TARGETS,
      weighIn: left,
      lastWeighIn: left,
      recentWeighIns: [
        ok("2026-10-29", 80.1),
        ok("2026-10-30", 79.8),
        ok("2026-10-31", 79.9),
        { day: "2026-11-01", kg: 87.4, status: "confirmed" },
      ],
      trendKg: 87.4,
    },
    { "/api/weigh-ins/2026-11-01": [200, TARGETS], "/api/weigh-ins": saved(79.7, "ok") },
  );
  expect(
    within(sheet).getByText(
      "87,4 kg ngày 01/11 khác xa các lần cân trước và sau nó. Có phải bạn nhập nhầm?",
    ),
  ).toBeInTheDocument();
  fireEvent.click(within(sheet).getByRole("button", { name: "Đúng, xoá số ngày 01/11" }));
  await closed();
  expect(calls(fetchMock, "/api/weigh-ins")).toEqual([
    "DELETE /api/weigh-ins/2026-11-01",
    "POST /api/weigh-ins",
  ]);
  expect(bodiesOf(fetchMock, "POST", "/api/weigh-ins")).toEqual([{ kg: 79.7 }]);
});

it("goes on to the far-off question when the jump was right, numbers hidden under Ẩn số", async () => {
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  const { fetchMock, sheet } = await openSheet(TARGETS, {
    "/api/weigh-ins": saved(79.7, "excluded", { suspect: { day: "2026-10-31", kg: 87.4 } }),
  });
  typeAndSave(sheet, "79,7");
  const asked = await within(sheet).findByText(
    "Số ngày 31/10 khác xa các lần cân trước và sau nó. Có phải bạn nhập nhầm?",
  );
  expect(asked.textContent).not.toMatch(/87|79/);
  fireEvent.click(within(sheet).getByRole("button", { name: "Không, số đó đúng" }));
  expect(within(sheet).getByRole("button", { name: "Cân lại" })).toBeInTheDocument();
  expect(within(sheet).getByRole("button", { name: "Đúng, lưu số này" })).toBeInTheDocument();
  expect(calls(fetchMock, "DELETE")).toEqual([]);
});

it("lists the last 7 days' counted weigh-ins and deletes one after asking", async () => {
  const today = ok("2026-11-02", 79.6);
  const week = [ok("2026-10-26", 80.4), ok("2026-10-27", 80.2), ok("2026-11-01", 87.4), today];
  // The server's list: the delete answers without 01/11, and so does the refresh after it.
  let listed = week;
  const now = (): Reply => [
    200,
    { ...TARGETS, weighIn: today, lastWeighIn: today, recentWeighIns: listed },
  ];
  const { fetchMock, sheet } = await openSheet(
    { ...TARGETS, weighIn: today, lastWeighIn: today, recentWeighIns: week },
    {
      "/api/targets/today": now,
      "/api/weigh-ins/2026-11-01": () => {
        listed = week.toSpliced(2, 1);
        return now();
      },
    },
  );
  const list = within(sheet).getByRole("region", { name: "Lần cân 7 ngày qua" });
  // Newest first; 26/10 is 7 days back, past what can be deleted.
  const rows = () =>
    within(list)
      .getAllByRole("button", { name: /^Xoá lần cân ngày / })
      .map((b) => b.getAttribute("aria-label"));
  expect(rows()).toEqual([
    "Xoá lần cân ngày 02/11",
    "Xoá lần cân ngày 01/11",
    "Xoá lần cân ngày 27/10",
  ]);
  expect(within(list).getByText("Hôm nay")).toBeInTheDocument();
  expect(within(list).getByText("79,6 kg")).toBeInTheDocument();
  expect(within(list).getByText("87,4 kg")).toBeInTheDocument();

  // Asked first; Huỷ sends nothing.
  fireEvent.click(within(list).getByRole("button", { name: "Xoá lần cân ngày 01/11" }));
  expect(within(list).getByText("Xoá lần cân ngày 01/11?")).toBeInTheDocument();
  expect(within(list).getByRole("button", { name: "Huỷ" })).toHaveFocus();
  fireEvent.click(within(list).getByRole("button", { name: "Huỷ" }));
  expect(calls(fetchMock, "DELETE")).toEqual([]);

  fireEvent.click(within(list).getByRole("button", { name: "Xoá lần cân ngày 01/11" }));
  fireEvent.click(within(list).getByRole("button", { name: "Xoá lần cân" }));
  await waitFor(() => expect(rows()).toEqual(["Xoá lần cân ngày 02/11", "Xoá lần cân ngày 27/10"]));
  expect(calls(fetchMock, "DELETE")).toEqual(["DELETE /api/weigh-ins/2026-11-01"]);
  // The sheet stays open for today's number.
  expect(within(sheet).getByLabelText("Cân nặng (kg)")).toBeInTheDocument();
});

it("hides the listed weights under Ẩn số and says when a delete fails", async () => {
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  const { sheet } = await openSheet(
    { ...TARGETS, recentWeighIns: [ok("2026-11-01", 87.4)] },
    { "/api/weigh-ins/2026-11-01": [500, { error: "http_error" }] },
  );
  const list = within(sheet).getByRole("region", { name: "Lần cân 7 ngày qua" });
  expect(list.textContent).not.toContain("87");
  expect(list.textContent).toContain("••• kg");
  fireEvent.click(within(list).getByRole("button", { name: "Xoá lần cân ngày 01/11" }));
  fireEvent.click(within(list).getByRole("button", { name: "Xoá lần cân" }));
  expect(
    await within(sheet).findByText("Không xoá được lần cân. Máy chủ đang lỗi, thử lại sau."),
  ).toBeInTheDocument();
});

it("opens on the last counted weight, steps 0,1 kg and saves without typing", async () => {
  // Yesterday's left-out 70,5 is not a weight to start from; the counted 80,1 before it is.
  const { fetchMock, sheet, closed } = await openSheet(
    {
      ...TARGETS,
      lastWeighIn: { day: "2026-11-01", kg: 70.5, status: "excluded" },
      recentWeighIns: [ok("2026-10-30", 80.3), ok("2026-10-31", 80.1)],
    },
    { "/api/weigh-ins": saved(80.2, "ok") },
  );
  const field = within(sheet).getByLabelText("Cân nặng (kg)");
  expect(field).toHaveValue("80,1");
  // Prefilled, so the keyboard stays down: focus is on the sheet, not in the field.
  expect(field).not.toHaveFocus();
  fireEvent.click(within(sheet).getByRole("button", { name: "Giảm 0,1 kg" }));
  expect(field).toHaveValue("80");
  fireEvent.click(within(sheet).getByRole("button", { name: "Tăng 0,1 kg" }));
  fireEvent.click(within(sheet).getByRole("button", { name: "Tăng 0,1 kg" }));
  expect(field).toHaveValue("80,2");
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu cân nặng" }));
  await closed();
  expect(bodiesOf(fetchMock, "POST", "/api/weigh-ins")).toEqual([{ kg: 80.2 }]);
});

it("keeps the steps inside 30 to 250 kg and steps from a typed number too", async () => {
  const { sheet } = await openSheet({ ...TARGETS, recentWeighIns: [ok("2026-11-01", 249.9)] });
  const field = within(sheet).getByLabelText("Cân nặng (kg)");
  const more = within(sheet).getByRole("button", { name: "Tăng 0,1 kg" });
  const less = within(sheet).getByRole("button", { name: "Giảm 0,1 kg" });
  fireEvent.click(more);
  expect(field).toHaveValue("250");
  expect(more).toBeDisabled();
  fireEvent.change(field, { target: { value: "30" } });
  expect(less).toBeDisabled();
  // Both decimals of a typed weight survive a step.
  fireEvent.change(field, { target: { value: "60,45" } });
  fireEvent.click(more);
  expect(field).toHaveValue("60,55");
});

it("starts empty with no earlier weight, and under Ẩn số", async () => {
  const first = await openSheet(TARGETS);
  const field = within(first.sheet).getByLabelText("Cân nặng (kg)");
  expect(field).toHaveValue("");
  expect(field).toHaveAttribute("placeholder", "62,5");
  expect(field).toHaveFocus();
  // Nothing to step from until a weight is typed.
  expect(within(first.sheet).getByRole("button", { name: "Tăng 0,1 kg" })).toBeDisabled();
  fireEvent.change(field, { target: { value: "62" } });
  expect(within(first.sheet).getByRole("button", { name: "Tăng 0,1 kg" })).toBeEnabled();
  cleanup();

  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  const hidden = await openSheet({ ...TARGETS, recentWeighIns: [ok("2026-11-01", 80.1)] });
  expect(within(hidden.sheet).getByLabelText("Cân nặng (kg)")).toHaveValue("");
});

it("says the range as soon as the typed number is too big, a small one only after blur", async () => {
  const { sheet } = await openSheet(TARGETS);
  const field = within(sheet).getByLabelText("Cân nặng (kg)");
  const note = "Nhập cân nặng từ 30 đến 250 kg, ví dụ 62,5.";
  // "7" may be on its way to "72,5": quiet while typing.
  fireEvent.change(field, { target: { value: "7" } });
  expect(within(sheet).queryByText(note)).toBeNull();
  // "561" cannot become a weight by typing on.
  fireEvent.change(field, { target: { value: "561" } });
  expect(within(sheet).getByRole("alert")).toHaveTextContent(note);
  fireEvent.change(field, { target: { value: "56" } });
  expect(within(sheet).queryByText(note)).toBeNull();
  fireEvent.change(field, { target: { value: "7" } });
  fireEvent.blur(field);
  expect(within(sheet).getByRole("alert")).toHaveTextContent(note);
});
