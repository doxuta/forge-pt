import type { PlannedExercise, PlannedSession, SyncOp } from "@forge/engine";
import { QueryClient } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { WhySheet } from "../src/components/WhySheet.tsx";
import { type ActiveSession, openUserDb } from "../src/data/db.ts";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { mockFetch, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };
const cacheOwner = () => localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));

const exercise = (
  itemKey: string,
  exerciseId: string,
  reasons: PlannedExercise["reasons"] = [],
): PlannedExercise => ({
  itemKey,
  exerciseId,
  role: "main",
  sets: [{ targetReps: [6, 10], targetRir: 2, loadKg: 60 }],
  restSec: 120,
  substitutes: [],
  reasons,
});

const planOf = (
  slotKey: string,
  nameVi: string,
  exercises: PlannedExercise[] = [exercise(`${slotKey}:0`, "barbell-bench-press")],
): PlannedSession => ({
  templateKey: "ul4",
  slotKey,
  nameVi,
  exercises,
  estimatedMinutes: 55,
  deload: false,
  reasons: [],
});

const UPPER_A = planOf("upper_a", "Thân trên A");
const LOWER_A = planOf("lower_a", "Thân dưới A", [exercise("lower_a:0", "barbell-back-squat")]);

async function outboxOps<K extends SyncOp["op"]>(op: K) {
  const rows = await openUserDb("u1").outbox.toArray();
  return rows.map((r) => r.op).filter((o): o is Extract<SyncOp, { op: K }> => o.op === op);
}

/** An upper_a session in progress, with the same plan cached; the gym has no signal. */
async function seedSession() {
  cacheOwner();
  const sessionId = crypto.randomUUID();
  const active: ActiveSession = {
    sessionId,
    slotKey: "upper_a",
    templateKey: "ul4",
    plan: UPPER_A,
    startedAt: "2026-10-28T01:00:00.000Z",
    logs: [],
    swaps: {},
    nextLoads: {},
    pendingPain: null,
    restStartedAt: null,
  };
  const db = openUserDb("u1");
  await db.activeSession.put(active, "current");
  await db.cachedPlan.put({ slotKey: "upper_a", plan: UPPER_A, fetchedAt: Date.now() }, "next");
  mockFetch({}); // every request rejects
  return sessionId;
}

const effortGroup = (dialog: HTMLElement, legend: string) =>
  within(within(dialog).getByRole("group", { name: legend }));

it("requires an effort score before saving the session", async () => {
  const sessionId = await seedSession();
  renderAt(`/tap/${sessionId}`);
  fireEvent.click(await screen.findByRole("button", { name: "Kết thúc buổi" }));
  // Asked first, so a stray tap never ends the session.
  fireEvent.click(screen.getByRole("button", { name: "Kết thúc và lưu" }));
  const sheet = screen.getByRole("dialog", { name: "Kết thúc buổi" });
  const save = within(sheet).getByRole("button", { name: "Lưu buổi tập" });
  expect(save).toBeDisabled();
  // Feeling and joint pain are optional: they alone never enable saving.
  fireEvent.click(within(sheet).getByRole("radio", { name: "Vừa" }));
  fireEvent.click(within(sheet).getByRole("radio", { name: "Không" }));
  expect(save).toBeDisabled();
  fireEvent.click(
    effortGroup(sheet, "Buổi tập nặng cỡ nào? (1–10)").getByRole("button", { name: "7" }),
  );
  expect(save).toBeEnabled();

  fireEvent.click(save);
  await waitFor(async () => expect(await outboxOps("session.finish")).toHaveLength(1));
  const [finish] = await outboxOps("session.finish");
  expect(finish).toMatchObject({ id: sessionId, srpe: 7, feeling: "ok", jointPain: false });
});

/** The + in Hôm nay's top bar, then its sport row. */
async function openSportLog() {
  fireEvent.click(await screen.findByRole("button", { name: "Ghi" }));
  fireEvent.click(await screen.findByRole("button", { name: "Ghi thể thao" }));
}

it("logs football as outdoor by default", async () => {
  cacheOwner();
  mockFetch({ "/api/sessions/next": [200, { slotKey: "upper_a", plan: UPPER_A }] });
  renderAt("/");
  await openSportLog();
  const sheet = screen.getByRole("dialog", { name: "Ghi buổi thể thao" });
  const outdoor = within(sheet).getByRole("checkbox", { name: "Ngoài trời" });
  const save = within(sheet).getByRole("button", { name: "Lưu buổi thể thao" });

  fireEvent.click(within(sheet).getByRole("radio", { name: "Cầu lông" }));
  expect(outdoor).not.toBeChecked();
  fireEvent.click(within(sheet).getByRole("radio", { name: "Đá bóng" }));
  expect(outdoor).toBeChecked();
  fireEvent.change(within(sheet).getByLabelText("Thời lượng (phút)"), { target: { value: "90" } });
  expect(save).toBeDisabled();
  fireEvent.click(effortGroup(sheet, "Nặng cỡ nào? (1–10)").getByRole("button", { name: "7" }));

  const before = Date.now();
  fireEvent.click(save);
  await waitFor(async () => expect(await outboxOps("sport.log")).toHaveLength(1));
  const [sport] = await outboxOps("sport.log");
  expect(sport).toMatchObject({ kind: "football", durationMin: 90, srpe: 7, outdoor: true });
  // startedAt defaults to now minus the duration.
  const started = Date.parse(sport?.startedAt ?? "");
  expect(started).toBeGreaterThanOrEqual(before - 90 * 60_000 - 1000);
  expect(started).toBeLessThanOrEqual(Date.now() - 90 * 60_000);
  await waitFor(() =>
    expect(screen.queryByRole("dialog", { name: "Ghi buổi thể thao" })).not.toBeInTheDocument(),
  );
});

it("starts a match logged later from the end time the user gives", async () => {
  cacheOwner();
  mockFetch({ "/api/sessions/next": [200, { slotKey: "upper_a", plan: UPPER_A }] });
  renderAt("/");
  await openSportLog();
  const sheet = screen.getByRole("dialog", { name: "Ghi buổi thể thao" });
  fireEvent.click(within(sheet).getByRole("radio", { name: "Đá bóng" }));
  fireEvent.change(within(sheet).getByLabelText("Thời lượng (phút)"), { target: { value: "90" } });
  fireEvent.click(effortGroup(sheet, "Nặng cỡ nào? (1–10)").getByRole("button", { name: "8" }));
  const ended = within(sheet).getByLabelText("Kết thúc lúc");
  const save = within(sheet).getByRole("button", { name: "Lưu buổi thể thao" });

  // A time in the future is refused.
  fireEvent.change(ended, { target: { value: "2999-01-01T20:30" } });
  expect(save).toBeDisabled();
  expect(within(sheet).getByText("Giờ kết thúc không được ở tương lai.")).toBeInTheDocument();

  // Last night 20:30 local, 90 minutes: it started at 19:00.
  const y = new Date(Date.now() - 86_400_000);
  const day = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, "0")}-${String(y.getDate()).padStart(2, "0")}`;
  fireEvent.change(ended, { target: { value: `${day}T20:30` } });
  fireEvent.click(save);
  await waitFor(async () => expect(await outboxOps("sport.log")).toHaveLength(1));
  const [sport] = await outboxOps("sport.log");
  expect(sport?.startedAt).toBe(new Date(`${day}T19:00`).toISOString());
});

it("refreshes the next session after logging football", async () => {
  cacheOwner();
  let nextCalls = 0;
  const fetchMock = mockFetch({
    "/api/sessions/next": () => {
      nextCalls++;
      // The refetch after the match fails, so only the cleared cache keeps lower_a away.
      if (nextCalls > 1) throw new TypeError("Failed to fetch");
      return [200, { slotKey: "lower_a", plan: LOWER_A }];
    },
  });
  renderAt("/");
  expect(
    await screen.findByRole("heading", { name: "Buổi tiếp theo: Thân dưới A" }),
  ).toBeInTheDocument();
  const db = openUserDb("u1");
  expect((await db.cachedPlan.get("next"))?.slotKey).toBe("lower_a");

  await openSportLog();
  const sheet = screen.getByRole("dialog", { name: "Ghi buổi thể thao" });
  fireEvent.click(within(sheet).getByRole("radio", { name: "Đá bóng" }));
  fireEvent.change(within(sheet).getByLabelText("Thời lượng (phút)"), { target: { value: "90" } });
  fireEvent.click(effortGroup(sheet, "Nặng cỡ nào? (1–10)").getByRole("button", { name: "8" }));
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu buổi thể thao" }));

  expect(
    await screen.findByText("Chưa có kế hoạch buổi tiếp theo. Cần mạng để tải."),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("heading", { name: "Buổi tiếp theo: Thân dưới A" }),
  ).not.toBeInTheDocument();
  expect(await db.cachedPlan.get("next")).toBeUndefined();
  // The normal plan only: each load also asks for the 25-minute one (?minutes=25).
  expect(
    fetchMock.mock.calls.filter(([input]) => String(input) === "/api/sessions/next"),
  ).toHaveLength(2);
});

it("does not show the finished session again when offline", async () => {
  const sessionId = await seedSession();
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(["sessions", "next"], {
    slotKey: "upper_a",
    plan: UPPER_A,
    savedAt: null,
  });
  const { router } = renderAt(`/tap/${sessionId}`, queryClient);
  fireEvent.click(await screen.findByRole("button", { name: "Kết thúc buổi" }));
  // Asked first, so a stray tap never ends the session.
  fireEvent.click(screen.getByRole("button", { name: "Kết thúc và lưu" }));
  const sheet = screen.getByRole("dialog", { name: "Kết thúc buổi" });
  fireEvent.click(
    effortGroup(sheet, "Buổi tập nặng cỡ nào? (1–10)").getByRole("button", { name: "6" }),
  );
  fireEvent.click(within(sheet).getByRole("button", { name: "Lưu buổi tập" }));

  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  expect(
    await screen.findByText("Chưa có kế hoạch buổi tiếp theo. Cần mạng để tải."),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("heading", { name: "Buổi tiếp theo: Thân trên A" }),
  ).not.toBeInTheDocument();
  const db = openUserDb("u1");
  expect(await db.activeSession.get("current")).toBeUndefined();
  expect(await db.cachedPlan.get("next")).toBeUndefined();
  const [finish] = await outboxOps("session.finish");
  expect(finish).toMatchObject({ id: sessionId, srpe: 6, feeling: null, jointPain: null });
});

it("renders the evidence card and a DOI link", () => {
  render(
    <WhySheet
      reasons={[
        { ruleId: "progression.double", params: { from: 80, to: 82.5 } },
        { ruleId: "progression.decrease", params: { from: 80, to: 76 } },
      ]}
      onClose={() => {}}
    />,
  );
  const sheet = screen.getByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(within(sheet).getByRole("heading", { name: "Tìm hiểu thêm" })).toBeInTheDocument();
  expect(within(sheet).getByText("Tăng tạ")).toBeInTheDocument();
  expect(within(sheet).getByText(/Mức tạ tăng từ 80 kg lên 82.5 kg/)).toBeInTheDocument();
  const [link] = within(sheet).getAllByRole("link");
  expect(link?.getAttribute("href")).toMatch(/^https:\/\/doi\.org\//);
  // Strength labels of the two rule cards only, not of the "Đọc thêm" topics below them.
  const strengths = within(sheet)
    .getAllByRole("heading", { level: 3 })
    .flatMap((h) =>
      within(h.closest("section") as HTMLElement)
        .queryAllByText(/^Bằng chứng: /)
        .map((e) => e.textContent),
    );
  expect(strengths).toContain("Bằng chứng: vừa");
  // A Forge heuristic has no link and no evidence line: its citation says Forge chose it.
  expect(strengths).not.toContain("Bằng chứng: quy ước tự đặt");
  expect(
    within(sheet).getAllByText(/^Forge tự chọn mức này, chưa có nghiên cứu riêng: /).length,
  ).toBeGreaterThan(0);
});

it("shows exercise-level reasons in Cách Forge chọn buổi tập này", async () => {
  cacheOwner();
  const double = { ruleId: "progression.double" as const, params: { from: 60, to: 62.5 } };
  const plan = planOf("upper_a", "Thân trên A", [
    exercise("upper_a:0", "barbell-bench-press", [double]),
    // The same rule and params, keys in another order: shown once.
    exercise("upper_a:1", "barbell-row", [
      { ruleId: "progression.double", params: { to: 62.5, from: 60 } },
    ]),
  ]);
  mockFetch({ "/api/sessions/next": [200, { slotKey: "upper_a", plan }] });
  renderAt("/");
  fireEvent.click(await screen.findByRole("button", { name: "Cách Forge chọn buổi tập này" }));
  const sheet = screen.getByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(within(sheet).getAllByText("Tăng tạ")).toHaveLength(1);
  const [link] = within(sheet).getAllByRole("link");
  expect(link?.getAttribute("href")).toMatch(/^https:\/\/doi\.org\//);
});

it("names the exercises each near-identical card is about", async () => {
  cacheOwner();
  const plan = planOf("upper_a", "Thân trên A", [
    exercise("upper_a:0", "barbell-bench-press", [{ ruleId: "rir.target", params: { rir: 2 } }]),
    exercise("upper_a:1", "dumbbell-lateral-raise", [{ ruleId: "rir.target", params: { rir: 1 } }]),
    exercise("upper_a:2", "barbell-row", [{ ruleId: "rir.target", params: { rir: 2 } }]),
  ]);
  mockFetch({ "/api/sessions/next": [200, { slotKey: "upper_a", plan }] });
  renderAt("/");
  fireEvent.click(await screen.findByRole("button", { name: "Cách Forge chọn buổi tập này" }));
  const sheet = screen.getByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(within(sheet).getAllByText("Còn dư mấy lần (RIR)")).toHaveLength(2);
  expect(
    within(sheet).getByText("Bài: Đẩy ngực thanh đòn ghế phẳng, Kéo thanh đòn gập người"),
  ).toBeInTheDocument();
  expect(within(sheet).getByText("Bài: Nâng tạ đơn sang ngang")).toBeInTheDocument();
});

it("opens an exercise's reasons from its Tìm hiểu thêm on the session screen", async () => {
  cacheOwner();
  const plan = planOf("upper_a", "Thân trên A", [
    exercise("upper_a:0", "barbell-bench-press", [{ ruleId: "rir.target", params: { rir: 2 } }]),
  ]);
  const sessionId = crypto.randomUUID();
  await openUserDb("u1").activeSession.put(
    {
      sessionId,
      slotKey: "upper_a",
      templateKey: "ul4",
      plan,
      startedAt: "2026-10-28T01:00:00.000Z",
      logs: [],
      swaps: {},
      nextLoads: {},
      pendingPain: null,
      restStartedAt: null,
    },
    "current",
  );
  mockFetch({});
  renderAt(`/tap/${sessionId}?bai=${encodeURIComponent(plan.exercises[0]?.itemKey ?? "")}`);
  fireEvent.click(
    await screen.findByRole("button", {
      name: "Cách Forge xếp bài Đẩy ngực thanh đòn ghế phẳng",
    }),
  );
  const sheet = screen.getByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(within(sheet).getByText("Còn dư mấy lần (RIR)")).toBeInTheDocument();
  expect(within(sheet).getByText(/Mục tiêu của bài này là còn dư 2 lần/)).toBeInTheDocument();
});

it("puts every list in a sheet on the sheet's own card colour", async () => {
  const { App } = await import("konsta/react");
  const { Choice } = await import("../src/components/onboarding/Choice.tsx");
  const { ModalSheet } = await import("../src/components/ModalSheet.tsx");
  const options = [
    ["a", "Một"],
    ["b", "Hai"],
  ] as const;
  const choice = <Choice legend="Chọn" name="x" options={options} value="a" onChange={() => {}} />;
  const listClass = (root: HTMLElement) => root.querySelector(".k-list")?.className ?? "";
  // In dark mode the sheet and a plain list share one colour: the list needs its own card.
  const sheet = render(
    <App theme="ios">
      <ModalSheet label="Hộp" onClose={() => {}}>
        {choice}
      </ModalSheet>
    </App>,
  );
  expect(listClass(sheet.baseElement)).toContain("bg-sheet-card");
  sheet.unmount();
  const page = render(<App theme="ios">{choice}</App>);
  expect(listClass(page.baseElement)).not.toContain("bg-sheet-card");
});

describe("the sport sheet stops what the server would refuse, and takes a log back", () => {
  const local = (d: Date) => {
    const two = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
  };
  const LOGGED = {
    id: "11111111-1111-4111-8111-111111111111",
    kind: "football",
    // Started two hours ago, 600 minutes long (a typo for 60): it reaches eight hours ahead.
    startedAt: new Date(Date.now() - 2 * 3_600_000).toISOString(),
    durationMin: 600,
  };
  async function open(sports: unknown[] = []) {
    cacheOwner();
    const fetchMock = mockFetch({
      "/api/sessions/next": [200, { slotKey: "upper_a", plan: UPPER_A }],
      "/api/sports": [200, { sports }],
    });
    renderAt("/");
    await openSportLog();
    const sheet = screen.getByRole("dialog", { name: "Ghi buổi thể thao" });
    fireEvent.click(within(sheet).getByRole("radio", { name: "Đá bóng" }));
    fireEvent.change(within(sheet).getByLabelText("Thời lượng (phút)"), {
      target: { value: "60" },
    });
    fireEvent.click(effortGroup(sheet, "Nặng cỡ nào? (1–10)").getByRole("button", { name: "7" }));
    return {
      sheet,
      fetchMock,
      save: within(sheet).getByRole("button", { name: "Lưu buổi thể thao" }),
    };
  }

  it("refuses a match that started over a week ago before saving, by its start", async () => {
    const { sheet, save } = await open();
    const ended = within(sheet).getByLabelText("Kết thúc lúc");
    // Ended 6 days and 23.5 hours ago, one hour long: it started over a week ago.
    fireEvent.change(ended, {
      target: { value: local(new Date(Date.now() - (7 * 24 - 0.5) * 3_600_000)) },
    });
    expect(within(sheet).getByRole("alert")).toHaveTextContent(
      "Đã quá một tuần nên không ghi được nữa.",
    );
    expect(save).toBeDisabled();
    fireEvent.change(ended, { target: { value: local(new Date(Date.now() - 6 * 86_400_000)) } });
    expect(within(sheet).queryByRole("alert")).toBeNull();
    expect(save).toBeEnabled();
    expect(await outboxOps("sport.log")).toEqual([]);
  });

  it("refuses the same hours twice, and clears once the first is deleted", async () => {
    const { sheet, save } = await open([LOGGED]);
    expect(await within(sheet).findByText("Đá bóng, 600 phút")).toBeInTheDocument();
    expect(within(sheet).getByRole("alert")).toHaveTextContent("Trùng giờ với buổi đã ghi");
    expect(save).toBeDisabled();

    // Deleting asks once, and can be called off.
    fireEvent.click(within(sheet).getByRole("button", { name: "Xoá Đá bóng, 600 phút" }));
    expect(within(sheet).getByText("Xoá Đá bóng, 600 phút?")).toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole("button", { name: "Huỷ" }));
    expect(await outboxOps("sport.delete")).toEqual([]);

    fireEvent.click(within(sheet).getByRole("button", { name: "Xoá Đá bóng, 600 phút" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Xoá buổi này" }));
    await waitFor(async () =>
      expect(await outboxOps("sport.delete")).toEqual([{ op: "sport.delete", id: LOGGED.id }]),
    );
    expect(within(sheet).queryByText("Đá bóng, 600 phút")).toBeNull();
    expect(within(sheet).queryByRole("alert")).toBeNull();
    expect(save).toBeEnabled();
  });
});
