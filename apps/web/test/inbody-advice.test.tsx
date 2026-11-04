import type { FocusView, InBodyAdvice } from "@forge/engine";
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

function show(analysis: [number, unknown]) {
  mockFetch({ "/api/body/analysis": analysis });
  const root = createRootRoute({
    component: () => (
      <>
        <AdviceCard advice={ADVICE} hidden={false} />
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
