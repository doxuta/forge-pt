import { exerciseById } from "@forge/content";
import type { SyncOp } from "@forge/engine";
import { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { openUserDb } from "../src/data/db.ts";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { saveDraft } from "../src/lib/onboarding.ts";
import { mockFetch, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };
const FLAG = "forge.hasProfile.u1";

const PROFILE = {
  sex: "male",
  birthYear: 1996,
  heightCm: 172,
  weightKg: 70,
  waistCm: 82,
  neckCm: null,
  jobActivity: "sedentary",
  goal: "recomp",
  ratePctPerWeek: 0,
  level: "intermediate",
  daysPerWeek: 4,
  minutesPerSession: 60,
  preferredTime: "18:30",
  gymHasAc: true,
};

const cacheOwner = () => localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));

type FetchMock = ReturnType<typeof mockFetch>;
const pathOf = (input: RequestInfo | URL) => new URL(String(input), "http://localhost").pathname;
/** Parsed JSON bodies of every `method` request to `path`, in call order. */
const bodiesOf = (fetchMock: FetchMock, method: string, path: string) =>
  fetchMock.mock.calls
    .filter(([input, init]) => init?.method === method && pathOf(input) === path)
    .map(([, init]) => JSON.parse(String(init?.body)));
const calledPaths = (fetchMock: FetchMock) => fetchMock.mock.calls.map(([input]) => pathOf(input));

const answer = (question: string, choice: "Có" | "Không") =>
  fireEvent.click(
    within(screen.getByRole("group", { name: question })).getByRole("radio", { name: choice }),
  );

const Q = {
  age: "Bạn bao nhiêu tuổi?",
  regular:
    "3 tháng qua, bạn có tập đều ít nhất 3 buổi/tuần, mỗi buổi từ 30 phút ở mức vừa trở lên không?",
  disease:
    "Bạn có được bác sĩ chẩn đoán bệnh tim mạch, chuyển hóa (như tiểu đường) hoặc bệnh thận không?",
  symptoms:
    "Gần đây bạn có bị đau tức ngực, khó thở bất thường, chóng mặt hoặc ngất khi gắng sức không?",
  pregnant: "Bạn đang mang thai hoặc cho con bú?",
  insulin: "Bạn đang dùng insulin hoặc thuốc tiểu đường nhóm sulfonylurea?",
  kidney: "Bạn có bệnh thận mạn hoặc được bác sĩ dặn hạn chế đạm không?",
};

async function fillScreening(age: string, yes: (keyof typeof Q)[] = []) {
  fireEvent.change(await screen.findByRole("textbox", { name: Q.age }), {
    target: { value: age },
  });
  for (const key of ["regular", "disease", "symptoms", "pregnant", "insulin", "kidney"] as const) {
    answer(Q[key], yes.includes(key) ? "Có" : "Không");
  }
  fireEvent.click(screen.getByRole("button", { name: "Xem kết quả" }));
}

const LIMITS = {
  noCalorieDeficit: false,
  deficitCapMild: false,
  noHighProtein: false,
  moderateOnly: false,
  startNovice: false,
};

it("stops minors with the exact message and no way forward", async () => {
  cacheOwner();
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/screening": [200, { status: "blocked", limits: LIMITS }],
  });
  renderAt("/bat-dau/an-toan");
  await fillScreening("17", ["regular"]);
  expect(await screen.findByText("Forge hiện chỉ dành cho người từ 18 tuổi.")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Tiếp tục" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Bác sĩ đã đồng ý" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Xem kết quả" })).not.toBeInTheDocument();
  // The minor is still recorded server-side, so the block holds on every device.
  expect(bodiesOf(fetchMock, "POST", "/api/screening")[0]).toMatchObject({
    answers: { age: 17 },
    attestedClearance: false,
  });
});

it("lets the user continue after tapping Bác sĩ đã đồng ý", async () => {
  cacheOwner();
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/screening": (init) => {
      const { attestedClearance } = JSON.parse(String(init?.body));
      return [200, { status: attestedClearance ? "clear" : "see_doctor", limits: LIMITS }];
    },
  });
  renderAt("/bat-dau/an-toan");
  await fillScreening("30", ["regular", "symptoms"]);
  expect(
    await screen.findByText(
      "Bạn nên hỏi ý kiến bác sĩ trước khi bắt đầu tập. Khi bác sĩ đồng ý, bấm “Bác sĩ đã đồng ý” để tiếp tục.",
    ),
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Xem phiếu PAR-Q+ tiếng Việt" })).toHaveAttribute(
    "href",
    "https://eparmedx.com/wp-content/uploads/2026/01/VIETNAMESE-PARQPLUS-2026-WORD-VERSION.pdf",
  );
  fireEvent.click(screen.getByRole("button", { name: "Bác sĩ đã đồng ý" }));
  expect(await screen.findByRole("heading", { name: "Hồ sơ" })).toBeInTheDocument();

  const [first, second] = bodiesOf(fetchMock, "POST", "/api/screening");
  expect(first.attestedClearance).toBe(false);
  expect(second).toEqual({ answers: first.answers, attestedClearance: true });
});

it("asks about kidney disease separately from known disease", async () => {
  cacheOwner();
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/screening": [200, { status: "clear", limits: { ...LIMITS, noHighProtein: true } }],
  });
  renderAt("/bat-dau/an-toan");
  await fillScreening("30", ["regular", "kidney"]);
  expect(await screen.findByRole("heading", { name: "Hồ sơ" })).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "POST", "/api/screening")[0].answers).toEqual({
    age: 30,
    exercisesRegularly: true,
    knownDisease: false,
    symptoms: false,
    pregnantOrBreastfeeding: false,
    insulinOrSulfonylurea: false,
    kidneyDisease: true,
  });
});

it("offers only 4 or 5 training days", async () => {
  cacheOwner();
  mockFetch({ "/api/me": [200, { user: OWNER }] });
  renderAt("/bat-dau/lich");
  const days = await screen.findByRole("group", { name: "Số buổi mỗi tuần" });
  const labels = within(days)
    .getAllByRole("radio")
    .map((radio) => radio.closest("label")?.textContent);
  expect(labels).toEqual(["4", "5"]);
});

it("accepts 62,5 kg for a declared load", async () => {
  cacheOwner();
  saveDraft({
    answers: {
      age: 30,
      exercisesRegularly: true,
      knownDisease: false,
      symptoms: false,
      pregnantOrBreastfeeding: false,
      insulinOrSulfonylurea: false,
      kidneyDisease: false,
    },
    startNovice: false,
    body: {
      sex: "male",
      heightCm: 172,
      weightKg: 70,
      waistCm: 82,
      neckCm: null,
      jobActivity: "sedentary",
    },
    goal: { goal: "recomp", ratePctPerWeek: 0 },
    schedule: { daysPerWeek: 4, minutesPerSession: 60, preferredTime: "18:30" },
    gym: { equipmentIds: ["barbell", "squat_rack"], gymHasAc: true },
  });
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: PROFILE }],
    "/api/equipment": [200, { equipmentIds: ["barbell", "squat_rack"] }],
    "/api/declared-loads": [200, { items: [] }],
    "/api/program": [200, { programId: "p1", templateKey: "ul4" }],
  });
  // As when / sent the user here: the cache still says "no profile".
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(["profile"], { profile: null });
  renderAt("/bat-dau/kinh-nghiem", queryClient);
  fireEvent.click(await screen.findByRole("radio", { name: "Đã tập đều 1–3 năm" }));
  const squat = screen.getByRole("group", {
    name: exerciseById("barbell-back-squat")?.nameVi,
  });
  const kg = within(squat).getByRole("textbox", { name: "Mức tạ (kg)" });
  expect(kg).toHaveAttribute("type", "text");
  expect(kg).toHaveAttribute("inputmode", "decimal");
  fireEvent.change(kg, { target: { value: "62,5" } });
  fireEvent.change(within(squat).getByRole("textbox", { name: "Số lần" }), {
    target: { value: "5" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Hoàn tất" }));

  expect(await screen.findByRole("heading", { name: "Hôm nay" })).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "PUT", "/api/declared-loads")).toEqual([
    { items: [{ exerciseId: "barbell-back-squat", loadKg: 62.5, reps: 5 }] },
  ]);
  const [profile] = bodiesOf(fetchMock, "PUT", "/api/profile");
  expect(profile).toMatchObject({ level: "intermediate", waistCm: 82, daysPerWeek: 4 });
  expect(bodiesOf(fetchMock, "PUT", "/api/equipment")).toEqual([
    { equipmentIds: ["barbell", "squat_rack"] },
  ]);
  // The program needs the saved profile, so it is created last.
  const writes = calledPaths(fetchMock).filter((p) => p !== "/api/me");
  expect(writes.indexOf("/api/program")).toBeGreaterThan(writes.indexOf("/api/declared-loads"));
  expect(localStorage.getItem(FLAG)).toBe("1");
  // The stale cached `{ profile: null }` must not bounce the user back into onboarding.
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.getByRole("heading", { name: "Hôm nay" })).toBeInTheDocument();
  expect(screen.queryByRole("textbox", { name: Q.age })).not.toBeInTheDocument();
});

it("renders /bat-dau/an-toan for a logged-in user without a profile", async () => {
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: null }],
  });
  renderAt("/bat-dau/an-toan");
  expect(await screen.findByRole("textbox", { name: Q.age })).toBeInTheDocument();
  await new Promise((r) => setTimeout(r, 50)); // room for a redirect loop to show up
  expect(screen.getByRole("textbox", { name: Q.age })).toBeInTheDocument();
  // The onboarding layout never checks the profile, which is what keeps it out of a loop.
  expect(calledPaths(fetchMock)).not.toContain("/api/profile");
});

it("sends a logged-in user without a profile from / to /bat-dau/an-toan", async () => {
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: null }],
  });
  renderAt("/");
  expect(await screen.findByRole("textbox", { name: Q.age })).toBeInTheDocument();
  expect(localStorage.getItem(FLAG)).toBe("0");
});

it("goes straight to onboarding from a stored no-profile flag without waiting for the network", async () => {
  cacheOwner();
  localStorage.setItem(FLAG, "0");
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise<Response>(() => {})),
  );
  renderAt("/");
  expect(await screen.findByRole("textbox", { name: Q.age }, { timeout: 500 })).toBeInTheDocument();
});

it("keeps a cached user on / when /api/profile is unreachable and no profile flag is stored", async () => {
  cacheOwner();
  const fetchMock = mockFetch({}); // offline
  renderAt("/");
  expect(await screen.findByRole("heading", { name: "Hôm nay" })).toBeInTheDocument();
  await vi.waitFor(() => expect(calledPaths(fetchMock)).toContain("/api/profile"));
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.getByRole("heading", { name: "Hôm nay" })).toBeInTheDocument();
  expect(screen.queryByRole("textbox", { name: Q.age })).not.toBeInTheDocument();
  expect(localStorage.getItem(FLAG)).toBeNull();
});

it("flushes the outbox when the app comes back online", async () => {
  cacheOwner();
  localStorage.setItem(FLAG, "1");
  const op: SyncOp = {
    op: "sport.log",
    id: crypto.randomUUID(),
    kind: "run",
    startedAt: "2026-10-28T01:00:00.000Z",
    durationMin: 30,
    srpe: 6,
    outdoor: true,
  };
  const db = openUserDb(OWNER.id);
  await db.outbox.add({ op, createdAt: Date.now() });

  const offline = mockFetch({ "/api/me": [200, { user: OWNER }] }); // /api/sync fails
  renderAt("/");
  expect(await screen.findByRole("heading", { name: "Hôm nay" })).toBeInTheDocument();
  await vi.waitFor(() => expect(calledPaths(offline)).toContain("/api/sync"));
  expect(await db.outbox.count()).toBe(1);

  const online = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/sync": [200, { applied: 1, duplicates: 0, rejected: [] }],
  });
  window.dispatchEvent(new Event("online"));
  await vi.waitFor(async () => expect(await db.outbox.count()).toBe(0));
  expect(bodiesOf(online, "POST", "/api/sync")).toEqual([{ ops: [op] }]);
});

it("saves Cài đặt and re-creates the program only when the training days change", async () => {
  cacheOwner();
  localStorage.setItem(FLAG, "1");
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: PROFILE }],
    "/api/equipment": [200, { equipmentIds: ["barbell"] }],
    "/api/program": [200, { programId: "p2", templateKey: "ulppl5" }],
  });
  renderAt("/");
  fireEvent.click(await screen.findByRole("link", { name: "Cài đặt" }));
  fireEvent.click(await screen.findByRole("radio", { name: "75 phút" }));
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText("Đã lưu.")).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "PUT", "/api/profile")).toEqual([
    expect.objectContaining({ minutesPerSession: 75, daysPerWeek: 4 }),
  ]);
  expect(bodiesOf(fetchMock, "PUT", "/api/equipment")).toEqual([{ equipmentIds: ["barbell"] }]);
  expect(bodiesOf(fetchMock, "POST", "/api/program")).toHaveLength(0);

  fireEvent.click(
    within(screen.getByRole("group", { name: "Số buổi mỗi tuần" })).getByRole("radio", {
      name: "5",
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  await vi.waitFor(() => expect(bodiesOf(fetchMock, "POST", "/api/program")).toHaveLength(1));
  expect(bodiesOf(fetchMock, "PUT", "/api/profile")[1]).toMatchObject({ daysPerWeek: 5 });
});
