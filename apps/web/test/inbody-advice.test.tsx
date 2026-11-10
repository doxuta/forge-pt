import {
  compareScans,
  evaluateInBody,
  type FocusView,
  type InBodyAdvice,
  type InBodyScan,
} from "@forge/engine";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { AdviceCard } from "../src/components/inbody/InBodyCards.tsx";
import { setLangForTest } from "../src/lib/i18n.ts";
import { mockFetch } from "./utils.tsx";

// Đánh giá on the InBody page (addendum §17.3 item 6): its "Tập trung" line is the analysis's
// priorities, enforced by the program, never the scan's own unenforced list.
const ADVICE: InBodyAdvice = {
  headlineVi: "Cơ tay thấp hơn chân.",
  headlineEn: "Your arms trail your legs.",
  lines: [],
  focus: ["biceps", "triceps", "side_delts", "rear_delts"],
};
const focus = (over: Partial<FocusView> = {}): FocusView => ({
  mode: "owner",
  muscles: [],
  candidates: [],
  pending: [],
  placements: [],
  excluded: [],
  ...over,
});
const row = (muscle: FocusView["muscles"][number]["muscle"]) => ({
  muscle,
  source: "owner" as const,
  since: "2026-11-04",
  dose: 2 as const,
  base: 10,
  target: 14,
  planned: 12,
  unmet: 0,
  points: 0,
  signals: [],
  caughtUp: false,
});

afterEach(() => setLangForTest("vi"));

function show(
  analysis: [number, unknown],
  { advice = ADVICE, hidden = false }: { advice?: InBodyAdvice; hidden?: boolean } = {},
) {
  mockFetch({ "/api/body/analysis": analysis });
  const root = createRootRoute({
    component: () => (
      <>
        <AdviceCard advice={advice} hidden={hidden} />
        <Outlet />
      </>
    ),
  });
  const page = createRoute({
    getParentRoute: () => root,
    path: "/phan-tich",
    component: () => <h1>Phân tích cơ thể</h1>,
  });
  const index = createRoute({ getParentRoute: () => root, path: "/inbody" });
  const router = createRouter({
    routeTree: root.addChildren([page, index]),
    history: createMemoryHistory({ initialEntries: ["/inbody"] }),
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

const card = async () => within(await screen.findByRole("region", { name: /Đánh giá|Assessment/ }));
/** A line's whole text, read from the sheet its "Xem cách tính" opens (then closed again). */
async function full(c: Awaited<ReturnType<typeof card>>, title: string) {
  fireEvent.click(c.getByRole("button", { name: `Xem cách tính: ${title}` }));
  const sheet = await screen.findByRole("dialog", { name: title });
  const text = sheet.textContent ?? "";
  fireEvent.click(within(sheet).getByRole("button", { name: "Đóng" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: title })).toBeNull());
  return text;
}

it("names the analysis's priorities, in their placement order, and leads to the analysis", async () => {
  const router = show([
    200,
    { analysis: {}, focus: focus({ muscles: [row("triceps"), row("biceps"), row("chest")] }) },
  ]);
  const c = await card();
  await waitFor(() =>
    expect(c.getByText("Tập trung").parentElement).toHaveTextContent(
      "Tập trung: Tay sau, tay trước, ngực",
    ),
  );
  // Never the scan's own list (vai giữa, vai sau were never enforced).
  expect(c.queryByText(/vai giữa/)).toBeNull();
  fireEvent.click(c.getByRole("link", { name: "Xem phân tích đầy đủ" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/phan-tich"));
});

it("says when nothing is a priority, and when priorities are off", async () => {
  show([200, { analysis: {}, focus: focus({ mode: "auto" }) }]);
  const c = await card();
  await waitFor(() =>
    expect(c.getByText("Tập trung").parentElement).toHaveTextContent(
      "Tập trung: chưa có nhóm ưu tiên",
    ),
  );
});

it("says priorities are off when the owner turned them off", async () => {
  show([200, { analysis: {}, focus: focus({ mode: "off" }) }]);
  const c = await card();
  await waitFor(() =>
    expect(c.getByText("Tập trung").parentElement).toHaveTextContent("Tập trung: đã tắt ưu tiên"),
  );
});

it("keeps only the link while the analysis cannot be read", async () => {
  show([500, { error: "internal" }]);
  const c = await card();
  expect(c.getByRole("link", { name: "Xem phân tích đầy đủ" })).toHaveAttribute(
    "href",
    "/phan-tich",
  );
  await new Promise((r) => setTimeout(r, 50));
  expect(c.queryByText("Tập trung")).toBeNull();
});

it("speaks English when English is on", async () => {
  setLangForTest("en");
  show([200, { analysis: {}, focus: focus({ muscles: [row("triceps"), row("chest")] }) }]);
  const c = await card();
  await waitFor(() =>
    expect(c.getByText("Focus").parentElement).toHaveTextContent("Focus: Triceps, chest"),
  );
  expect(c.getByRole("link", { name: "See the full analysis" })).toBeInTheDocument();
});

// The reading itself comes from the engine: the owner's two scans, in the words both screens share.
const limb = (kg: number, pct: number) => ({ kg, pct });
const OWNER_SCAN: InBodyScan = {
  id: "nov",
  measuredAt: "2026-11-03T20:19:00+07:00",
  device: "InBody270",
  weightKg: 56.1,
  smmKg: 28.5,
  pbf: 9.9,
  bodyFatKg: 5.6,
  totalBodyWaterL: null,
  proteinKg: null,
  mineralKg: null,
  fatFreeKg: 50.5,
  bmrKcal: null,
  visceralLevel: 1,
  waistHip: null,
  score: null,
  smi: 7.4,
  lean: {
    rightArm: limb(2.63, 98.4),
    leftArm: limb(2.71, 101.5),
    trunk: limb(22.6, 106.3),
    rightLeg: limb(8.32, 112.1),
    leftLeg: limb(8.21, 110.7),
  },
  fat: null,
};
const APRIL_SCAN: InBodyScan = {
  ...OWNER_SCAN,
  id: "apr",
  measuredAt: "2026-04-22T16:14:00+07:00",
  device: null,
  weightKg: 57,
  smmKg: 29.9,
  pbf: 7.2,
  bodyFatKg: null,
  fatFreeKg: null,
  visceralLevel: null,
  smi: null,
  lean: null,
};
const reading = (scans: InBodyScan[]) =>
  evaluateInBody(
    scans,
    { sex: "male", age: 23, heightCm: 172, goal: "gain", proteinGPerKg: 2 },
    compareScans({ scans, girths: {}, lifts: [] }),
  ) as InBodyAdvice;
const OWNER_READING = reading([APRIL_SCAN, OWNER_SCAN]);
// Not the owner, whose arms are 3 % apart: a built case, 3.2 against 2.63 kg.
const UNEVEN_READING = reading([
  {
    ...OWNER_SCAN,
    lean: { ...(OWNER_SCAN.lean as NonNullable<InBodyScan["lean"]>), leftArm: limb(3.2, 101.5) },
  },
]);

it("shows the owner's change and arm gap as maybes, the sides as even", async () => {
  show([200, { analysis: {}, focus: focus() }], { advice: OWNER_READING });
  const c = await card();
  expect(c.getByText("Vài chỉ số nên theo dõi thêm.")).toBeInTheDocument();
  expect(c.getByText("Có thể đã giảm một ít cơ, chưa chắc")).toBeInTheDocument();
  // The card shows each line's first sentence; the doubt and the way on are in its sheet.
  expect(c.queryByText(/Hai lần đo khác giờ, nên chưa chắc là thật\./)).toBeNull();
  expect(await full(c, "Có thể đã giảm một ít cơ, chưa chắc")).toMatch(
    /Hai lần đo khác giờ, nên chưa chắc là thật\./,
  );
  expect(c.getByText("Có thể tay đang kém chân")).toBeInTheDocument();
  expect(await full(c, "Có thể tay đang kém chân")).toMatch(/xem phần ưu tiên ở Phân tích cơ thể/);
  expect(c.getByText("Cơ tay chân ở mức trung bình")).toBeInTheDocument();
  expect(c.queryByText(/sát mức thấp/)).toBeNull();
  // §15 item 4: arms 2.95 % apart, legs 1 %: no line.
  expect(c.queryByText(/Hai bên trái phải/)).toBeNull();
});

it("shows a marked left-right gap as a share", async () => {
  show([200, { analysis: {}, focus: focus() }], { advice: UNEVEN_READING });
  const c = await card();
  // 3.2 against 2.63 kg is 17.8 % apart, past the 10 that marks it.
  expect(c.getByText("Hai bên trái phải lệch nhiều")).toBeInTheDocument();
  expect(c.getByText(/tay phải 2,63 kg, lệch khoảng 18%/)).toBeInTheDocument();
});

it("keeps the doubt and drops the figures while numbers are hidden", async () => {
  show([200, { analysis: {}, focus: focus() }], { advice: OWNER_READING, hidden: true });
  const c = await card();
  expect(c.getByText("Có thể đã giảm một ít cơ, chưa chắc")).toBeInTheDocument();
  expect(c.getByText(/Hai lần đo khác giờ, nên chưa chắc là thật\./)).toBeInTheDocument();
  expect(c.queryByText(/29,9/)).toBeNull();
  expect(c.queryByText(/2,4 kg/)).toBeNull();
  expect(c.queryByText(/± 0,7/)).toBeNull();
});

it("keeps the figures out of a marked gap while numbers are hidden", async () => {
  show([200, { analysis: {}, focus: focus() }], { advice: UNEVEN_READING, hidden: true });
  const c = await card();
  expect(c.getByText("Hai bên trái phải lệch nhiều")).toBeInTheDocument();
  expect(c.queryByText(/18%/)).toBeNull();
});
