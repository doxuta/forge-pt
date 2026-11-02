import { explainTopic, TOPIC_CARDS } from "@forge/content";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { WhySheet } from "../src/components/WhySheet.tsx";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { mockFetch, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };
/** The colour-standard hue a glyph is drawn in (styles.css). */
const hueOf = (el: Element | null | undefined) =>
  el?.getAttribute("class")?.match(/\b(?:text|bg)-(training|nutrition|sleep|body)\b/)?.[1];

function signIn() {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
}

it("sorts every card into five topics, and opens one from each list", async () => {
  signIn();
  // Only the login check answers: the library itself needs no network.
  mockFetch({ "/api/me": [200, { user: OWNER }] });
  renderAt("/thu-vien");
  expect(
    await screen.findByRole("heading", { level: 1, name: "Thư viện kiến thức" }),
  ).toBeInTheDocument();
  const grid = screen.getByRole("list", { name: "Chủ đề" });
  const tiles = within(grid).getAllByRole("link");
  // Each tile: the label, a one-line teaser, the count.
  expect(tiles.map((a) => a.querySelector("span > span")?.textContent)).toEqual([
    "Tập luyện",
    "Dinh dưỡng",
    "Thói quen",
    "Kỹ thuật và an toàn",
    "Cân nặng và cơ thể",
  ]);
  expect(within(grid).getByRole("link", { name: /^Dinh dưỡng/ })).toHaveTextContent(
    "Calo, đạm và chỉ tiêu mỗi ngày.",
  );
  // Each row is led by its topic's glyph in the topic's hue, before the label.
  expect(tiles.map((a) => hueOf(a.firstElementChild))).toEqual([
    "training",
    "nutrition",
    "sleep",
    "training",
    "body",
  ]);
  expect(tiles.every((a) => a.firstElementChild?.tagName === "svg")).toBe(true);
  // Today's reading card leads the page: one card-sized button, named Đọc tiếp, its title as the
  // description, its glyph and soft tile in one topic hue.
  const featured = screen.getAllByRole("region")[0] as HTMLElement;
  expect(featured).toBe(screen.getByRole("region", { name: "Bài đọc hôm nay" }));
  const today = TOPIC_CARDS[Math.floor(Date.now() / 86_400_000) % TOPIC_CARDS.length]!;
  const read = within(featured).getByRole("button", { name: "Đọc tiếp" });
  expect(within(featured).getAllByRole("button")).toEqual([read]);
  expect(read).toHaveAccessibleDescription(today.titleVi);
  expect(read.className).toContain("rounded-3xl");
  expect(within(read).getByText(today.titleVi).className).toContain("t-title3");
  const tile = read.querySelector("[aria-hidden] > svg")?.parentElement;
  expect(hueOf(tile)).toBeDefined();
  expect(tile?.className).toContain(`bg-${hueOf(tile)}/15`);
  // Its short line is the card's first sentence.
  expect(read).toHaveTextContent(today.bodyVi.split(". ")[0] as string);
  fireEvent.click(read);
  let sheet = await screen.findByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(within(sheet).getByText(today.titleVi)).toBeInTheDocument();
  fireEvent.click(within(sheet).getByRole("button", { name: "Đóng" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  // Every card is in exactly one topic: the counts add up to all 109.
  const counts = tiles.map((a) => Number(a.textContent?.match(/(\d+) thẻ$/)?.[1]));
  expect(counts.reduce((a, b) => a + b, 0)).toBe(109);

  fireEvent.click(within(grid).getByRole("link", { name: /^Dinh dưỡng/ }));
  expect(await screen.findByRole("heading", { level: 1, name: "Dinh dưỡng" })).toBeInTheDocument();
  const rules = screen.getByRole("region", { name: "Forge làm thế nào" });
  for (const b of within(rules).getAllByRole("button")) {
    expect(b.className).toContain("min-h-11");
    // Each rule row is led by the topic's glyph, in the topic's hue.
    expect(b.firstElementChild?.tagName).toBe("svg");
    expect(hueOf(b.firstElementChild)).toBe("nutrition");
  }
  fireEvent.click(within(rules).getByRole("button", { name: "Đạm mỗi ngày" }));
  sheet = await screen.findByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(
    within(sheet).getByRole("heading", { level: 3, name: "Đạm mỗi ngày" }),
  ).toBeInTheDocument();
  expect(
    within(sheet)
      .getAllByRole("link")
      .some((a) => a.getAttribute("href")?.startsWith("https://doi.org/")),
  ).toBe(true);
  fireEvent.click(within(sheet).getByRole("button", { name: "Đóng" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  cleanup();

  renderAt("/thu-vien?chuDe=thoi-quen");
  const reading = await screen.findByRole("region", { name: "Đọc thêm" });
  for (const b of within(reading).getAllByRole("button"))
    expect(hueOf(b.firstElementChild)).toBe("sleep");
  fireEvent.click(within(reading).getByRole("button", { name: "Bao lâu thì thành thói quen" }));
  sheet = await screen.findByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(within(sheet).getByText("Bao lâu thì thành thói quen")).toBeInTheDocument();
  for (const s of explainTopic("edu.habit.time_to_form")?.sources ?? [])
    expect(within(sheet).getByText(s.citation)).toBeInTheDocument();
});

it("shows read-more topics under a rule card", () => {
  const { unmount } = render(
    <WhySheet reasons={[{ ruleId: "checkin.ai_comment" }]} onClose={() => {}} />,
  );
  let sheet = screen.getByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(within(sheet).getByRole("heading", { name: "Đọc thêm" })).toBeInTheDocument();
  const summary = within(sheet).getByText("AI không tự tính số");
  expect(summary.tagName).toBe("SUMMARY");
  expect(summary.className).toContain("min-h-11");
  // Beside a rule card, read-more topics start closed.
  expect(summary.closest("details")).not.toHaveAttribute("open");
  unmount();

  // Explicit topics come first, a topic already listed is not repeated, an unknown id is skipped.
  const merged = render(
    <WhySheet
      reasons={[{ ruleId: "checkin.ai_comment" }]}
      topics={["edu.ai.data_sent", "edu.nope"]}
      onClose={() => {}}
    />,
  );
  sheet = screen.getByRole("dialog", { name: "Tìm hiểu thêm" });
  const titles = [...sheet.querySelectorAll("summary")].map((x) => x.textContent);
  expect(titles[0]).toBe("AI nhận dữ liệu gì");
  expect(titles.filter((t) => t === "AI nhận dữ liệu gì")).toHaveLength(1);
  expect(titles).toHaveLength(3);
  merged.unmount();

  const second = render(
    <WhySheet reasons={[]} topics={["edu.reminder.budget"]} onClose={() => {}} />,
  );
  sheet = screen.getByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(within(sheet).getByText("Forge chỉ nhắc khi cần")).toBeInTheDocument();
  // A lone topic starts open.
  expect(within(sheet).getByText("Forge chỉ nhắc khi cần").closest("details")).toHaveAttribute(
    "open",
  );
  expect(within(sheet).queryByText(/Không có điều chỉnh đặc biệt nào/)).not.toBeInTheDocument();
  second.unmount();

  render(<WhySheet reasons={[]} onClose={() => {}} />);
  sheet = screen.getByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(within(sheet).getByText(/Không có điều chỉnh đặc biệt nào/)).toBeInTheDocument();
  expect(within(sheet).queryByRole("heading", { name: "Đọc thêm" })).not.toBeInTheDocument();
});

it("folds a rule card's edge cases under Xem chi tiết, below its plain answer", () => {
  render(
    <WhySheet
      reasons={[{ ruleId: "checkin.calibrating", params: { readyFrom: "2026-11-23" } }]}
      onClose={() => {}}
    />,
  );
  const sheet = screen.getByRole("dialog", { name: "Tìm hiểu thêm" });
  const lead = within(sheet).getByText(/^Forge chưa chỉnh chỉ tiêu/);
  expect(lead.className).toContain("font-medium");
  expect(within(sheet).getByText(/sớm nhất từ thứ Hai 23\/11/)).toBeInTheDocument();
  const more = within(sheet).getByText("Xem chi tiết");
  expect(more.tagName).toBe("SUMMARY");
  expect(more.className).toContain("min-h-11");
  const details = more.closest("details")!;
  expect(details).not.toHaveAttribute("open");
  expect(details).toHaveTextContent("bỏ qua 7 ngày cân đầu");
});

it("leaves the library off Cài đặt: it is a tab of its own", async () => {
  signIn();
  mockFetch({ "/api/me": [200, { user: OWNER }] });
  renderAt("/cai-dat");
  await screen.findByRole("heading", { level: 1, name: "Cài đặt" });
  expect(screen.queryByRole("link", { name: "Thư viện kiến thức" })).toBeNull();
});

it("keeps the settings gear off a pushed topic page, and on the root tab", async () => {
  signIn();
  mockFetch({ "/api/me": [200, { user: OWNER }] });
  renderAt("/thu-vien?chuDe=thoi-quen");
  await screen.findByRole("button", { name: "Quay lại" });
  expect(screen.queryByRole("link", { name: "Cài đặt" })).toBeNull();
  cleanup();
  renderAt("/thu-vien");
  expect(await screen.findByRole("link", { name: "Cài đặt" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Quay lại" })).toBeNull();
});
