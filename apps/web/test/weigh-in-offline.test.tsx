import { addDays, localDate, type SyncOp, type TodayTargets, type WeighIn } from "@forge/engine";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { openUserDb } from "../src/data/db.ts";
import { flushOutbox } from "../src/data/outbox.ts";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { HIDE_NUMBERS_KEY } from "../src/lib/hideNumbers.ts";
import { dayShort } from "../src/lib/today.ts";
import { bodiesOf, mockFetch, renderAt } from "./utils.tsx";

// A weigh-in typed when the server cannot be reached: kept on the phone, shown as waiting, sent
// once by the outbox; an answer from the server (4xx, 5xx) is never queued.

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };
const today = localDate(new Date());
const yesterday = addDays(today, -1);
const ok = (day: string, kg: number): WeighIn => ({ day, kg, status: "ok" });

const TARGETS: TodayTargets = {
  day: today,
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
  lastWeighIn: ok(yesterday, 80.1),
  recentWeighIns: [ok(yesterday, 80.1)],
  trendKg: 80,
  rateKgPerWeek: null,
  intake: null,
  reasons: [],
};

type Reply = [number, unknown];
type Routes = Record<string, Reply | ((init?: RequestInit) => Reply)>;
const unreachable = (): Reply => {
  throw new TypeError("Failed to fetch");
};

/** Hôm nay for a returning user; every route not listed fails like a dropped connection. */
function openHome(routes: Routes = {}) {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: { sex: "male" } }],
    "/api/targets/today": [200, TARGETS],
    ...routes,
  });
  renderAt("/");
  return fetchMock;
}

const card = () => screen.findByRole("region", { name: "Cân nặng" });
async function openSheet() {
  fireEvent.click(within(await card()).getByRole("button", { name: /cân nặng hôm nay$/ }));
  return screen.getByRole("dialog", { name: /cân nặng hôm nay$/ });
}
const save = (sheet: HTMLElement) =>
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu cân nặng" }));
const type = (sheet: HTMLElement, value: string) =>
  fireEvent.change(within(sheet).getByLabelText("Cân nặng (kg)"), { target: { value } });
const queuedOps = async () => (await openUserDb("u1").outbox.toArray()).map((row) => row.op);
const weighOps = async () =>
  (await queuedOps()).filter(
    (op): op is Extract<SyncOp, { op: "weighin.log" }> => op.op === "weighin.log",
  );

const KEPT = "Đã giữ 80,2 kg trên máy này. Khi kết nối lại được, Forge sẽ tự gửi.";

it("keeps a weigh-in on the phone when the server cannot be reached, and sends it once", async () => {
  let online = false;
  let served = TARGETS;
  const fetchMock = openHome({
    "/api/targets/today": () => [200, served],
    "/api/sync": () =>
      online ? [200, { applied: 1, duplicates: 0, rejected: [] }] : unreachable(),
  });
  const sheet = await openSheet();
  fireEvent.click(within(sheet).getByRole("button", { name: "Tăng 0,1 kg" }));
  save(sheet);
  // Said plainly in the sheet, which stays open; nothing claims it failed.
  expect(await within(sheet).findByRole("status")).toHaveTextContent(KEPT);
  expect(within(sheet).queryByText(/Không lưu được/)).toBeNull();
  const [op] = await weighOps();
  expect(op).toMatchObject({ op: "weighin.log", kg: 80.2 });
  expect(localDate(new Date(op?.at ?? 0))).toBe(today);

  // The tile shows the number as waiting, and the checklist counts the morning weigh-in as done.
  fireEvent.click(within(sheet).getByRole("button", { name: "Đóng" }));
  const tile = await card();
  expect(within(tile).getByText("80,2")).toBeInTheDocument();
  expect(within(tile).getByText("Chờ kết nối để gửi")).toBeInTheDocument();
  const list = screen.getByRole("region", { name: "Việc cần làm" });
  expect(within(list).getByText("Cân sau khi dậy").closest("button")).toBeNull();
  // Opened again it says so again, on the number that waits.
  const again = await openSheet();
  expect(within(again).getByRole("status")).toHaveTextContent(KEPT);
  expect(within(again).getByLabelText("Cân nặng (kg)")).toHaveValue("80,2");
  fireEvent.click(within(again).getByRole("button", { name: "Đóng" }));

  // The connection is back: one sync, and the tile shows the server's answer, no longer waiting.
  online = true;
  served = { ...TARGETS, weighIn: ok(today, 80.2), lastWeighIn: ok(today, 80.2) };
  await flushOutbox();
  await waitFor(() => expect(within(tile).queryByText("Chờ kết nối để gửi")).toBeNull());
  expect(within(tile).getByText("Trung bình 80 kg")).toBeInTheDocument();
  expect(await queuedOps()).toEqual([]);
  expect(bodiesOf(fetchMock, "POST", "/api/sync").at(-1)).toEqual({ ops: [op] });
});

it("keeps one waiting weigh-in a day, and an online save takes its place", async () => {
  let online = false;
  openHome({
    "/api/weigh-ins": (init) =>
      online
        ? [200, { weighIn: ok(today, JSON.parse(String(init?.body)).kg), refKg: 80 }]
        : unreachable(),
  });
  const sheet = await openSheet();
  save(sheet);
  await within(sheet).findByRole("status");
  type(sheet, "79,8");
  save(sheet);
  await waitFor(async () => expect((await weighOps()).map((op) => op.kg)).toEqual([79.8]));
  expect(within(sheet).getByRole("status")).toHaveTextContent("Đã giữ 79,8 kg trên máy này.");

  online = true;
  type(sheet, "79,9");
  save(sheet);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(await weighOps()).toEqual([]);
});

it("never queues an answer from the server, nor a yes to the far-off question", async () => {
  let reply: () => Reply = () => [422, { error: "invalid" }];
  openHome({ "/api/weigh-ins": () => reply() });
  const sheet = await openSheet();
  save(sheet);
  expect(await within(sheet).findByRole("alert")).toHaveTextContent(
    "Không lưu được cân nặng. Thông tin chưa hợp lệ, kiểm tra lại rồi thử lại.",
  );
  reply = () => [500, { error: "http_error" }];
  save(sheet);
  await within(sheet).findByText("Không lưu được cân nặng. Máy chủ đang lỗi, thử lại sau.");
  // Left out by the server, then the connection drops before the yes: the yes is not queued.
  reply = () => [200, { weighIn: { day: today, kg: 70.5, status: "excluded" }, refKg: 80 }];
  type(sheet, "70,5");
  save(sheet);
  const yes = await within(sheet).findByRole("button", { name: "Đúng, lưu 70,5 kg" });
  reply = unreachable;
  fireEvent.click(yes);
  await within(sheet).findByText("Không lưu được cân nặng. Kiểm tra kết nối mạng rồi thử lại.");
  expect(within(sheet).queryByRole("status")).toBeNull();
  expect(await weighOps()).toEqual([]);
});

it("says so in the tile and the sheet when the server refuses a kept weigh-in", async () => {
  openHome({
    "/api/sync": (init) => {
      const { ops } = JSON.parse(String(init?.body)) as { ops: SyncOp[] };
      return [
        200,
        {
          applied: 0,
          duplicates: 0,
          rejected: ops.map((op) => ({ id: op.id, op: op.op, error: "invalid" })),
        },
      ];
    },
  });
  const sheet = await openSheet();
  save(sheet);
  // Queued, sent by the flush that follows, refused: it does not vanish.
  const refused = `Máy chủ không nhận 80,1 kg của ngày ${dayShort(today)} nên số đó chưa được tính. Hãy nhập lại số cân hôm nay. Nếu vẫn không được, xem lại ngày giờ trên điện thoại.`;
  expect(await within(sheet).findByText(refused)).toBeInTheDocument();
  expect(within(sheet).queryByRole("status")).toBeNull();
  const tile = await card();
  expect(within(tile).getByText(/Có lần cân chưa lưu được$/)).toBeInTheDocument();
  // The tile keeps the last number the server holds.
  expect(within(tile).getByText("80,1")).toBeInTheDocument();
  expect(await openUserDb("u1").deadLetter.count()).toBe(1);

  fireEvent.click(within(sheet).getByRole("button", { name: "Bỏ số đó" }));
  await waitFor(() => expect(within(sheet).queryByText(refused)).toBeNull());
  expect(within(tile).queryByText(/Có lần cân chưa lưu được$/)).toBeNull();
  expect(await openUserDb("u1").deadLetter.count()).toBe(0);
});

it("keeps the kept and the refused number out of sight under Ẩn số", async () => {
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  openHome();
  const sheet = await openSheet();
  type(sheet, "80,2");
  save(sheet);
  expect(await within(sheet).findByRole("status")).toHaveTextContent(
    "Đã giữ số cân hôm nay trên máy này. Khi kết nối lại được, Forge sẽ tự gửi.",
  );
  const tile = await card();
  await within(tile).findByText("Chờ kết nối để gửi");
  expect(tile.textContent).not.toMatch(/\d/);
});

it("still has the last weight to start from on a morning with no connection", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  // Yesterday's copy, with yesterday's own weigh-in; nothing answers today.
  localStorage.setItem(
    "forge.saved.u1.targets",
    JSON.stringify({ ...TARGETS, day: yesterday, weighIn: ok(yesterday, 80.1) }),
  );
  mockFetch({});
  renderAt("/");
  const tile = await card();
  expect(within(tile).getByText("80,1")).toBeInTheDocument();
  expect(within(tile).getByText(`${dayShort(yesterday)} · Trung bình 80 kg`)).toBeInTheDocument();
  // Yesterday's weigh-in is not today's: the sheet enters a new one, starting from it.
  fireEvent.click(within(tile).getByRole("button", { name: "Nhập cân nặng hôm nay" }));
  const sheet = screen.getByRole("dialog", { name: "Nhập cân nặng hôm nay" });
  expect(within(sheet).getByLabelText("Cân nặng (kg)")).toHaveValue("80,1");
  save(sheet);
  await within(sheet).findByRole("status");
  expect(within(tile).getByText("Chờ kết nối để gửi")).toBeInTheDocument();
});
