import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { setLangForTest } from "../src/lib/i18n.ts";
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
/** A letter only Vietnamese spelling uses: none may be left on a screen in English. */
const VI_MARKS = /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;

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
  // A pill, like every other button on Cài đặt.
  expect(await screen.findByRole("button", { name: "Lưu kế hoạch" })).toHaveClass("rounded-full");
  return section;
}

it("saves the if-then plan", async () => {
  signIn();
  const fetchMock = mockSettings();
  const { container } = renderAt("/cai-dat#ke-hoach");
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
  expect(await screen.findByText("Điền đủ cả hai ô.")).toBeInTheDocument();
  expect(bodiesOf(fetchMock, "PUT", "/api/plans")).toHaveLength(0);

  // Both sides of the action, nothing in the fallback pair: coping goes as null.
  fireEvent.change(action.getByLabelText("thì"), { target: { value: "vào tập ngay" } });
  fireEvent.click(screen.getByRole("button", { name: "Lưu kế hoạch" }));
  expect(await screen.findByText("Đã lưu kế hoạch.")).toBeInTheDocument();
  expect(screen.queryByText("Điền đủ cả hai ô.")).toBeNull();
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
  renderAt("/cai-dat#ke-hoach");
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

it("clears a stale message on edit and takes newer server data into untouched fields", async () => {
  signIn();
  mockSettings();
  const { queryClient } = renderAt("/cai-dat#ke-hoach");
  await openSection();
  const action = within(screen.getByRole("group", { name: "Kế hoạch chính" }));
  const coping = within(screen.getByRole("group", { name: "Dự phòng" }));
  fireEvent.change(action.getByLabelText("Nếu"), { target: { value: "6:30 gửi xe xong" } });
  fireEvent.change(action.getByLabelText("thì"), { target: { value: "vào tập ngay" } });
  fireEvent.click(screen.getByRole("button", { name: "Lưu kế hoạch" }));
  expect(await screen.findByText("Đã lưu kế hoạch.")).toBeInTheDocument();
  await waitFor(() => expect(queryClient.isFetching({ queryKey: ["plans"] })).toBe(0));

  // A newer copy arrives (saved on another device): the untouched form shows it.
  const other = { ifText: "tan làm muộn", thenText: "tập 25 phút" };
  act(() => {
    queryClient.setQueryData(["plans"], { action: other, coping: null });
  });
  await waitFor(() => expect(action.getByLabelText("Nếu")).toHaveValue("tan làm muộn"));

  // Editing drops "Đã lưu kế hoạch." and keeps the edit when more server data arrives.
  fireEvent.change(coping.getByLabelText("Nếu"), { target: { value: "mưa to" } });
  expect(screen.queryByText("Đã lưu kế hoạch.")).toBeNull();
  act(() => {
    queryClient.setQueryData(["plans"], { action: null, coping: null });
  });
  expect(coping.getByLabelText("Nếu")).toHaveValue("mưa to");
  expect(action.getByLabelText("Nếu")).toHaveValue("tan làm muộn");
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
  renderAt("/cai-dat#ke-hoach");
  const section = within(await openSection());
  const action = within(screen.getByRole("group", { name: "Kế hoạch chính" }));
  fireEvent.change(action.getByLabelText("Nếu"), { target: { value: "a" } });
  fireEvent.change(action.getByLabelText("thì"), { target: { value: "." } });
  fireEvent.click(screen.getByRole("button", { name: "Lưu kế hoạch" }));
  expect(
    await screen.findByText("Không lưu được. Thông tin chưa hợp lệ, kiểm tra lại rồi thử lại."),
  ).toBeInTheDocument();

  fireEvent.click(section.getByRole("button", { name: "Tìm hiểu thêm về kế hoạch “nếu… thì…”" }));
  const sheet = await screen.findByRole("dialog", { name: "Tìm hiểu thêm" });
  expect(
    within(sheet).getByRole("heading", { name: "Kế hoạch “nếu… thì…”", level: 3 }),
  ).toBeInTheDocument();
});

it("tells the user when the plan cannot be loaded", async () => {
  signIn();
  mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile: PROFILE }],
    "/api/equipment": [200, { equipmentIds: ["barbell"] }],
    "/api/plans": [500, { error: "internal" }],
  });
  renderAt("/cai-dat#ke-hoach");
  expect(
    await screen.findByText("Không tải được kế hoạch. Cần có mạng mới đổi được."),
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Lưu kế hoạch" })).toBeNull();
  // The plan page holds the plan only: no other form to save here.
});

it("speaks English on the plan page once English is picked", async () => {
  setLangForTest("en");
  try {
    signIn();
    const fetchMock = mockSettings();
    renderAt("/cai-dat#ke-hoach");
    expect(
      await screen.findByRole("heading", { level: 1, name: "If-then plan" }),
    ).toBeInTheDocument();
    const section = (await screen.findByRole("region", { name: "If-then plan" })) as HTMLElement;
    const action = within(await within(section).findByRole("group", { name: "Main plan" }));
    const coping = within(within(section).getByRole("group", { name: "Backup plan" }));
    expect(action.getByLabelText("If")).toHaveAttribute("placeholder", "I've parked at 6:30");
    expect(action.getByLabelText("then")).toHaveAttribute(
      "placeholder",
      "I start training right away",
    );
    expect(coping.getByLabelText("If")).toHaveAttribute(
      "placeholder",
      "I have to work late that night",
    );

    fireEvent.change(action.getByLabelText("If"), { target: { value: "6:30" } });
    fireEvent.click(await screen.findByRole("button", { name: "Save plan" }));
    expect(await within(section).findByText("Fill in both fields.")).toBeInTheDocument();
    expect(bodiesOf(fetchMock, "PUT", "/api/plans")).toHaveLength(0);
    expect(
      within(section).getByRole("button", { name: "Learn more about if-then plans" }),
    ).toBeInTheDocument();
    const placeholders = [...section.querySelectorAll("input")].map((i) => i.placeholder);
    expect([section.textContent, ...placeholders].join(" ")).not.toMatch(VI_MARKS);
  } finally {
    setLangForTest("vi");
  }
});
