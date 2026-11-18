import type { AssistantNote, AssistantReply } from "@forge/engine";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { bodiesOf, calledPaths, mockFetch, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: true };
const NOTE: AssistantNote = { id: "n1", text: "tôi ngủ ngày", createdAt: "2026-11-18T07:00:00Z" };

function open(path: string, routes: Parameters<typeof mockFetch>[0]) {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: { sex: "male" } }],
    ...routes,
  });
  renderAt(path);
  return fetchMock;
}

it("keeps what he asks Forge to remember only on Áp dụng", async () => {
  const reply: AssistantReply = {
    reply: "Mình sẽ nhớ là bạn ngủ ngày. Bấm Áp dụng để lưu.",
    actions: [{ type: "note", text: "tôi ngủ ngày" }],
  };
  const fetchMock = open("/", {
    "/api/food/today": [
      200,
      {
        day: "2026-11-18",
        items: [],
        totals: { kcal: 0, proteinG: 0, fatG: 0, carbG: 0, approx: false },
      },
    ],
    "/api/food/recent": [200, { items: [] }],
    "/api/assistant": [200, reply],
    "/api/assistant/notes": [200, { notes: [NOTE] }],
  });
  fireEvent.click(await screen.findByRole("button", { name: "Hỏi Forge" }));
  const sheet = await screen.findByRole("dialog", { name: "Hỏi Forge" });
  fireEvent.change(within(sheet).getByLabelText("Hỏi hoặc nhờ Forge ghi"), {
    target: { value: "nhớ giúp là tôi ngủ ngày" },
  });
  fireEvent.click(within(sheet).getByRole("button", { name: "Gửi" }));
  expect(await within(sheet).findByText("Nhớ: “tôi ngủ ngày”")).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "POST", "/api/assistant/notes")).toEqual([]);
  fireEvent.click(within(sheet).getByRole("button", { name: "Áp dụng" }));
  expect(await within(sheet).findByText("Đã lưu")).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "POST", "/api/assistant/notes")).toEqual([{ text: "tôi ngủ ngày" }]);
});

it("lists what Forge remembers in Cài đặt and deletes one", async () => {
  const fetchMock = open("/cai-dat", {
    "/api/assistant/notes": [200, { notes: [NOTE] }],
    "/api/assistant/notes/n1": [200, { notes: [] }],
  });
  const list = await screen.findByRole("region", { name: "Forge đang nhớ" });
  expect(within(list).getByText("tôi ngủ ngày")).toBeInTheDocument();
  fireEvent.click(within(list).getByRole("button", { name: "Xoá ghi chú “tôi ngủ ngày”" }));
  await waitFor(() =>
    expect(screen.queryByRole("region", { name: "Forge đang nhớ" })).not.toBeInTheDocument(),
  );
  expect(calledPaths(fetchMock)).toContain("/api/assistant/notes/n1");
});
