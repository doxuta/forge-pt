import { exerciseById } from "@forge/content";
import type { SyncOp } from "@forge/engine";
import { onlineManager, QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { openUserDb } from "../src/data/db.ts";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { setLangForTest } from "../src/lib/i18n.ts";
import { type Draft, readDraft, saveDraft } from "../src/lib/onboarding.ts";
import { PREGNANCY_DOCTOR } from "../src/lib/screening.ts";
import { bodiesOf, calledPaths, mockFetch, renderAt } from "./utils.tsx";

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
  pregnant: "Bạn có đang mang thai hoặc cho con bú không?",
  insulin: "Bạn có đang dùng insulin hoặc thuốc tiểu đường nhóm sulfonylurea không?",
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
      "Bạn nên hỏi bác sĩ trước khi bắt đầu tập. Khi bác sĩ đồng ý, bấm “Bác sĩ đã đồng ý” để đi tiếp.",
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

it("reminds a pregnant user to ask her prenatal doctor, without blocking the way on", async () => {
  cacheOwner();
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/screening": [200, { status: "clear", limits: { ...LIMITS, noCalorieDeficit: true } }],
  });
  renderAt("/bat-dau/an-toan");
  await fillScreening("30", ["regular", "pregnant"]);
  expect(await screen.findByText(PREGNANCY_DOCTOR)).toBeInTheDocument();
  // A reminder, not a clearance gate: no "Bác sĩ đã đồng ý", the way on stays open.
  expect(screen.queryByRole("button", { name: "Bác sĩ đã đồng ý" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Tiếp tục" }));
  expect(await screen.findByRole("heading", { name: "Hồ sơ" })).toBeInTheDocument();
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

it("offers 2 to 5 training days, each with what a week of it is", async () => {
  cacheOwner();
  mockFetch({ "/api/me": [200, { user: OWNER }] });
  renderAt("/bat-dau/lich");
  const days = await screen.findByRole("group", { name: "Số buổi mỗi tuần" });
  const labels = within(days)
    .getAllByRole("radio")
    .map((radio) => radio.closest("label")?.textContent);
  expect(labels).toEqual([
    "2 buổi: toàn thân mỗi buổi",
    "3 buổi: toàn thân mỗi buổi",
    "4 buổi: thân trên và thân dưới xen kẽ",
    "5 buổi: thân trên, thân dưới, đẩy, kéo, chân",
  ]);
});

it("warns, without blocking, that 45-minute sessions cannot reach every weekly set target", async () => {
  cacheOwner();
  mockFetch({ "/api/me": [200, { user: OWNER }] });
  renderAt("/bat-dau/lich");
  const hint = /Buổi 45 phút không đủ số hiệp/;
  await screen.findByRole("group", { name: "Thời lượng mỗi buổi" });
  expect(screen.queryByText(hint)).toBeNull();
  fireEvent.click(screen.getByRole("radio", { name: "45 phút" }));
  expect(await screen.findByText(hint)).toBeInTheDocument();
});

/** Every step before Kinh nghiệm, answered. */
const FULL_DRAFT: Draft = {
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
};

it("accepts 62,5 kg for a declared load", async () => {
  cacheOwner();
  saveDraft(FULL_DRAFT);
  // No profile until the PUT, or the onboarding layout's GET would leave before the form.
  let saved = false;
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": (init) => {
      saved ||= init?.method === "PUT";
      return [200, { profile: saved ? PROFILE : null }];
    },
    "/api/equipment": [200, { equipmentIds: ["barbell", "squat_rack"] }],
    "/api/declared-loads": [200, { items: [] }],
    "/api/program": [200, { programId: "p1", templateKey: "ul4" }],
  });
  // As when / sent the user here: the cache still says "no profile".
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(["profile"], { profile: null });
  renderAt("/bat-dau/kinh-nghiem", queryClient);
  fireEvent.click(await screen.findByRole("radio", { name: "Tập đều 1–3 năm" }));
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
  // The onboarding layout checks the profile in the background; `null` leaves the user here.
  expect(calledPaths(fetchMock)).toContain("/api/profile");
});

it("sends a user with a stale no-profile flag home once the server shows a profile", async () => {
  cacheOwner();
  localStorage.setItem(FLAG, "0"); // e.g. onboarded on another device
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: PROFILE }],
  });
  renderAt("/");
  expect(await screen.findByRole("heading", { name: "Hôm nay" })).toBeInTheDocument();
  expect(localStorage.getItem(FLAG)).toBe("1");
});

it("keeps an offline user with a no-profile flag on onboarding without asking the server", async () => {
  cacheOwner();
  localStorage.setItem(FLAG, "0");
  onlineManager.setOnline(false);
  const fetchMock = mockFetch({});
  renderAt("/");
  expect(await screen.findByRole("textbox", { name: Q.age })).toBeInTheDocument();
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.getByRole("textbox", { name: Q.age })).toBeInTheDocument();
  expect(calledPaths(fetchMock)).not.toContain("/api/profile");
  expect(localStorage.getItem(FLAG)).toBe("0");
});

it("rejects an age over 130 before sending anything", async () => {
  cacheOwner();
  const fetchMock = mockFetch({ "/api/me": [200, { user: OWNER }] });
  renderAt("/bat-dau/an-toan");
  await fillScreening("150");
  expect(await screen.findByText("Nhập tuổi bằng số, từ 0 đến 130")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Xem kết quả" })).toBeDisabled();
  expect(bodiesOf(fetchMock, "POST", "/api/screening")).toHaveLength(0);
});

it("tells invalid input apart from a network failure on the screening", async () => {
  cacheOwner();
  let reply: [number, unknown] | null = [422, { error: "invalid", message: "Số quá lớn" }];
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/screening": () => {
      if (!reply) throw new TypeError("Failed to fetch");
      return reply;
    },
  });
  renderAt("/bat-dau/an-toan");
  await fillScreening("30");
  expect(
    await screen.findByText(
      "Không gửi được câu trả lời. Thông tin chưa hợp lệ, kiểm tra lại rồi thử lại.",
    ),
  ).toBeInTheDocument();
  expect(screen.queryByText(/Kiểm tra kết nối mạng/)).not.toBeInTheDocument();

  reply = null; // offline
  fireEvent.click(screen.getByRole("button", { name: "Xem kết quả" }));
  expect(
    await screen.findByText("Không gửi được câu trả lời. Kiểm tra kết nối mạng rồi thử lại."),
  ).toBeInTheDocument();
});

it("shows the minor block when creating the program answers 403 blocked", async () => {
  cacheOwner();
  saveDraft(FULL_DRAFT);
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": (init) => [200, { profile: init?.method === "PUT" ? PROFILE : null }],
    "/api/equipment": [200, { equipmentIds: ["barbell", "squat_rack"] }],
    "/api/declared-loads": [200, { items: [] }],
    "/api/program": [403, { error: "blocked" }],
  });
  renderAt("/bat-dau/kinh-nghiem");
  fireEvent.click(await screen.findByRole("radio", { name: "Tập đều 1–3 năm" }));
  fireEvent.click(screen.getByRole("button", { name: "Hoàn tất" }));
  expect(await screen.findByText("Forge hiện chỉ dành cho người từ 18 tuổi.")).toBeInTheDocument();
  expect(screen.queryByText(/Kiểm tra kết nối mạng/)).not.toBeInTheDocument();
  expect(localStorage.getItem(FLAG)).toBeNull();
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

it("does not ask a brand-new user's Hôm nay for a plan before the profile check", async () => {
  cacheOwner(); // just registered: a cached user, no profile flag yet
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: null }],
    "/api/sessions/next": [409, { error: "http_error", message: "Cần điền hồ sơ trước" }],
  });
  renderAt("/");
  expect(await screen.findByRole("textbox", { name: Q.age })).toBeInTheDocument();
  await new Promise((r) => setTimeout(r, 50));
  expect(calledPaths(fetchMock)).not.toContain("/api/sessions/next");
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

it("saves Cài đặt; the server switches the program with the days, so the client never posts one", async () => {
  cacheOwner();
  localStorage.setItem(FLAG, "1");
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: PROFILE }],
    "/api/equipment": [200, { equipmentIds: ["barbell"] }],
  });
  renderAt("/");
  fireEvent.click(await screen.findByRole("link", { name: "Cài đặt" }));
  // Lịch tập is a row of Cài đặt: its page has its own Lưu.
  fireEvent.click(await screen.findByRole("link", { name: /^Lịch tập/ }));
  fireEvent.click(await screen.findByRole("radio", { name: "75 phút" }));
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText("Đã lưu.")).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "PUT", "/api/profile")).toEqual([
    expect.objectContaining({ minutesPerSession: 75, daysPerWeek: 4 }),
  ]);
  // Equipment is Phòng tập's page: Lịch tập leaves it alone.
  expect(bodiesOf(fetchMock, "PUT", "/api/equipment")).toHaveLength(0);
  expect(bodiesOf(fetchMock, "POST", "/api/program")).toHaveLength(0);

  fireEvent.click(
    within(screen.getByRole("group", { name: "Số buổi mỗi tuần" })).getByRole("radio", {
      name: /^5 buổi/,
    }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  await vi.waitFor(() => expect(bodiesOf(fetchMock, "PUT", "/api/profile")).toHaveLength(2));
  expect(bodiesOf(fetchMock, "PUT", "/api/profile")[1]).toMatchObject({ daysPerWeek: 5 });
  expect(bodiesOf(fetchMock, "POST", "/api/program")).toHaveLength(0);
});

it("loads Cài đặt again when the network comes back", async () => {
  cacheOwner();
  localStorage.setItem(FLAG, "1");
  onlineManager.setOnline(false);
  mockFetch({}); // every request rejects: offline
  renderAt("/cai-dat#ho-so");
  expect(await screen.findByText(/Không tải được cài đặt/)).toBeInTheDocument();
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: PROFILE }],
    "/api/equipment": [200, { equipmentIds: ["barbell"] }],
  });
  onlineManager.setOnline(true);
  expect(await screen.findByRole("button", { name: "Lưu" })).toBeInTheDocument();
});

it("tells a server error apart from a network failure on Cài đặt", async () => {
  cacheOwner();
  localStorage.setItem(FLAG, "1");
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": (init) =>
      init?.method === "PUT" ? [500, { error: "internal" }] : [200, { profile: PROFILE }],
    "/api/equipment": [200, { equipmentIds: ["barbell"] }],
  });
  renderAt("/cai-dat#muc-tieu");
  fireEvent.click(await screen.findByRole("button", { name: "Lưu" }));
  expect(
    await screen.findByText("Không lưu được. Máy chủ đang lỗi, thử lại sau."),
  ).toBeInTheDocument();
  expect(screen.queryByText(/Kiểm tra kết nối mạng/)).not.toBeInTheDocument();
});

it("says on Cài đặt how many ops the server refused", async () => {
  cacheOwner();
  localStorage.setItem(FLAG, "1");
  const op = {
    op: "session.abandon",
    id: crypto.randomUUID(),
    at: new Date().toISOString(),
    reason: "user",
  };
  await openUserDb("u1").deadLetter.add({ op: op as SyncOp, error: "invalid", at: Date.now() });
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: PROFILE }],
    "/api/equipment": [200, { equipmentIds: ["barbell"] }],
  });
  renderAt("/cai-dat");
  expect(
    await screen.findByText(
      "1 thao tác không đồng bộ được với máy chủ. Dữ liệu vẫn được giữ trên máy này.",
    ),
  ).toBeInTheDocument();
});

it("says so on Cài đặt when a failing server has held up a queued op for over an hour", async () => {
  cacheOwner();
  localStorage.setItem(FLAG, "1");
  const op = {
    op: "sport.delete",
    id: crypto.randomUUID(),
  } as SyncOp;
  await openUserDb("u1").outbox.add({ op, createdAt: Date.now() - 2 * 3_600_000 });
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: PROFILE }],
    "/api/equipment": [200, { equipmentIds: ["barbell"] }],
    "/api/sync": [500, { error: "internal", message: "Lỗi máy chủ" }],
  });
  renderAt("/cai-dat");
  expect(
    await screen.findByText(
      "1 thao tác chưa gửi được lên máy chủ. Forge vẫn tự thử lại, dữ liệu vẫn ở trên máy này.",
    ),
  ).toBeInTheDocument();
  await openUserDb("u1").outbox.clear();
});

it("selects every machine without saving Cài đặt or leaving the gym step", async () => {
  cacheOwner();
  localStorage.setItem(FLAG, "1");
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: PROFILE }],
    "/api/equipment": [200, { equipmentIds: ["barbell"] }],
  });
  renderAt("/cai-dat#phong-tap");
  fireEvent.click(await screen.findByRole("button", { name: "Chọn tất cả (phòng gym đủ máy)" }));
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.queryByText("Đã lưu.")).not.toBeInTheDocument();
  expect(bodiesOf(fetchMock, "PUT", "/api/profile")).toHaveLength(0);
});

it("keeps the onboarding gym step open after Chọn tất cả, so AC can still be set", async () => {
  cacheOwner();
  mockFetch({ "/api/me": [200, { user: OWNER }] });
  const { router } = renderAt("/bat-dau/phong-gym");
  fireEvent.click(await screen.findByRole("button", { name: "Chọn tất cả (phòng gym đủ máy)" }));
  await new Promise((r) => setTimeout(r, 50));
  expect(router.state.location.pathname).toBe("/bat-dau/phong-gym");
  expect(screen.getByText("Phòng tập có máy lạnh")).toBeInTheDocument();
});

it("has no button inside a form that submits by accident", async () => {
  cacheOwner();
  localStorage.setItem(FLAG, "1");
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: PROFILE }],
    "/api/equipment": [200, { equipmentIds: ["barbell"] }],
  });
  for (const part of ["ho-so", "muc-tieu", "lich-tap", "phong-tap"]) {
    const { container, unmount } = renderAt(`/cai-dat#${part}`);
    await screen.findByRole("button", { name: "Lưu" });
    // Every button in a form says what it is: an untyped one submits the form when tapped.
    expect(container.querySelectorAll("form button:not([type])"), part).toHaveLength(0);
    // The ✓ in the top bar is the one submit button, tied to the form by its id.
    const submits = [...container.querySelectorAll("button[type=submit]")];
    expect(submits.map((b) => b.getAttribute("aria-label"))).toEqual(["Lưu"]);
    expect(submits[0]?.getAttribute("form")).toBe(container.querySelector("form")?.id);
    unmount();
  }
});

it("refreshes today's targets after a goal change", async () => {
  cacheOwner();
  localStorage.setItem(FLAG, "1");
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: PROFILE }],
    "/api/equipment": [200, { equipmentIds: ["barbell"] }],
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  renderAt("/cai-dat#muc-tieu", queryClient);
  queryClient.setQueryData(["targets", "today"], { targetKcal: 2360 });
  fireEvent.click(await screen.findByRole("radio", { name: "Giảm cân (giảm mỡ)" }));
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText("Đã lưu.")).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "PUT", "/api/profile")).toEqual([
    expect.objectContaining({ goal: "lose", ratePctPerWeek: 0.5 }),
  ]);
  expect(queryClient.getQueryState(["targets", "today"])?.isInvalidated).toBe(true);
  expect(screen.queryByLabelText("Vòng eo (cm)")).not.toBeInTheDocument();
});

it("flags a height or weight the calorie targets cannot use, as the API does", async () => {
  cacheOwner();
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: null }],
  });
  renderAt("/bat-dau/ho-so");
  const height = await screen.findByRole("textbox", { name: "Chiều cao (cm)" });
  const weight = screen.getByRole("textbox", { name: "Cân nặng (kg)" });
  fireEvent.change(height, { target: { value: "90" } });
  fireEvent.change(weight, { target: { value: "25" } });
  expect(screen.getByText("Nhập số từ 100 đến 250")).toBeInTheDocument();
  expect(screen.getByText("Nhập số kg từ 30 đến 250, ví dụ 62,5")).toBeInTheDocument();
  fireEvent.change(height, { target: { value: "172,5" } });
  fireEvent.change(weight, { target: { value: "68,4" } });
  expect(screen.queryByText("Nhập số từ 100 đến 250")).not.toBeInTheDocument();
  expect(screen.queryByText(/Nhập số kg từ 30/)).not.toBeInTheDocument();
});

// Letters only Vietnamese writes: none may be left on a step with English on.
const VI_MARK = /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;

afterEach(() => setLangForTest("vi"));

/** The step's own text: its step label, h1 and form (the app frame belongs to other screens). */
const stepText = (container: HTMLElement) =>
  [
    screen.getByText(/^Step \d of 6$/),
    container.querySelector("h1"),
    container.querySelector("form"),
  ]
    .map((el) => el?.textContent ?? "")
    .join(" ");

it("walks the onboarding steps in English with no Vietnamese left", async () => {
  cacheOwner();
  setLangForTest("en");
  mockFetch({ "/api/me": [200, { user: OWNER }], "/api/profile": [200, { profile: null }] });

  const safety = renderAt("/bat-dau/an-toan");
  expect(await screen.findByRole("heading", { name: "Safety check" })).toBeInTheDocument();
  expect(screen.getByText("Step 1 of 6")).toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "How old are you?" })).toBeInTheDocument();
  const pregnant = screen.getByRole("group", { name: "Are you pregnant or breastfeeding?" });
  expect(within(pregnant).getByRole("radio", { name: "Yes" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "See result" })).toBeDisabled();
  expect(stepText(safety.container)).not.toMatch(VI_MARK);
  safety.unmount();

  const body = renderAt("/bat-dau/ho-so");
  expect(await screen.findByRole("heading", { name: "Profile" })).toBeInTheDocument();
  fireEvent.change(screen.getByRole("textbox", { name: "Height (cm)" }), {
    target: { value: "90" },
  });
  expect(screen.getByText("Enter a number from 100 to 250")).toBeInTheDocument();
  expect(screen.getByRole("radio", { name: "Mostly sitting" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
  expect(stepText(body.container)).not.toMatch(VI_MARK);
  body.unmount();

  const schedule = renderAt("/bat-dau/lich");
  expect(await screen.findByRole("group", { name: "Sessions per week" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("radio", { name: /^45 min/ }));
  expect(await screen.findByText(/^A 45-minute session can't fit/)).toBeInTheDocument();
  expect(stepText(schedule.container)).not.toMatch(VI_MARK);
  schedule.unmount();

  saveDraft(FULL_DRAFT);
  const experience = renderAt("/bat-dau/kinh-nghiem");
  expect(await screen.findByRole("radio", { name: "1–3 years, consistently" })).toBeInTheDocument();
  // Lift names are the exercises' own English names.
  const squat = exerciseById("barbell-back-squat")?.nameEn;
  expect(screen.getByRole("group", { name: squat })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Finish" })).toBeInTheDocument();
  expect(stepText(experience.container)).not.toMatch(VI_MARK);
});

it("keeps a known-disease regular exerciser at moderate effort until the doctor clears them", async () => {
  cacheOwner();
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/screening": [200, { status: "clear", limits: { ...LIMITS, moderateOnly: true } }],
  });
  renderAt("/bat-dau/an-toan");
  await fillScreening("40", ["regular", "disease"]);
  expect(
    await screen.findByText(
      "Bạn có bệnh đã được bác sĩ chẩn đoán, nên Forge chỉ cho tập mức vừa tới khi bác sĩ đồng ý. Mỗi hiệp dừng khi còn làm thêm được ít nhất 3 lần, và không có bài bật nhảy.",
    ),
  ).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Bác sĩ đã đồng ý" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Tiếp tục" })).toBeInTheDocument();
});

it("lets a cleared non-exerciser continue at moderate effort, without asking for the doctor again", async () => {
  cacheOwner();
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/screening": (init) => {
      const { attestedClearance } = JSON.parse(String(init?.body));
      return [
        200,
        {
          status: attestedClearance ? "clear" : "see_doctor",
          limits: { ...LIMITS, moderateOnly: true },
        },
      ];
    },
  });
  renderAt("/bat-dau/an-toan");
  await fillScreening("52", ["disease"]);
  fireEvent.click(await screen.findByRole("button", { name: "Bác sĩ đã đồng ý" }));
  expect(
    await screen.findByText(
      "Bác sĩ đã đồng ý, nhưng 3 tháng qua bạn chưa tập đều, nên Forge cho bạn tập ở mức vừa. Mỗi hiệp dừng khi còn làm thêm được ít nhất 3 lần, và không có bài bật nhảy. Giới hạn này tự hết khi ít nhất 8 trong 12 tuần gần nhất bạn tập từ 2 buổi trở lên và 14 ngày gần nhất không báo đau mới.",
    ),
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Bác sĩ đã đồng ý" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Tiếp tục" }));
  expect(await screen.findByRole("heading", { name: "Hồ sơ" })).toBeInTheDocument();
});

it("links the English PAR-Q+ form with English on", async () => {
  cacheOwner();
  setLangForTest("en");
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/screening": [200, { status: "see_doctor", limits: LIMITS }],
  });
  const { container } = renderAt("/bat-dau/an-toan");
  fireEvent.change(await screen.findByRole("textbox", { name: "How old are you?" }), {
    target: { value: "30" },
  });
  for (const no of screen.getAllByRole("radio", { name: "No" })) fireEvent.click(no);
  fireEvent.click(screen.getByRole("button", { name: "See result" }));
  const form = await screen.findByRole("link", { name: "View the PAR-Q+ form" });
  expect(form).toHaveAttribute(
    "href",
    "https://eparmedx.com/wp-content/uploads/2025/01/PARQPlus2025Fillable.pdf",
  );
  expect(screen.getByRole("button", { name: "My doctor cleared me" })).toBeInTheDocument();
  expect(container.querySelector("h1")?.textContent).toBe("Safety check");
  // The result block: the advice, the clearance button and the form link.
  expect(form.parentElement?.textContent).toMatch(/^Talk to your doctor/);
  expect(form.parentElement?.textContent).not.toMatch(VI_MARK);
});

it("reads height and weight together in the body step: refuses no one's body, asks once about a rare one", async () => {
  cacheOwner();
  mockFetch({ "/api/me": [200, { user: OWNER }], "/api/profile": [200, { profile: null }] });
  renderAt("/bat-dau/ho-so");
  const field = async (name: string) => screen.findByRole("textbox", { name });
  fireEvent.click(await screen.findByRole("radio", { name: "Nam" }));
  fireEvent.click(screen.getByRole("radio", { name: "Ngồi nhiều" }));
  fireEvent.change(await field("Vòng eo (cm)"), { target: { value: "82" } });
  fireEvent.change(await field("Cân nặng (kg)"), { target: { value: "30" } });
  fireEvent.change(await field("Chiều cao (cm)"), { target: { value: "250" } });
  expect(await screen.findByRole("alert")).toHaveTextContent("không thể cùng đúng");
  const next = screen.getByRole("button", { name: "Tiếp tục" });
  expect(next).toBeDisabled();

  fireEvent.change(await field("Cân nặng (kg)"), { target: { value: "70" } });
  fireEvent.change(await field("Chiều cao (cm)"), { target: { value: "100" } });
  expect(screen.queryByRole("alert")).toBeNull();
  fireEvent.click(next);
  expect(await screen.findByRole("alert")).toHaveTextContent("rất hiếm gặp");
  expect(readDraft().body).toBeUndefined();
  fireEvent.click(next);
  await vi.waitFor(() => expect(readDraft().body).toMatchObject({ heightCm: 100, weightKg: 70 }));
});
