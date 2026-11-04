import { CARDS, explainTopic, TOPIC_CARDS } from "@forge/content";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { WhySheet } from "../src/components/WhySheet.tsx";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { setLangForTest } from "../src/lib/i18n.ts";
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
  // Every card is in exactly one topic: the counts add up to all of them.
  const counts = tiles.map((a) => Number(a.textContent?.match(/(\d+) thẻ$/)?.[1]));
  expect(counts.reduce((a, b) => a + b, 0)).toBe(CARDS.length + TOPIC_CARDS.length);

  fireEvent.click(within(grid).getByRole("link", { name: /^Dinh dưỡng/ }));
  expect(await screen.findByRole("heading", { level: 1, name: "Dinh dưỡng" })).toBeInTheDocument();
  const rules = screen.getByRole("region", { name: "Cách Forge làm" });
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
  expect(within(sheet).queryByText(/Không có gì thay đổi/)).not.toBeInTheDocument();
  second.unmount();

  render(<WhySheet reasons={[]} onClose={() => {}} />);
  sheet = screen.getByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(within(sheet).getByText(/Không có gì thay đổi/)).toBeInTheDocument();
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

it("reaches the library from Cài đặt, now that InBody has its tab", async () => {
  signIn();
  mockFetch({ "/api/me": [200, { user: OWNER }] });
  renderAt("/cai-dat");
  await screen.findByRole("heading", { level: 1, name: "Cài đặt" });
  expect(screen.getByRole("link", { name: "Thư viện kiến thức" })).toHaveAttribute(
    "href",
    "/thu-vien",
  );
});

it("is a pushed page now: a way back and no settings gear, on the root and on a topic", async () => {
  signIn();
  mockFetch({ "/api/me": [200, { user: OWNER }] });
  renderAt("/thu-vien?chuDe=thoi-quen");
  await screen.findByRole("button", { name: "Quay lại" });
  expect(screen.queryByRole("link", { name: "Cài đặt" })).toBeNull();
  cleanup();
  renderAt("/thu-vien");
  expect(await screen.findByRole("button", { name: "Quay lại" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Cài đặt" })).toBeNull();
});

const MARKS = /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;
/** MARKS without à á è é ì í ò ó ù ú, which author names carry too (Morán-Navarro, Bélanger-Gravel). */
const VI_ONLY = /[ăâđêôơưạảãầấậẩẫằắặẳẵẹẻẽềếệểễịỉĩọỏõồốộổỗờớợởỡụủũừứựửữỳýỵỷỹ]/i;

/**
 * No Vietnamese left in an open sheet: none at all in its own words, and none but an author's
 * accented name in its source lists (citation and evidence lines).
 */
function expectEnglishSheet(sheet: HTMLElement) {
  const block = sheet.querySelector(".k-block")?.cloneNode(true) as HTMLElement;
  const lists = [...block.querySelectorAll("ul")].map((ul) => {
    ul.remove();
    return ul.textContent ?? "";
  });
  expect(block.textContent).not.toMatch(MARKS);
  for (const list of lists) expect(list).not.toMatch(VI_ONLY);
}

it("speaks English in the library and the explanation sheet", async () => {
  setLangForTest("en");
  try {
    signIn();
    mockFetch({ "/api/me": [200, { user: OWNER }] });
    renderAt("/thu-vien");
    expect(
      await screen.findByRole("heading", { level: 1, name: "Knowledge library" }),
    ).toBeInTheDocument();
    const grid = screen.getByRole("list", { name: "Topics" });
    expect(within(grid).getByRole("link", { name: /^Nutrition/ })).toHaveTextContent(
      "Calories, protein and daily targets.",
    );
    expect(grid.textContent).toMatch(/\d+ cards/);
    const featured = screen.getByRole("region", { name: "Today's read" });
    const today = TOPIC_CARDS[Math.floor(Date.now() / 86_400_000) % TOPIC_CARDS.length]!;
    expect(within(featured).getByText(today.titleEn ?? "")).toBeInTheDocument();
    // The topic list, the featured card and the sheet are the library's own; the tab bar is not.
    for (const el of [grid, featured]) expect(el.textContent).not.toMatch(MARKS);
    fireEvent.click(within(featured).getByRole("button", { name: "Read on" }));
    let sheet = await screen.findByRole("dialog", { name: "Learn more" });
    expectEnglishSheet(sheet);
    fireEvent.click(within(sheet).getAllByRole("button")[0] as HTMLElement);
    cleanup();

    renderAt("/thu-vien?chuDe=thoi-quen");
    expect(await screen.findByRole("heading", { level: 1, name: "Habits" })).toBeInTheDocument();
    const reading = await screen.findByRole("region", { name: "Read more" });
    fireEvent.click(within(reading).getByRole("button", { name: "How long a habit takes" }));
    sheet = await screen.findByRole("dialog", { name: "Learn more" });
    expect(within(sheet).getByText("How long a habit takes")).toBeInTheDocument();
    expectEnglishSheet(sheet);
    cleanup();

    // A rule card fills its English sentences with English params, its citations and evidence too.
    render(
      <WhySheet
        reasons={[{ ruleId: "checkin.calibrating", params: { readyFrom: "2026-11-23" } }]}
        onClose={() => {}}
      />,
    );
    sheet = screen.getByRole("dialog", { name: "Learn more" });
    expect(within(sheet).getByText("See details").tagName).toBe("SUMMARY");
    expect(sheet.querySelector(".k-block")?.textContent).toMatch(/Nov 23/);
    expectEnglishSheet(sheet);
    cleanup();

    // A rule for one lift names it in the singular, for two in the plural.
    const bench = { ruleId: "rir.target", params: { rir: 2 } } as const;
    render(
      <WhySheet
        reasons={[]}
        labelled={[{ label: "Barbell Bench Press", reasons: [bench] }]}
        onClose={() => {}}
      />,
    );
    expect(screen.getByText("Exercise: Barbell Bench Press")).toBeInTheDocument();
    cleanup();
    render(
      <WhySheet
        reasons={[]}
        labelled={[
          { label: "Barbell Bench Press", reasons: [bench] },
          { label: "Pull-Up", reasons: [bench] },
        ]}
        onClose={() => {}}
      />,
    );
    expect(screen.getByText("Exercises: Barbell Bench Press, Pull-Up")).toBeInTheDocument();
  } finally {
    setLangForTest("vi");
  }
});

it("gives every card and every citation with Vietnamese words an English line", () => {
  for (const c of CARDS) {
    for (const line of [c.titleEn, c.bodyEn]) expect(line, c.ruleId).toBeTruthy();
    if (c.detailVi) expect(c.detailEn, c.ruleId).toBeTruthy();
  }
  for (const c of TOPIC_CARDS) {
    expect(c.titleEn, c.topicId).toBeTruthy();
    expect(c.bodyEn, c.topicId).toBeTruthy();
    expect(`${c.titleEn} ${c.bodyEn}`, c.topicId).not.toMatch(MARKS);
  }
  // A citation with Vietnamese words needs its English; an author's accented name alone does not.
  for (const s of [...CARDS, ...TOPIC_CARDS].flatMap((c) => c.sources))
    if (VI_ONLY.test(s.citation)) {
      expect(s.citationEn, s.citation).toBeTruthy();
      expect(s.citationEn, s.citation).not.toMatch(VI_ONLY);
    }
});
