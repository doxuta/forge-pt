import { DONE, type YearView } from "@forge/engine";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { YearGrid } from "../src/components/YearGrid.tsx";
import { mockFetch } from "./utils.tsx";

const show = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <YearGrid />
    </QueryClientProvider>,
  );

it("names today, then the day of the cell tapped", async () => {
  // Three weeks from Monday 2026-11-02 to Wednesday 2026-11-18.
  const days = new Array<number>(17).fill(0);
  days[16] = DONE.weigh | DONE.eat;
  days[5] = DONE.train;
  const view: YearView = { start: "2026-11-02", days };
  mockFetch({ "/api/progress/year": [200, view] });
  const { container } = show();

  expect(await screen.findByRole("status")).toHaveTextContent("Hôm nay: cân, ăn");
  expect(
    screen.getByRole("img", { name: "Lưới 3 tuần gần đây: 2 ngày có ghi hoặc tập." }),
  ).toBeInTheDocument();
  const cells = container.querySelectorAll("[data-i]");
  expect(cells).toHaveLength(17);
  fireEvent.click(cells[5] as Element);
  expect(screen.getByRole("status")).toHaveTextContent("T7 07/11: tập");
  fireEvent.click(cells[0] as Element);
  expect(screen.getByRole("status")).toHaveTextContent("T2 02/11: chưa có gì");
});

it("shows nothing when the grid cannot be read", async () => {
  mockFetch({});
  const { container } = show();
  await Promise.resolve();
  expect(container).toBeEmptyDOMElement();
});
