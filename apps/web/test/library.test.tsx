import { explainTopic } from "@forge/content";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { WhySheet } from "../src/components/WhySheet.tsx";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { mockFetch, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };

function signIn() {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
}

it("lists every card and opens one", async () => {
  signIn();
  // Only the login check answers: the library itself needs no network.
  mockFetch({ "/api/me": [200, { user: OWNER }] });
  renderAt("/thu-vien");
  expect(
    await screen.findByRole("heading", { level: 1, name: "Thư viện “Vì sao?”" }),
  ).toBeInTheDocument();
  const rules = screen.getByRole("region", { name: "Quy tắc Forge đang dùng" });
  const topics = screen.getByRole("region", { name: "Đọc thêm" });
  const buttons = [
    ...within(rules).getAllByRole("button"),
    ...within(topics).getAllByRole("button"),
  ];
  expect(buttons).toHaveLength(106);
  for (const b of buttons) expect(b.className).toContain("min-h-11");
  expect(within(topics).getByRole("heading", { name: "Thói quen" })).toBeInTheDocument();

  fireEvent.click(within(rules).getByRole("button", { name: "Đạm mỗi ngày" }));
  let sheet = await screen.findByRole("dialog", { name: "Vì sao?" });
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

  fireEvent.click(within(topics).getByRole("button", { name: "Bao lâu thì thành thói quen" }));
  sheet = await screen.findByRole("dialog", { name: "Vì sao?" });
  expect(within(sheet).getByText("Bao lâu thì thành thói quen")).toBeInTheDocument();
  for (const s of explainTopic("edu.habit.time_to_form")?.sources ?? [])
    expect(within(sheet).getByText(s.citation)).toBeInTheDocument();
});

it("shows read-more topics under a rule card", () => {
  const { unmount } = render(
    <WhySheet reasons={[{ ruleId: "checkin.ai_comment" }]} onClose={() => {}} />,
  );
  let sheet = screen.getByRole("dialog", { name: "Vì sao?" });
  expect(within(sheet).getByRole("heading", { name: "Đọc thêm" })).toBeInTheDocument();
  const summary = within(sheet).getByText("Vì sao AI không tự tính số");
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
  sheet = screen.getByRole("dialog", { name: "Vì sao?" });
  const titles = [...sheet.querySelectorAll("summary")].map((x) => x.textContent);
  expect(titles[0]).toBe("AI nhận dữ liệu gì");
  expect(titles.filter((t) => t === "AI nhận dữ liệu gì")).toHaveLength(1);
  expect(titles).toHaveLength(3);
  merged.unmount();

  const second = render(
    <WhySheet reasons={[]} topics={["edu.reminder.budget"]} onClose={() => {}} />,
  );
  sheet = screen.getByRole("dialog", { name: "Vì sao?" });
  expect(within(sheet).getByText("Vì sao Forge nhắc ít")).toBeInTheDocument();
  // A lone topic starts open.
  expect(within(sheet).getByText("Vì sao Forge nhắc ít").closest("details")).toHaveAttribute(
    "open",
  );
  expect(within(sheet).queryByText(/Không có điều chỉnh đặc biệt nào/)).not.toBeInTheDocument();
  second.unmount();

  render(<WhySheet reasons={[]} onClose={() => {}} />);
  sheet = screen.getByRole("dialog", { name: "Vì sao?" });
  expect(within(sheet).getByText(/Không có điều chỉnh đặc biệt nào/)).toBeInTheDocument();
  expect(within(sheet).queryByRole("heading", { name: "Đọc thêm" })).not.toBeInTheDocument();
});

it("links the library from Cài đặt", async () => {
  signIn();
  mockFetch({ "/api/me": [200, { user: OWNER }] });
  renderAt("/cai-dat");
  const link = await screen.findByRole("link", { name: "Thư viện “Vì sao?”" });
  expect(link.getAttribute("href")).toBe("/thu-vien");
});
