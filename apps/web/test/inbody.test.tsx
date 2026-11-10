import type { InBodyAdvice, InBodyDraft, InBodyExtract, InBodyScan } from "@forge/engine";
import { onlineManager } from "@tanstack/react-query";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { sentences } from "../src/components/Reading.tsx";
import type { InBodyView } from "../src/data/inbody.ts";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { HIDE_NUMBERS_KEY } from "../src/lib/hideNumbers.ts";
import { setLangForTest } from "../src/lib/i18n.ts";
import { bodiesOf, mockFetch, pathOf, renderAt } from "./utils.tsx";

// The 3D body draws with WebGL, which jsdom lacks: a stand-in that shows what it was handed.
vi.mock("../src/components/inbody/Body3D.tsx", async () => {
  const { createElement } = await import("react");
  return {
    Body3D: (p: {
      mode: string;
      layer?: string;
      hidden: boolean;
      lean: unknown;
      fat: unknown;
      onPart?: (part: unknown) => void;
      detail?: import("react").ReactNode;
    }) =>
      createElement(
        "div",
        null,
        createElement("div", {
          "data-testid": "body-3d",
          // A tap on the stand-in is a tap on the pec; a double click lets go of it.
          onClick: () =>
            p.onPart?.({
              id: 7,
              code: "PM",
              vi: "Cơ ngực lớn",
              en: "Pectoralis major",
              group: "chest",
              kind: "muscle",
            }),
          onDoubleClick: () => p.onPart?.(null),
          "data-mode": p.mode,
          "data-layer": p.layer,
          "data-hidden": String(p.hidden),
          "data-parts": p.lean && p.fat ? "lean+fat" : "none",
        }),
        // What the card says about the find goes right under the figure.
        p.detail,
      ),
  };
});

// jsdom can neither decode a photo nor draw on a canvas; the real one has its own test below.
vi.mock("../src/data/inbody.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/data/inbody.ts")>()),
  downscalePhoto: async () => "data:image/jpeg;base64,QUJD",
}));

afterEach(() => setLangForTest("vi"));

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: true };

// The owner's sheet (InBody270, 3 Nov 2026 20:19). Its left column is the person's left.
const DRAFT: InBodyDraft = {
  measuredAt: "2026-11-03T20:19:00+07:00",
  device: "InBody270",
  weightKg: 56.1,
  smmKg: 28.5,
  pbf: 9.9,
  bodyFatKg: 5.6,
  totalBodyWaterL: 37.1,
  proteinKg: 10.1,
  mineralKg: 3.3,
  fatFreeKg: 50.5,
  bmrKcal: 1462,
  visceralLevel: 1,
  waistHip: 0.8,
  score: 71,
  smi: 7.4,
  lean: {
    rightArm: { kg: 2.63, pct: 98.4 },
    leftArm: { kg: 2.71, pct: 101.5 },
    trunk: { kg: 22.6, pct: 106.3 },
    rightLeg: { kg: 8.32, pct: 112.1 },
    leftLeg: { kg: 8.21, pct: 110.7 },
  },
  fat: {
    rightArm: { kg: 0.2, pct: 41.9 },
    leftArm: { kg: 0.2, pct: 35.7 },
    trunk: { kg: 1.9, pct: 46.5 },
    rightLeg: { kg: 1.1, pct: 67 },
    leftLeg: { kg: 1.1, pct: 66 },
  },
};
const PAST = { measuredAt: "2026-04-22T16:14:00+07:00", weightKg: 57, smmKg: 29.9, pbf: 7.2 };
const EXTRACT: InBodyExtract = {
  draft: DRAFT,
  // The strip's last point is this very scan.
  history: [PAST, { measuredAt: DRAFT.measuredAt, weightKg: 56.1, smmKg: 28.5, pbf: 9.9 }],
  unsure: ["visceralLevel"],
};
const SCAN: InBodyScan = { ...DRAFT, id: "s2" };
const OLD: InBodyScan = {
  id: "s1",
  ...PAST,
  device: null,
  bodyFatKg: null,
  totalBodyWaterL: null,
  proteinKg: null,
  mineralKg: null,
  fatFreeKg: null,
  bmrKcal: null,
  visceralLevel: null,
  waistHip: null,
  score: null,
  smi: null,
  lean: null,
  fat: null,
};
const ADVICE: InBodyAdvice = {
  headlineVi: "Cơ cân đối, mỡ thấp; nên dồn thêm cho tay.",
  headlineEn: "Balanced muscle and low fat; give your arms more work.",
  lines: [
    {
      area: "balance",
      tone: "good",
      titleVi: "Hai bên cân đối",
      titleEn: "Left and right match",
      bodyVi: "Tay và chân hai bên chênh nhau dưới 5 %.",
      bodyEn: "Each pair of limbs is within 5 % of each other.",
    },
    {
      area: "muscle",
      tone: "act",
      titleVi: "Tay ít cơ hơn chân",
      titleEn: "Arms trail the legs",
      bodyVi: "Nên thêm 2–4 hiệp mỗi tuần cho tay trước và tay sau.",
      bodyEn: "Add 2–4 weekly sets for biceps and triceps.",
    },
    {
      area: "trend",
      tone: "watch",
      titleVi: "Cơ xương giảm từ tháng 4",
      titleEn: "Skeletal muscle down since April",
      bodyVi: "Giảm 1,4 kg sau 6 tháng. Ăn đủ đạm và tập đều để giữ cơ.",
      bodyEn: "Down 1.4 kg in 6 months. Eat enough protein and train steadily to keep it.",
    },
  ],
  focus: ["biceps", "triceps", "side_delts"],
};
const EMPTY: InBodyView = { scans: [], advice: null };
const FULL: InBodyView = { scans: [SCAN, OLD], advice: ADVICE };
// A thin row for this very scan: its three numbers (and the machine), typed in while the AI was
// down. The API fills in a strip-only row itself; this one it refuses with a 409.
const STUB: InBodyScan = {
  ...OLD,
  id: "s9",
  measuredAt: DRAFT.measuredAt,
  device: "InBody270",
  weightKg: 56.1,
  smmKg: 28.5,
  pbf: 9.9,
};

type Reply = [status: number, body: unknown];
/** A reply, or one worked out per call (a throw is a dropped connection). */
type Answer<T> = T | (() => T);
const answer = <T,>(a: Answer<T>): T => (typeof a === "function" ? (a as () => T)() : a);

function open(
  o: {
    view?: Answer<InBodyView>;
    extract?: Reply;
    save?: Answer<Reply>;
    past?: Answer<Reply>;
    del?: Answer<Reply>;
    user?: typeof OWNER;
    path?: string;
    week?: Reply;
  } = {},
) {
  const user = o.user ?? OWNER;
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(user));
  localStorage.setItem("forge.hasProfile.u1", "1");
  const fetchMock = mockFetch({
    "/api/me": [200, { user }],
    "/api/inbody": (init) =>
      init?.method === "POST"
        ? answer(o.save ?? [201, { scan: SCAN }])
        : [200, answer(o.view ?? EMPTY)],
    "/api/inbody/extract": o.extract ?? [200, EXTRACT],
    "/api/inbody/history": () => answer(o.past ?? [201, { added: 1 }]),
    "/api/inbody/s1": () => answer(o.del ?? [204, null]),
    "/api/inbody/s9": [204, null],
    "/api/week": o.week ?? [409, { error: "no_program" }],
  });
  return { fetchMock, ...renderAt(o.path ?? "/inbody") };
}

const VIETNAMESE = /[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹđ]/iu;
const type = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });

async function openSheet(button = "Thêm kết quả đầu tiên", name = "Thêm kết quả InBody") {
  fireEvent.click(await screen.findByRole("button", { name: button }));
  return screen.findByRole("dialog", { name });
}

function pickPhoto(sheet: HTMLElement, label = "Ảnh tờ kết quả InBody") {
  const photo = new File(["x"], "inbody.jpg", { type: "image/jpeg" });
  fireEvent.change(within(sheet).getByLabelText(label), {
    target: { files: [photo] },
  });
}

/** The add sheet after the owner's photo was read: its form, waiting to be checked. */
async function readOwnersSheet(button?: string) {
  const sheet = await openSheet(button);
  pickPhoto(sheet);
  await within(sheet).findByRole("textbox", { name: "Cân nặng (kg)" });
  return { sheet, field: (name: string) => within(sheet).getByRole("textbox", { name }) };
}

it("says what InBody is in one line and opens the add sheet from the empty screen", async () => {
  open();
  expect(await screen.findByRole("heading", { level: 1, name: "InBody" })).toBeInTheDocument();
  expect(
    await screen.findByText(
      "InBody là máy đo lượng cơ, mỡ và nước trong cơ thể, cho từng tay, chân và thân.",
    ),
  ).toBeInTheDocument();
  // The empty screen has a job: what a first result opens here, three lines, and one action.
  expect(screen.getByText("Chưa có kết quả InBody")).toBeInTheDocument();
  const unlocks = screen.getByRole("list", { name: "Một kết quả cho bạn thấy" });
  expect(within(unlocks).getAllByRole("listitem")).toHaveLength(3);
  const sheet = await openSheet();
  expect(within(sheet).getByRole("button", { name: "Chụp hoặc chọn ảnh" })).toBeEnabled();
  expect(within(sheet).getByRole("button", { name: "Nhập tay" })).toBeEnabled();
  expect(within(sheet).getByLabelText("Ảnh tờ kết quả InBody")).toHaveAttribute(
    "accept",
    "image/*",
  );
});

it("reads the photo into a form of every number, the unsure ones first", async () => {
  const { fetchMock } = open();
  const { sheet, field } = await readOwnersSheet();
  expect(bodiesOf(fetchMock, "POST", "/api/inbody/extract")).toEqual([
    { image: "data:image/jpeg;base64,QUJD" },
  ]);
  const unsure = within(sheet).getByRole("region", {
    name: "Xem lại trước: Forge chưa chắc các số này",
  });
  expect(within(unsure).getByRole("textbox", { name: "Mức mỡ nội tạng" })).toHaveValue("1");
  // Its group comes before every other number in the form.
  expect(within(sheet).getAllByRole("textbox")[0]).toHaveAccessibleName("Mức mỡ nội tạng");
  expect(within(sheet).getByLabelText("Ngày giờ đo")).toHaveValue("2026-11-03T20:19");
  expect(field("Máy đo")).toHaveValue("InBody270");
  expect(field("Cân nặng (kg)")).toHaveValue("56,1");
  expect(field("Cơ xương (kg)")).toHaveValue("28,5");
  expect(field("Tỉ lệ mỡ (%)")).toHaveValue("9,9");
  expect(field("Mỡ cơ thể (kg)")).toHaveValue("5,6");
  // No thousands dot in a field: "1.462" would read back as 1,462 kcal.
  expect(field("Calo lúc nghỉ (kcal)")).toHaveValue("1462");
  expect(field("Tỉ lệ eo/hông")).toHaveValue("0,8");
  expect(field("Khoáng chất (kg)")).toHaveValue("3,3");
  // The person's own left and right, as the sheet's columns: never swapped.
  expect(field("Cơ: Tay trái (kg)")).toHaveValue("2,71");
  expect(field("Cơ: Tay trái (%)")).toHaveValue("101,5");
  expect(field("Cơ: Tay phải (kg)")).toHaveValue("2,63");
  expect(field("Cơ: Tay phải (%)")).toHaveValue("98,4");
  expect(field("Mỡ: Chân trái (%)")).toHaveValue("66");
  expect(field("Mỡ: Chân phải (%)")).toHaveValue("67");
  // The strip's last point is this scan: only the older one is offered, and kept by default.
  const past = within(sheet).getByRole("region", { name: "Các lần đo trước trên tờ này" });
  expect(within(past).getByText("22/04/2026 · 16:14")).toBeInTheDocument();
  expect(within(past).getByText("57 kg · cơ 29,9 kg · mỡ 7,2 %")).toBeInTheDocument();
  expect(within(past).queryByText("03/11/2026 · 20:19")).toBeNull();
  expect(within(past).getByRole("checkbox", { name: "Lưu cả 1 lần đo trước" })).toBeChecked();
});

it("moves a doubted part first and leaves doubted older scans off", async () => {
  open({ extract: [200, { ...EXTRACT, unsure: ["lean.leftArm", "history"] }] });
  const { sheet } = await readOwnersSheet();
  const unsure = within(sheet).getByRole("region", {
    name: "Xem lại trước: Forge chưa chắc các số này",
  });
  expect(within(unsure).getByRole("textbox", { name: "Cơ: Tay trái (kg)" })).toHaveValue("2,71");
  expect(within(unsure).getByRole("textbox", { name: "Cơ: Tay trái (%)" })).toHaveValue("101,5");
  const past = within(sheet).getByRole("region", { name: "Các lần đo trước trên tờ này" });
  expect(within(past).getByRole("checkbox", { name: "Lưu cả 1 lần đo trước" })).not.toBeChecked();
  expect(past).toHaveTextContent("Forge chưa chắc các số này. Chỉ lưu khi đã so với tờ kết quả.");
});

it("saves the scan as checked, then the older scan from its strip", async () => {
  const { fetchMock } = open();
  const { sheet, field } = await readOwnersSheet();
  type(field("Cân nặng (kg)"), "56.2");
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu lần đo" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog", { name: "Thêm kết quả InBody" })).toBeNull(),
  );
  expect(bodiesOf(fetchMock, "POST", "/api/inbody")).toEqual([{ ...DRAFT, weightKg: 56.2 }]);
  expect(bodiesOf(fetchMock, "POST", "/api/inbody/history")).toEqual([{ entries: [PAST] }]);
});

it("sends an edited time in the sheet's own clock, and leaves the older scans when asked", async () => {
  const { fetchMock } = open();
  const { sheet } = await readOwnersSheet();
  type(within(sheet).getByLabelText("Ngày giờ đo"), "2026-11-03T20:29");
  fireEvent.click(within(sheet).getByRole("checkbox", { name: "Lưu cả 1 lần đo trước" }));
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu" }));
  await waitFor(() => expect(bodiesOf(fetchMock, "POST", "/api/inbody")).toHaveLength(1));
  expect(bodiesOf(fetchMock, "POST", "/api/inbody")[0].measuredAt).toBe(
    "2026-11-03T20:29:00+07:00",
  );
  expect(bodiesOf(fetchMock, "POST", "/api/inbody/history")).toEqual([]);
});

it("sends the sheet's time exactly as read unless it is changed", async () => {
  const at = "2026-11-03T13:19:37Z";
  const { fetchMock } = open({
    extract: [200, { ...EXTRACT, draft: { ...DRAFT, measuredAt: at }, history: [] }],
  });
  const { sheet } = await readOwnersSheet();
  // Shown in the sheet's own (Vietnam) clock, sent untouched to the second.
  expect(within(sheet).getByLabelText("Ngày giờ đo")).toHaveValue("2026-11-03T20:19");
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu" }));
  await waitFor(() => expect(bodiesOf(fetchMock, "POST", "/api/inbody")).toHaveLength(1));
  expect(bodiesOf(fetchMock, "POST", "/api/inbody")[0].measuredAt).toBe(at);
});

it("saves a sheet whose clock runs a few minutes fast, as the API allows a day", async () => {
  const ahead = new Date(Date.now() + 5 * 60_000).toISOString();
  // A datetime-local value in the sheet's (Vietnam, +7) clock.
  const vnInput = (ms: number) => new Date(ms + 7 * 3_600_000).toISOString().slice(0, 16);
  const { fetchMock } = open({
    extract: [200, { ...EXTRACT, draft: { ...DRAFT, measuredAt: ahead }, history: [] }],
  });
  const { sheet } = await readOwnersSheet();
  const date = within(sheet).getByLabelText("Ngày giờ đo");
  expect(date).not.toHaveAttribute("max");
  // Two days ahead is a misread date, as for the API.
  type(date, vnInput(Date.now() + 2 * 86_400_000));
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu" }));
  expect(within(sheet).getByText("Kiểm tra lại ngày giờ đo.")).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "POST", "/api/inbody")).toEqual([]);

  type(date, vnInput(Date.parse(ahead)));
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu" }));
  await waitFor(() => expect(bodiesOf(fetchMock, "POST", "/api/inbody")).toHaveLength(1));
  expect(bodiesOf(fetchMock, "POST", "/api/inbody")[0].measuredAt).toBe(ahead);
});

it("takes a scan the server already holds as this sheet as saved, then saves the older ones", async () => {
  // The sheet read again to keep the older scans of its strip: this scan is stored already.
  const { fetchMock } = open({ view: FULL, save: [409, { error: "duplicate" }] });
  const { sheet } = await readOwnersSheet("Thêm kết quả InBody");
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog", { name: "Thêm kết quả InBody" })).toBeNull(),
  );
  expect(bodiesOf(fetchMock, "POST", "/api/inbody")).toHaveLength(1);
  expect(bodiesOf(fetchMock, "POST", "/api/inbody/history")).toEqual([{ entries: [PAST] }]);
});

it("does not ask for another time when the first tap got through but its answer did not", async () => {
  let posts = 0;
  const { fetchMock } = open({
    view: () => (posts > 0 ? { scans: [SCAN], advice: null } : EMPTY),
    save: () => {
      // Stored, then the connection dropped before the answer came back.
      if (++posts === 1) throw new TypeError("Failed to fetch");
      return [409, { error: "duplicate" }];
    },
  });
  const { sheet } = await readOwnersSheet();
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu" }));
  expect(await within(sheet).findByRole("alert")).toHaveTextContent(
    "Chưa lưu được lần đo. Kiểm tra kết nối mạng rồi thử lại.",
  );
  expect(bodiesOf(fetchMock, "POST", "/api/inbody/history")).toEqual([]);
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog", { name: "Thêm kết quả InBody" })).toBeNull(),
  );
  expect(bodiesOf(fetchMock, "POST", "/api/inbody")).toHaveLength(2);
  expect(bodiesOf(fetchMock, "POST", "/api/inbody/history")).toEqual([{ entries: [PAST] }]);
});

it("offers the full sheet in place of a scan stored with only its three numbers", async () => {
  let posts = 0;
  const { fetchMock } = open({
    view: { scans: [STUB], advice: null },
    save: () => (++posts === 1 ? [409, { error: "duplicate" }] : [201, { scan: SCAN }]),
  });
  const { sheet } = await readOwnersSheet("Thêm kết quả InBody");
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu" }));
  expect(await within(sheet).findByRole("alert")).toHaveTextContent(
    "Forge đã có lần đo lúc 03/11/2026 · 20:19, nhưng chỉ có cân nặng, cơ xương và tỉ lệ mỡ.",
  );
  const calls = () =>
    fetchMock.mock.calls.map(([input, init]) => `${init?.method} ${pathOf(input)}`);
  expect(calls()).not.toContain("DELETE /api/inbody/s9");
  expect(bodiesOf(fetchMock, "POST", "/api/inbody/history")).toEqual([]);

  fireEvent.click(within(sheet).getByRole("button", { name: "Thay lần đo cũ bằng tờ này" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog", { name: "Thêm kết quả InBody" })).toBeNull(),
  );
  // The stub goes first, then the sheet is saved in its place, then the older scan.
  const sent = calls().filter((c) => !c.startsWith("undefined"));
  expect(sent.slice(sent.indexOf("DELETE /api/inbody/s9"))).toEqual([
    "DELETE /api/inbody/s9",
    "POST /api/inbody",
    "POST /api/inbody/history",
  ]);
  expect(bodiesOf(fetchMock, "POST", "/api/inbody")).toEqual([DRAFT, DRAFT]);
  expect(bodiesOf(fetchMock, "POST", "/api/inbody/history")).toEqual([{ entries: [PAST] }]);
});

it("keeps the sheet open when another scan holds that time, and sends nothing more", async () => {
  const { fetchMock } = open({
    view: { scans: [{ ...SCAN, weightKg: 60.4 }], advice: null },
    save: [409, { error: "duplicate" }],
  });
  const { sheet } = await readOwnersSheet("Thêm kết quả InBody");
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu" }));
  expect(await within(sheet).findByRole("alert")).toHaveTextContent(
    "Forge đã có lần đo lúc 03/11/2026 · 20:19. Nếu đây là lần đo khác, sửa lại ngày giờ.",
  );
  expect(within(sheet).queryByRole("button", { name: "Thay lần đo cũ bằng tờ này" })).toBeNull();
  expect(bodiesOf(fetchMock, "POST", "/api/inbody/history")).toEqual([]);
});

it("shows that the photo is being read while the AI works", async () => {
  const fetchMock = open().fetchMock;
  // The reading never answers here, so the sheet stays on its progress.
  vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) =>
    pathOf(input) === "/api/inbody/extract" ? new Promise(() => {}) : fetchMock(input, init),
  );
  const sheet = await openSheet();
  pickPhoto(sheet);
  expect(await within(sheet).findByRole("status")).toHaveTextContent(
    "Đang đọc tờ kết quả…Thường mất 10–30 giây.",
  );
  expect(within(sheet).queryByRole("button", { name: "Chụp hoặc chọn ảnh" })).toBeNull();
});

it("keeps a saved scan when only the older ones failed, and retries just those", async () => {
  let pastCalls = 0;
  const { fetchMock } = open({
    past: () => (++pastCalls === 1 ? [500, { error: "boom" }] : [201, { added: 1 }]),
  });
  const { sheet } = await readOwnersSheet();
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu" }));
  expect(await within(sheet).findByRole("alert")).toHaveTextContent(
    "Đã lưu lần đo này, nhưng chưa lưu được các lần đo trước.",
  );
  // The scan is stored: an edit now would be dropped, so its fields no longer take one.
  expect(within(sheet).getByRole("textbox", { name: "Cân nặng (kg)" })).toHaveAttribute("readonly");
  expect(within(sheet).getByRole("textbox", { name: "Cơ: Tay trái (kg)" })).toHaveAttribute(
    "readonly",
  );
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu" }));
  await waitFor(() =>
    expect(screen.queryByRole("dialog", { name: "Thêm kết quả InBody" })).toBeNull(),
  );
  expect(bodiesOf(fetchMock, "POST", "/api/inbody")).toHaveLength(1);
  expect(bodiesOf(fetchMock, "POST", "/api/inbody/history")).toHaveLength(2);
});

it("says plainly when the photo is not a sheet it can read", async () => {
  open({ extract: [422, { error: "invalid", message: "Không phải tờ InBody." }] });
  const sheet = await openSheet();
  pickPhoto(sheet);
  expect(await within(sheet).findByRole("alert")).toHaveTextContent(
    "Forge không đọc được tờ kết quả trong ảnh này. Chụp lại thẳng, đủ sáng, rõ cả tờ, hoặc nhập tay.",
  );
  expect(within(sheet).getByRole("button", { name: "Chụp hoặc chọn ảnh" })).toBeEnabled();
});

it("offers typing the numbers in when the AI is off, and checks them before saving", async () => {
  const { fetchMock } = open({ extract: [503, { error: "ai_unavailable", message: "AI tắt." }] });
  const sheet = await openSheet();
  pickPhoto(sheet);
  expect(await within(sheet).findByRole("alert")).toHaveTextContent(
    "Forge chưa đọc ảnh được lúc này. Bạn vẫn nhập tay được các số trên tờ.",
  );
  fireEvent.click(within(sheet).getByRole("button", { name: "Nhập tay" }));
  const field = (name: string) => within(sheet).getByRole("textbox", { name });
  expect(field("Cân nặng (kg)")).toHaveValue("");
  type(field("Cân nặng (kg)"), "56,1");
  // Half a block of parts is a misread: all five or none.
  type(field("Cơ: Tay trái (kg)"), "2,71");
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu" }));
  expect(within(sheet).getByRole("alert")).toHaveTextContent("Kiểm tra lại các ô có ghi chú.");
  expect(field("Cơ xương (kg)")).toHaveAttribute("aria-invalid", "true");
  expect(within(sheet).getByText("Điền đủ cả 5 vùng, hoặc để trống cả nhóm.")).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "POST", "/api/inbody")).toEqual([]);

  type(field("Cơ: Tay trái (kg)"), "");
  // Muscle of the whole weight cannot be one body, as the API refuses it: noted, not sent.
  type(field("Cơ xương (kg)"), "56");
  type(field("Tỉ lệ mỡ (%)"), "9,9");
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu" }));
  expect(field("Cơ xương (kg)")).toHaveAttribute("aria-invalid", "true");
  expect(bodiesOf(fetchMock, "POST", "/api/inbody")).toEqual([]);
  type(field("Cơ xương (kg)"), "28.5");
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu" }));
  await waitFor(() => expect(bodiesOf(fetchMock, "POST", "/api/inbody")).toHaveLength(1));
  const [sent] = bodiesOf(fetchMock, "POST", "/api/inbody");
  expect(sent).toMatchObject({
    device: null,
    weightKg: 56.1,
    smmKg: 28.5,
    pbf: 9.9,
    bmrKcal: null,
    lean: null,
    fat: null,
  });
  expect(sent.measuredAt).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:00\+07:00$/);
});

it("offers only typing the numbers in when AI is off for the account", async () => {
  const { fetchMock } = open({ user: { ...OWNER, aiEnabled: false } });
  const sheet = await openSheet();
  const photo = within(sheet).getByRole("button", { name: "Chụp hoặc chọn ảnh" });
  expect(photo).toBeDisabled();
  // No file field to pick from, so no photo goes up only to be refused.
  expect(within(sheet).queryByLabelText("Ảnh tờ kết quả InBody")).toBeNull();
  expect(sheet).toHaveTextContent(
    "AI đang tắt cho tài khoản này. Bạn vẫn nhập tay được các số trên tờ.",
  );
  fireEvent.click(photo);
  fireEvent.click(within(sheet).getByRole("button", { name: "Nhập tay" }));
  expect(within(sheet).getByRole("textbox", { name: "Cân nặng (kg)" })).toHaveValue("");
  expect(bodiesOf(fetchMock, "POST", "/api/inbody/extract")).toEqual([]);
});

it("keeps the numbers read from a photo behind one button under Ẩn số", async () => {
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  const { fetchMock } = open();
  const sheet = await openSheet();
  pickPhoto(sheet);
  const show = await within(sheet).findByRole("button", { name: "Hiện số để kiểm tra" });
  expect(sheet).toHaveTextContent("Các số đang ẩn. Hiện số để so với tờ kết quả.");
  expect(within(sheet).queryByRole("textbox")).toBeNull();
  expect(within(sheet).queryByDisplayValue("56,1")).toBeNull();
  // Nothing read by the AI is saved unseen.
  expect(within(sheet).queryByRole("button", { name: "Lưu" })).toBeNull();
  expect(within(sheet).queryByRole("button", { name: "Lưu lần đo" })).toBeNull();
  // The older scans keep their dates, not their numbers.
  const past = () => within(sheet).getByRole("region", { name: "Các lần đo trước trên tờ này" });
  expect(within(past()).getByText("••• kg · cơ ••• kg · mỡ ••• %")).toBeInTheDocument();
  expect(sheet).not.toHaveTextContent("57 kg · cơ 29,9 kg");

  fireEvent.click(show);
  expect(localStorage.getItem(HIDE_NUMBERS_KEY)).toBeNull();
  expect(within(sheet).getByRole("textbox", { name: "Cân nặng (kg)" })).toHaveValue("56,1");
  expect(within(past()).getByText("57 kg · cơ 29,9 kg · mỡ 7,2 %")).toBeInTheDocument();
  // The button is gone: the focus moves to what the form asks.
  await waitFor(() =>
    expect(document.activeElement).toHaveTextContent("So từng số với tờ kết quả"),
  );
  expect(bodiesOf(fetchMock, "POST", "/api/inbody")).toEqual([]);
});

it("says the photo needs the network when offline", async () => {
  onlineManager.setOnline(false);
  open();
  expect(await screen.findByText("Cần mạng để xem kết quả InBody.")).toBeInTheDocument();
  const sheet = await openSheet("Thêm kết quả InBody");
  expect(within(sheet).getByText("Cần mạng để đọc ảnh và lưu kết quả.")).toBeInTheDocument();
  expect(within(sheet).getByRole("button", { name: "Chụp hoặc chọn ảnh" })).toBeDisabled();
});

it("shows the latest scan, the reading with its training focus, and each part", async () => {
  open({ view: FULL });
  const latest = await screen.findByRole("region", { name: "Lần đo mới nhất" });
  expect(within(latest).getByText("03/11/2026 · 20:19 · InBody270")).toBeInTheDocument();
  // Three big figures in the body colour (the three every scan has); the sheet's other numbers
  // are rows in the label colour, so the card has a hierarchy.
  for (const figure of ["56,1", "28,5", "9,9"])
    expect(within(latest).getByText(figure)).toHaveClass("text-body-text", "t-metric");
  for (const row of ["5,6 kg", "1.462 kcal", "71"]) {
    expect(within(latest).getByText(row)).toHaveClass("text-text");
    expect(within(latest).getByText(row)).not.toHaveClass("text-body-text");
  }
  expect(latest.querySelectorAll(".t-metric")).toHaveLength(3);

  const advice = screen.getByRole("region", { name: "Đánh giá" });
  expect(within(advice).getByText(ADVICE.headlineVi)).toBeInTheDocument();
  // Each line is short on the screen: its title and first sentence. The sentences after it open in
  // a sheet from "Xem cách tính"; a line of one sentence has nothing to open.
  for (const line of ADVICE.lines) {
    expect(within(advice).getByText(line.titleVi)).toBeInTheDocument();
    const [lead = "", ...rest] = sentences(line.bodyVi);
    expect(within(advice).getByText(lead)).toBeInTheDocument();
    const how = within(advice).queryByRole("button", { name: `Xem cách tính: ${line.titleVi}` });
    if (rest.length === 0) {
      expect(how).toBeNull();
      continue;
    }
    for (const more of rest) expect(within(advice).queryByText(more)).toBeNull();
    fireEvent.click(how as HTMLElement);
    const sheet = await screen.findByRole("dialog", { name: line.titleVi });
    for (const each of [lead, ...rest]) expect(within(sheet).getByText(each)).toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole("button", { name: "Đóng" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: line.titleVi })).toBeNull());
  }
  expect(ADVICE.lines.some((l) => sentences(l.bodyVi).length > 1)).toBe(true);
  // The focus line is the analysis's priorities (inbody-advice.test.tsx), never the scan's list.
  expect(within(advice).queryByText(/vai giữa/)).toBeNull();
  expect(within(advice).getByRole("link", { name: "Xem phân tích đầy đủ" })).toBeInTheDocument();
  expect(advice).toHaveTextContent("tỉ lệ mỡ có thể lệch 3–5 điểm");

  const parts = screen.getByRole("region", { name: "Từng vùng" });
  const part = (name: string) => within(parts).getByRole("rowheader", { name }).closest("tr");
  expect(part("Tay trái")).toHaveTextContent("Tay trái2,71 kg101,5% · chuẩn0,2 kg35,7%");
  expect(part("Tay phải")).toHaveTextContent("Tay phải2,63 kg98,4% · chuẩn0,2 kg41,9%");
  expect(part("Chân phải")).toHaveTextContent("8,32 kg112,1% · trên chuẩn1,1 kg67%");

  // The 3D body's own checks are in the next tests.

  const history = screen.getByRole("region", { name: "Lịch sử" });
  expect(within(history).getByRole("img", { name: "Cân nặng: từ 57 tới 56,1 kg" })).toBeVisible();
  expect(within(history).getByRole("img", { name: "Tỉ lệ mỡ: từ 7,2 tới 9,9 %" })).toBeVisible();
});

it("shows two scans as two plain numbers a figure, never a chart of one segment", async () => {
  open({ view: FULL });
  const history = await screen.findByRole("region", { name: "Lịch sử" });
  const rows = [
    ["Cân nặng: từ 57 tới 56,1 kg", "22/0457→03/1156,1 kg-0,9 kg"],
    ["Cơ xương: từ 29,9 tới 28,5 kg", "22/0429,9→03/1128,5 kg-1,4 kg"],
    ["Tỉ lệ mỡ: từ 7,2 tới 9,9 %", "22/047,2→03/119,9 %+2,7 điểm"],
  ] as const;
  for (const [name, text] of rows) {
    const pair = within(history).getByRole("img", { name });
    expect(pair).toHaveAttribute("data-two-points");
    expect(pair.textContent).toBe(text);
  }
  expect(history.querySelector("svg[role=img]")).toBeNull();
});

it("draws each history row as the real chart from three scans on: gridlines, dates, touch", async () => {
  // A third, older scan: the fewest a line is drawn for.
  const first: InBodyScan = {
    ...OLD,
    id: "s0",
    measuredAt: "2026-01-10T09:00:00+07:00",
    weightKg: 57.5,
    smmKg: 30.2,
    pbf: 7,
  };
  open({ view: { scans: [SCAN, OLD, first], advice: ADVICE } });
  const history = await screen.findByRole("region", { name: "Lịch sử" });
  const rows = [
    ["Cân nặng: từ 57,5 tới 56,1 kg", "10/01 · 57,5 kg", "03/11 · 56,1 kg"],
    ["Cơ xương: từ 30,2 tới 28,5 kg", "10/01 · 30,2 kg", "03/11 · 28,5 kg"],
    ["Tỉ lệ mỡ: từ 7 tới 9,9 %", "10/01 · 7 %", "03/11 · 9,9 %"],
  ] as const;
  // The header line stays above each chart.
  expect(within(history).getByText("-1,4 kg", { exact: false })).toBeVisible();
  expect(history.querySelector("[data-two-points]")).toBeNull();
  for (const [name, oldest, newest] of rows) {
    const chart = within(history).getByRole("img", { name });
    expect(chart.querySelectorAll("line[stroke-dasharray]").length).toBeGreaterThanOrEqual(3);
    // A tick under the plot for each scan's date.
    expect(chart.querySelectorAll("line:not([stroke-dasharray])")).toHaveLength(3);
    expect(within(chart).getByText("10/01")).toBeInTheDocument();
    expect(within(chart).getByText("03/11")).toBeInTheDocument();
    expect(chart.querySelector("linearGradient, polygon")).toBeNull();
    chart.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 320, height: 114, right: 320, bottom: 114 }) as DOMRect;
    const readout = () => chart.querySelector("[data-readout] text")?.textContent;
    fireEvent.pointerDown(chart, { clientX: 0, buttons: 1 });
    expect(readout()).toBe(oldest);
    fireEvent.pointerMove(chart, { clientX: 320, buttons: 1 });
    expect(readout()).toBe(newest);
    fireEvent.pointerLeave(chart);
    expect(readout()).toBeUndefined();
  }
});

it("dates the history charts in English when the app is", async () => {
  setLangForTest("en");
  try {
    open({ view: FULL });
    const history = await screen.findByRole("region", { name: "History" });
    // Two scans: the two numbers, each under its date.
    const [pair] = within(history).getAllByRole("img");
    expect(pair && within(pair).getByText("Apr 22")).toBeInTheDocument();
    expect(pair && within(pair).getByText("Nov 3")).toBeInTheDocument();
  } finally {
    setLangForTest("vi");
  }
});

it("says what a tapped muscle's group trained this week, and links to its lifts", async () => {
  const week = {
    weekStart: "2026-11-09",
    volume: [{ muscle: "chest", done: 6, planned: 5.6, min: 10, max: 20 }],
  };
  open({ view: FULL, week: [200, week] });
  const body = await screen.findByRole("region", { name: "Cơ thể 3D" });
  expect(within(body).queryByRole("link", { name: /Bài tập/ })).toBeNull();
  fireEvent.click(within(body).getByTestId("body-3d"));
  const more = await within(body).findByRole("group", { name: "Cơ ngực lớn" });
  // The same words as Tuần này's row for the group.
  expect(await within(more).findByText(/12 hiệp \(đã tập 6\) · nên 10–20/)).toBeInTheDocument();
  expect(within(more).getByRole("link", { name: "Bài tập cho ngực" })).toHaveAttribute(
    "href",
    "/bai-tap?nhom=chest",
  );
  // Nothing tapped any more: the row goes.
  fireEvent.doubleClick(within(body).getByTestId("body-3d"));
  expect(within(body).queryByRole("group", { name: "Cơ ngực lớn" })).toBeNull();
});

it("still links a tapped muscle to its lifts when there is no week to read", async () => {
  open({ view: FULL });
  const body = await screen.findByRole("region", { name: "Cơ thể 3D" });
  fireEvent.click(within(body).getByTestId("body-3d"));
  const more = await within(body).findByRole("group", { name: "Cơ ngực lớn" });
  expect(within(more).getByRole("link", { name: "Bài tập cho ngực" })).toBeInTheDocument();
  expect(within(more).queryByText(/hiệp/)).toBeNull();
});

it("draws no 3D body for a scan without its parts", async () => {
  open({ view: { scans: [OLD], advice: null } });
  expect(await screen.findByRole("region", { name: "Lần đo mới nhất" })).toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "Cơ thể 3D" })).toBeNull();
  expect(screen.queryByTestId("body-3d")).toBeNull();
});

it("opens the 3D body on the block a scan has, and the missing one cannot be picked", async () => {
  open({ view: { scans: [{ ...SCAN, lean: null }], advice: null } });
  const body = await screen.findByRole("region", { name: "Cơ thể 3D" });
  expect(within(body).getByTestId("body-3d")).toHaveAttribute("data-mode", "fat");
  expect(within(body).getByRole("button", { name: "Mỡ" })).toHaveAttribute("aria-pressed", "true");
  expect(within(body).getByRole("button", { name: "Cơ" })).toBeDisabled();
  cleanup();

  // A full scan opens on muscle and switches to fat; Ẩn số reaches the figure.
  open({ view: FULL });
  const full = await screen.findByRole("region", { name: "Cơ thể 3D" });
  const figure = within(full).getByTestId("body-3d");
  expect(figure).toHaveAttribute("data-mode", "lean");
  expect(figure).toHaveAttribute("data-parts", "lean+fat");
  expect(figure).toHaveAttribute("data-hidden", "false");
  fireEvent.click(within(full).getByRole("button", { name: "Mỡ" }));
  expect(within(full).getByTestId("body-3d")).toHaveAttribute("data-mode", "fat");
  expect(within(full).getByRole("button", { name: "Mỡ" })).toHaveAttribute("aria-pressed", "true");
  // The third view is the model's skeleton: the scan's view under it stays what it was.
  expect(within(full).getByTestId("body-3d")).toHaveAttribute("data-layer", "muscle");
  fireEvent.click(within(full).getByRole("button", { name: "Xương" }));
  expect(within(full).getByTestId("body-3d")).toHaveAttribute("data-layer", "skeleton");
  expect(within(full).getByTestId("body-3d")).toHaveAttribute("data-mode", "fat");
  expect(within(full).getByRole("button", { name: "Xương" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(within(full).getByRole("button", { name: "Mỡ" })).toHaveAttribute("aria-pressed", "false");
  fireEvent.click(within(full).getByRole("button", { name: "Cơ" }));
  expect(within(full).getByTestId("body-3d")).toHaveAttribute("data-layer", "muscle");
  expect(within(full).getByTestId("body-3d")).toHaveAttribute("data-mode", "lean");
  fireEvent.click(within(full).getByRole("button", { name: "Mỡ" }));
  expect(
    within(full).getByText(
      "Mô hình vẽ từ số đo của lần gần nhất, không phải ảnh chụp. Chỗ chưa đo là ước tính.",
    ),
  ).toBeVisible();
  cleanup();

  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  open({ view: FULL });
  const hidden = await screen.findByRole("region", { name: "Cơ thể 3D" });
  expect(within(hidden).getByTestId("body-3d")).toHaveAttribute("data-hidden", "true");
});

it("reads a part's muscle by its own band: arms 85 to 115 %, trunk and legs 90 to 110 %", async () => {
  const lean = {
    ...DRAFT.lean!,
    leftArm: { kg: 2.6, pct: 85 },
    rightArm: { kg: 2.5, pct: 84.9 },
    trunk: { kg: 23, pct: 110 },
    leftLeg: { kg: 8.3, pct: 110.1 },
    rightLeg: { kg: 8.2, pct: 89.9 },
  };
  open({ view: { scans: [{ ...SCAN, lean }], advice: null } });
  const parts = await screen.findByRole("region", { name: "Từng vùng" });
  const word = (name: string) =>
    within(parts).getByRole("rowheader", { name }).closest("tr")?.textContent ?? "";
  expect(word("Tay trái")).toContain("85% · chuẩn");
  expect(word("Tay phải")).toContain("84,9% · dưới chuẩn");
  expect(word("Thân")).toContain("110% · chuẩn");
  expect(word("Chân trái")).toContain("110,1% · trên chuẩn");
  expect(word("Chân phải")).toContain("89,9% · dưới chuẩn");
});

it("hides every body figure under Ẩn số", async () => {
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  open({ view: FULL });
  const latest = await screen.findByRole("region", { name: "Lần đo mới nhất" });
  // The three big figures and every row under them ("••• kg", "•••").
  expect(within(latest).getAllByText(/^•••/).length).toBeGreaterThanOrEqual(7);
  for (const figure of ["56,1", "28,5", "9,9", "2,71", "101,5", "29,9", "7,2"])
    expect(document.body).not.toHaveTextContent(figure);
  // The reading keeps its words, not the sentences quoting the owner's numbers.
  const advice = screen.getByRole("region", { name: "Đánh giá" });
  expect(within(advice).getByText("Hai bên cân đối")).toBeInTheDocument();
  expect(within(advice).getByText("Ăn đủ đạm và tập đều để giữ cơ.")).toBeInTheDocument();
  expect(within(advice).queryByText(/2–4 hiệp/)).toBeNull();
  expect(within(advice).queryByText(/tháng 4/)).toBeNull();
  // No lines of the change across scans, and the list keeps only dates.
  const history = screen.getByRole("region", { name: "Lịch sử" });
  expect(within(history).queryByRole("img")).toBeNull();
  expect(history.querySelector("svg[role=img], [data-readout], [data-two-points]")).toBeNull();
  expect(within(history).getAllByText("••• kg · cơ ••• kg · mỡ ••• %")).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "Hiện số" }));
  expect(within(latest).getByText("56,1")).toBeInTheDocument();
});

it("deletes a scan only after asking", async () => {
  const { fetchMock } = open({ view: FULL });
  const history = await screen.findByRole("region", { name: "Lịch sử" });
  // A quiet 44pt "more" at each row's end, not a red word 34pt wide on every row: the red is on
  // the sheet that asks.
  const more = within(history).getByRole("button", { name: "Xoá lần đo 22/04/2026 · 16:14" });
  expect(more).toHaveClass("size-11", "text-text-2");
  expect(more).not.toHaveClass("text-destructive");
  expect(more).toHaveTextContent("");
  fireEvent.click(more);
  const ask = await screen.findByRole("dialog", { name: "Xoá lần đo" });
  expect(ask).toHaveTextContent("Xoá lần đo 22/04/2026 · 16:14? Không lấy lại được.");
  const deletes = () => fetchMock.mock.calls.filter(([, init]) => init?.method === "DELETE");
  expect(deletes()).toHaveLength(0);
  fireEvent.click(within(ask).getByRole("button", { name: "Xoá lần đo" }));
  await waitFor(() => expect(deletes()).toHaveLength(1));
  expect(String(deletes()[0]?.[0])).toBe("/api/inbody/s1");
});

it("counts a scan already deleted elsewhere as deleted", async () => {
  let gone = false;
  open({
    view: () => (gone ? { scans: [SCAN], advice: ADVICE } : FULL),
    del: () => {
      gone = true;
      return [404, { error: "not_found", message: "Không tìm thấy" }];
    },
  });
  const history = await screen.findByRole("region", { name: "Lịch sử" });
  const row = { name: "Xoá lần đo 22/04/2026 · 16:14" };
  fireEvent.click(within(history).getByRole("button", row));
  const ask = await screen.findByRole("dialog", { name: "Xoá lần đo" });
  fireEvent.click(within(ask).getByRole("button", { name: "Xoá lần đo" }));
  await waitFor(() => expect(within(history).queryByRole("button", row)).toBeNull());
  expect(within(history).queryByRole("alert")).toBeNull();
});

it("opens the add sheet straight from the + menu's link, once", async () => {
  const { router } = open({ path: "/inbody?them=1" });
  const sheet = await screen.findByRole("dialog", { name: "Thêm kết quả InBody" });
  fireEvent.click(within(sheet).getByRole("button", { name: "Đóng" }));
  await waitFor(() => expect(router.state.location.search).toEqual({}));
  expect(screen.queryByRole("dialog", { name: "Thêm kết quả InBody" })).toBeNull();
});

it("speaks English with no Vietnamese left on the screen or in the sheet", async () => {
  setLangForTest("en");
  open({ view: FULL });
  expect(await screen.findByRole("region", { name: "Latest scan" })).toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Assessment" })).toHaveTextContent(ADVICE.headlineEn);
  expect(screen.getByRole("region", { name: "Assessment" })).toHaveTextContent(
    "See the full analysis",
  );
  expect(screen.getByRole("region", { name: "By body part" })).toHaveTextContent("normal");
  const page = document.querySelector(".k-page") as HTMLElement;
  const words = (el: HTMLElement) =>
    [
      el.textContent ?? "",
      ...[...el.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label") ?? ""),
    ].join(" ");
  expect(words(page)).not.toMatch(VIETNAMESE);

  fireEvent.click(screen.getByRole("button", { name: "Add an InBody result" }));
  const sheet = await screen.findByRole("dialog", { name: "Add an InBody result" });
  expect(words(sheet)).not.toMatch(VIETNAMESE);
  pickPhoto(sheet, "Photo of the InBody result sheet");
  await within(sheet).findByRole("textbox", { name: "Weight (kg)" });
  expect(words(sheet)).not.toMatch(VIETNAMESE);
  expect(within(sheet).getByRole("checkbox", { name: "Also save this older scan" })).toBeChecked();
});

it("speaks English behind Ẩn số and with AI off", async () => {
  setLangForTest("en");
  localStorage.setItem(HIDE_NUMBERS_KEY, "1");
  open();
  const sheet = await openSheet("Add your first result", "Add an InBody result");
  pickPhoto(sheet, "Photo of the InBody result sheet");
  await within(sheet).findByRole("button", { name: "Show numbers to check" });
  expect(sheet.textContent).not.toMatch(VIETNAMESE);
  cleanup();

  open({ user: { ...OWNER, aiEnabled: false } });
  const off = await openSheet("Add your first result", "Add an InBody result");
  expect(off).toHaveTextContent("AI is off for this account.");
  expect(off.textContent).not.toMatch(VIETNAMESE);
});

it("shrinks the photo to 1600 px on its long side, as a JPEG at 0.85", async () => {
  const { downscalePhoto } =
    await vi.importActual<typeof import("../src/data/inbody.ts")>("../src/data/inbody.ts");
  const revoke = vi.fn();
  const { createObjectURL, revokeObjectURL } = URL;
  URL.createObjectURL = () => "blob:sheet";
  URL.revokeObjectURL = revoke;
  // jsdom loads no images: decode() resolves at once, and the size is the camera's 3024 × 4032.
  const decode = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, "decode");
  Object.defineProperty(HTMLImageElement.prototype, "decode", {
    configurable: true,
    value: async () => {},
  });
  vi.spyOn(HTMLImageElement.prototype, "naturalWidth", "get").mockReturnValue(3024);
  vi.spyOn(HTMLImageElement.prototype, "naturalHeight", "get").mockReturnValue(4032);
  const drawImage = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage,
  } as unknown as CanvasRenderingContext2D);
  let drawn = "";
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockImplementation(function (
    this: HTMLCanvasElement,
    kind?: string,
    quality?: unknown,
  ) {
    drawn = `${this.width}x${this.height} ${kind} ${quality}`;
    return "data:image/jpeg;base64,QUJD";
  });
  try {
    await expect(downscalePhoto(new Blob(["x"], { type: "image/jpeg" }))).resolves.toBe(
      "data:image/jpeg;base64,QUJD",
    );
    expect(drawn).toBe("1200x1600 image/jpeg 0.85");
    expect(drawImage).toHaveBeenCalledWith(expect.any(HTMLImageElement), 0, 0, 1200, 1600);
    expect(revoke).toHaveBeenCalledWith("blob:sheet");
  } finally {
    if (decode) Object.defineProperty(HTMLImageElement.prototype, "decode", decode);
    else Reflect.deleteProperty(HTMLImageElement.prototype, "decode");
    URL.createObjectURL = createObjectURL;
    URL.revokeObjectURL = revokeObjectURL;
  }
});
