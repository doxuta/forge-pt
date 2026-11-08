import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { PREGNANCY_DOCTOR } from "../src/lib/screening.ts";
import { bodiesOf, mockFetch, renderAt } from "./utils.tsx";

// Cài đặt › Sức khỏe: the onboarding questions again, so a limit can end with what caused it.

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };
const PROFILE = {
  userId: "u1",
  sex: "female",
  birthYear: 1996,
  heightCm: 160,
  weightKg: 62,
  waistCm: 75,
  neckCm: null,
  jobActivity: "sedentary",
  goal: "lose",
  ratePctPerWeek: 0.5,
  level: "novice",
  daysPerWeek: 4,
  minutesPerSession: 60,
  preferredTime: null,
  gymHasAc: true,
  measureCadenceDays: 7,
  updatedAt: "2026-10-28T00:00:00.000Z",
};
const NONE = {
  noCalorieDeficit: false,
  deficitCapMild: false,
  noHighProtein: false,
  moderateOnly: false,
  startNovice: false,
};
const ANSWERS = {
  age: 30,
  exercisesRegularly: true,
  knownDisease: false,
  symptoms: false,
  pregnantOrBreastfeeding: true,
  insulinOrSulfonylurea: false,
  kidneyDisease: false,
};
const SLOW = { timeout: 3000 };
const PREGNANT = "Bạn có đang mang thai hoặc cho con bú không?";
const VN_YEAR = Number(
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric" }).format(
    new Date(),
  ),
);

function setup(
  latest: unknown,
  screened: (body: { attestedClearance: boolean }) => unknown,
  moderateLifted?: boolean,
) {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  return mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: PROFILE }],
    "/api/equipment": [200, { equipmentIds: ["barbell"] }],
    "/api/screening/latest": [200, { screening: latest }],
    "/api/sessions/next": [200, { slotKey: "upper_a", plan: { reasons: [] }, moderateLifted }],
    "/api/screening": (init) => [200, screened(JSON.parse(String(init?.body)))],
  });
}

const answer = (question: string, choice: "Có" | "Không") =>
  within(screen.getByRole("group", { name: question })).getByRole("radio", { name: choice });

it("asks for the doctor again when kidney disease is newly answered (ACSM renal disease)", async () => {
  const cleared = { ...ANSWERS, pregnantOrBreastfeeding: false, exercisesRegularly: false };
  const fetchMock = setup(
    { answers: cleared, status: "clear", limits: NONE, attested: true },
    () => ({ status: "see_doctor", limits: { ...NONE, moderateOnly: true, noHighProtein: true } }),
  );
  renderAt("/cai-dat#suc-khoe");
  const kidney = "Bạn có bệnh thận mạn hoặc được bác sĩ dặn hạn chế đạm không?";
  await screen.findByRole("group", { name: kidney }, SLOW);
  fireEvent.click(answer(kidney, "Có"));
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  await waitFor(() => expect(bodiesOf(fetchMock, "POST", "/api/screening")).toHaveLength(1));
  // The clearance given before is not carried over to a new kidney answer.
  expect(bodiesOf(fetchMock, "POST", "/api/screening")[0]).toMatchObject({
    answers: { kidneyDisease: true },
    attestedClearance: false,
  });
});

it("reaches the health questions from a row of Cài đặt", async () => {
  setup(null, () => ({ status: "clear", limits: NONE }));
  renderAt("/cai-dat");
  const row = await screen.findByRole("link", { name: "Sức khỏe" }, SLOW);
  expect(row.getAttribute("href")).toContain("#suc-khoe");
});

it("prefills the last answers and sends a new one with the age from Hồ sơ", async () => {
  const fetchMock = setup(
    {
      answers: ANSWERS,
      status: "clear",
      limits: { ...NONE, noCalorieDeficit: true },
      attested: false,
    },
    () => ({ status: "clear", limits: NONE }),
  );
  renderAt("/cai-dat#suc-khoe");
  await screen.findByRole("group", { name: PREGNANT }, SLOW);
  expect(answer(PREGNANT, "Có")).toBeChecked();
  // Nothing to report to a doctor: no clearance button.
  expect(screen.queryByRole("button", { name: "Bác sĩ đã đồng ý" })).toBeNull();
  // Pregnant or breastfeeding: the reminder to ask the prenatal doctor stays on the page.
  expect(screen.getByText(PREGNANCY_DOCTOR)).toBeInTheDocument();

  fireEvent.click(answer(PREGNANT, "Không"));
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  expect(await screen.findByText("Đã lưu.", {}, SLOW)).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "POST", "/api/screening")).toEqual([
    {
      answers: { ...ANSWERS, age: VN_YEAR - 1996, pregnantOrBreastfeeding: false },
      attestedClearance: false,
    },
  ]);
});

it("asks for every answer when there is no earlier one", async () => {
  setup(null, () => ({ status: "clear", limits: NONE }));
  renderAt("/cai-dat#suc-khoe");
  await screen.findByRole("group", { name: PREGNANT }, SLOW);
  expect(screen.getByRole("button", { name: "Lưu" })).toBeDisabled();
});

it("tells a cleared non-exerciser when the moderate limit ends, with no button that changes nothing", async () => {
  const notRegular = {
    ...ANSWERS,
    pregnantOrBreastfeeding: false,
    exercisesRegularly: false,
    knownDisease: true,
  };
  setup(
    {
      answers: notRegular,
      status: "clear",
      limits: { ...NONE, moderateOnly: true },
      attested: true,
    },
    () => ({ status: "clear", limits: { ...NONE, moderateOnly: true } }),
  );
  renderAt("/cai-dat#suc-khoe");
  expect(
    await screen.findByText(/tự hết khi ít nhất 8 trong 12 tuần/, {}, SLOW),
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Bác sĩ đã đồng ý" })).toBeNull();
});

it("says the moderate limit has ended once the log lifted it, though the saved answer still holds it", async () => {
  setup(
    {
      answers: {
        ...ANSWERS,
        pregnantOrBreastfeeding: false,
        exercisesRegularly: false,
        knownDisease: true,
      },
      status: "clear",
      limits: { ...NONE, moderateOnly: true },
      attested: true,
    },
    () => ({ status: "clear", limits: { ...NONE, moderateOnly: true } }),
    true,
  );
  renderAt("/cai-dat#suc-khoe");
  expect(await screen.findByText(/đã bỏ giới hạn mức vừa/, {}, SLOW)).toBeInTheDocument();
  expect(screen.queryByText(/nên Forge cho bạn tập ở mức vừa/)).toBeNull();
});

it("lifts the moderate limit with the doctor's clearance, and offers it right after a new diagnosis", async () => {
  const cleared = { ...ANSWERS, pregnantOrBreastfeeding: false };
  const fetchMock = setup(
    { answers: cleared, status: "clear", limits: NONE, attested: false },
    (b) =>
      b.attestedClearance
        ? { status: "clear", limits: NONE }
        : { status: "clear", limits: { ...NONE, moderateOnly: true } },
  );
  renderAt("/cai-dat#suc-khoe");
  const disease =
    "Bạn có được bác sĩ chẩn đoán bệnh tim mạch, chuyển hóa (như tiểu đường) hoặc bệnh thận không?";
  await screen.findByRole("group", { name: disease }, SLOW);
  fireEvent.click(answer(disease, "Có"));
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  const clear = await screen.findByRole("button", { name: "Bác sĩ đã đồng ý" }, SLOW);
  fireEvent.click(clear);
  await waitFor(() => expect(bodiesOf(fetchMock, "POST", "/api/screening")).toHaveLength(2));
  expect(bodiesOf(fetchMock, "POST", "/api/screening")[1]).toMatchObject({
    attestedClearance: true,
    answers: { knownDisease: true },
  });
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "Bác sĩ đã đồng ý" })).toBeNull(),
  );
});

it("keeps a clearance through an unrelated answer, and drops it on a new symptom", async () => {
  const known = { ...ANSWERS, knownDisease: true, pregnantOrBreastfeeding: false };
  const fetchMock = setup({ answers: known, status: "clear", limits: NONE, attested: true }, (b) =>
    b.attestedClearance
      ? { status: "clear", limits: NONE }
      : { status: "see_doctor", limits: NONE },
  );
  renderAt("/cai-dat#suc-khoe");
  await screen.findByRole("group", { name: PREGNANT }, SLOW);
  fireEvent.click(answer(PREGNANT, "Có"));
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  await waitFor(() => expect(bodiesOf(fetchMock, "POST", "/api/screening")).toHaveLength(1));
  expect(bodiesOf(fetchMock, "POST", "/api/screening")[0]).toMatchObject({
    attestedClearance: true,
  });
  await screen.findByText("Đã lưu.", {}, SLOW);

  const symptoms =
    "Gần đây bạn có bị đau tức ngực, khó thở bất thường, chóng mặt hoặc ngất khi gắng sức không?";
  fireEvent.click(answer(symptoms, "Có"));
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  await waitFor(() => expect(bodiesOf(fetchMock, "POST", "/api/screening")).toHaveLength(2));
  expect(bodiesOf(fetchMock, "POST", "/api/screening")[1]).toMatchObject({
    attestedClearance: false,
  });
  expect(await screen.findByText(/Bạn nên hỏi bác sĩ/, {}, SLOW)).toBeInTheDocument();
});
