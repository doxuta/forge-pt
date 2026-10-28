import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { bodiesOf, calledPaths, mockFetch, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };
const PROFILE = {
  userId: "u1",
  goal: "gain",
  ratePctPerWeek: 0.25,
  daysPerWeek: 4,
  minutesPerSession: 60,
  preferredTime: null,
  gymHasAc: false,
};
const NO_PLANS = { action: null, coping: null };

function signIn() {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
}

/** `plans` is the stored state GET returns; PUT echoes its body back, as the API does. */
function mockSettings(plans: unknown = NO_PLANS) {
  return mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: PROFILE }],
    "/api/equipment": [200, { equipmentIds: ["barbell"] }],
    "/api/plans": (init) =>
      init?.method === "PUT" ? [200, JSON.parse(String(init.body))] : [200, plans],
  });
}

async function openSection() {
  const section = (await screen.findByRole("region", {
    name: /Kế hoạch “nếu… thì…”/,
  })) as HTMLElement;
  await screen.findByRole("button", { name: "Lưu kế hoạch" });
  return section;
}

it("saves the if-then plan", async () => {
  signIn();
  const fetchMock = mockSettings();
  const { container } = renderAt("/cai-dat");
  const section = await openSection();
  expect(section.id).toBe("ke-hoach");
  expect(container.querySelector("#ke-hoach")).toBe(section);

  const action = within(screen.getByRole("group", { name: "Kế hoạch chính" }));
  const coping = within(screen.getByRole("group", { name: "Dự phòng" }));
  for (const field of [action.getByLabelText("Nếu"), action.getByLabelText("thì")]) {
    expect(field).toHaveAttribute("maxLength", "120");
  }
  expect(action.getByLabelText("Nếu")).toHaveAttribute("placeholder", "6:30 gửi xe xong");
  expect(action.getByLabelText("thì")).toHaveAttribute("placeholder", "vào tập ngay");
  expect(coping.getByLabelText("Nếu")).toHaveAttribute("placeholder", "tối đó phải làm muộn");
  expect(coping.getByLabelText("thì")).toHaveAttribute(
    "placeholder",
    "sáng hôm sau tập buổi ngắn 25 phút",
  );

  // Only "Nếu" filled: nothing is sent.
  fireEvent.change(action.getByLabelText("Nếu"), { target: { value: "6:30 gửi xe xong" } });
  fireEvent.click(screen.getByRole("button", { name: "Lưu kế hoạch" }));
  expect(await screen.findByText("Điền cả hai vế")).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "PUT", "/api/plans")).toHaveLength(0);

  // Both sides of the action, nothing in the fallback pair: coping goes as null.
  fireEvent.change(action.getByLabelText("thì"), { target: { value: "vào tập ngay" } });
  fireEvent.click(screen.getByRole("button", { name: "Lưu kế hoạch" }));
  expect(await screen.findByText("Đã lưu kế hoạch.")).toBeInTheDocument();
  expect(screen.queryByText("Điền cả hai vế")).toBeNull();
  expect(bodiesOf(fetchMock, "PUT", "/api/plans")).toEqual([
    { action: { ifText: "6:30 gửi xe xong", thenText: "vào tập ngay" }, coping: null },
  ]);
  // Invalidating refetches the mounted query: load GET, the PUT, then the refetch GET.
  await waitFor(() =>
    expect(calledPaths(fetchMock).filter((p) => p === "/api/plans")).toHaveLength(3),
  );
});

it("fills the pairs from the saved plan and clears a pair sent empty", async () => {
  signIn();
  const fetchMock = mockSettings({
    action: { ifText: "6:30 gửi xe xong", thenText: "vào tập ngay" },
    coping: { ifText: "tan làm muộn", thenText: "tập 25 phút" },
  });
  renderAt("/cai-dat");
  await openSection();
  const action = within(screen.getByRole("group", { name: "Kế hoạch chính" }));
  const coping = within(screen.getByRole("group", { name: "Dự phòng" }));
  await waitFor(() => expect(action.getByLabelText("Nếu")).toHaveValue("6:30 gửi xe xong"));
  expect(action.getByLabelText("thì")).toHaveValue("vào tập ngay");
  expect(coping.getByLabelText("Nếu")).toHaveValue("tan làm muộn");

  // Whitespace counts as empty: both sides blank clears the plan.
  fireEvent.change(coping.getByLabelText("Nếu"), { target: { value: " " } });
  fireEvent.change(coping.getByLabelText("thì"), { target: { value: "" } });
  fireEvent.click(screen.getByRole("button", { name: "Lưu kế hoạch" }));
  expect(await screen.findByText("Đã lưu kế hoạch.")).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "PUT", "/api/plans")).toEqual([
    { action: { ifText: "6:30 gửi xe xong", thenText: "vào tập ngay" }, coping: null },
  ]);
});

it("explains the plan and reports a refused save", async () => {
  signIn();
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: PROFILE }],
    "/api/equipment": [200, { equipmentIds: ["barbell"] }],
    "/api/plans": (init) =>
      init?.method === "PUT"
        ? [422, { error: "invalid", message: "Mỗi vế dài 1–120 ký tự" }]
        : [200, NO_PLANS],
  });
  renderAt("/cai-dat");
  const section = within(await openSection());
  const action = within(screen.getByRole("group", { name: "Kế hoạch chính" }));
  fireEvent.change(action.getByLabelText("Nếu"), { target: { value: "a" } });
  fireEvent.change(action.getByLabelText("thì"), { target: { value: "." } });
  fireEvent.click(section.getByRole("button", { name: "Lưu kế hoạch" }));
  expect(
    await screen.findByText("Không lưu được. Thông tin chưa hợp lệ, kiểm tra lại rồi thử lại."),
  ).toBeInTheDocument();

  fireEvent.click(section.getByRole("button", { name: "Vì sao?" }));
  const sheet = await screen.findByRole("dialog", { name: "Vì sao?" });
  expect(within(sheet).getByRole("heading", { name: 'Kế hoạch "nếu… thì…"' })).toBeInTheDocument();
});

it("tells the user when the plan cannot be loaded", async () => {
  signIn();
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: PROFILE }],
    "/api/equipment": [200, { equipmentIds: ["barbell"] }],
    "/api/plans": [500, { error: "internal" }],
  });
  renderAt("/cai-dat");
  expect(
    await screen.findByText("Không tải được kế hoạch. Cần mạng để đổi kế hoạch."),
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Lưu kế hoạch" })).toBeNull();
  expect(screen.getByRole("button", { name: "Lưu" })).toBeInTheDocument();
});
