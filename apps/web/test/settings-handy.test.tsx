import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { ScheduleStep } from "../src/components/onboarding/ScheduleStep.tsx";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { mockFetch, renderAt } from "./utils.tsx";

// Small dead ends in Cài đặt: a days change that swaps the programme unannounced, and edits
// dropped by the back button without a word.

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: false };
const PROFILE = {
  userId: "u1",
  sex: "male",
  birthYear: 1996,
  heightCm: 172.5,
  weightKg: 70,
  waistCm: 82,
  neckCm: null,
  jobActivity: "sedentary",
  goal: "gain",
  ratePctPerWeek: 0.25,
  level: "intermediate",
  daysPerWeek: 4,
  minutesPerSession: 60,
  preferredTime: "18:30",
  gymHasAc: true,
  measureCadenceDays: 7,
  updatedAt: "2026-10-28T00:00:00.000Z",
};
const PROGRAMME_NOTE =
  "Đổi số buổi là chuyển sang giáo án khác, nên các buổi trong tuần cũng đổi theo.";

function open(path: string) {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": (init) => [
      200,
      { profile: init?.body ? { ...PROFILE, ...JSON.parse(String(init.body)) } : PROFILE },
    ],
    "/api/equipment": [200, { equipmentIds: ["barbell"] }],
    "/api/plans": [200, { action: null, coping: null }],
  });
  return { fetchMock, ...renderAt(path) };
}
const back = () => fireEvent.click(screen.getByRole("button", { name: "Quay lại" }));
const asked = () => screen.queryByRole("dialog", { name: "Thay đổi chưa lưu" });

it("says under Số buổi mỗi tuần that changing it switches the programme, in Cài đặt only", async () => {
  open("/cai-dat#lich-tap");
  const days = (await screen.findByRole("radio", { name: /^5 buổi/ })).closest("fieldset");
  expect(days?.nextElementSibling).toHaveTextContent(PROGRAMME_NOTE);
  // Onboarding picks the days for the first time: nothing is switched there.
  const first = render(
    <ScheduleStep
      value={{ daysPerWeek: 4, minutesPerSession: 60, preferredTime: null }}
      onChange={() => {}}
    />,
  );
  expect(within(first.container).queryByText(PROGRAMME_NOTE)).toBeNull();
});

it("asks once before the back button drops unsaved edits, and not when there are none", async () => {
  const { router } = open("/cai-dat#lich-tap");
  fireEvent.click(await screen.findByRole("radio", { name: /^5 buổi/ }));
  back();
  const dialog = asked();
  expect(dialog).toHaveTextContent("Các thay đổi ở trang này chưa được lưu. Rời trang thì sẽ mất.");
  // Staying keeps the page and the edit.
  fireEvent.click(within(dialog as HTMLElement).getByRole("button", { name: "Ở lại" }));
  expect(asked()).toBeNull();
  expect(screen.getByRole("radio", { name: /^5 buổi/ })).toBeChecked();
  expect(router.state.location.hash).toBe("lich-tap");

  // Saved, there is nothing to lose: back leaves at once.
  fireEvent.click(screen.getByRole("button", { name: "Lưu" }));
  await screen.findByText("Đã lưu.");
  back();
  expect(asked()).toBeNull();
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
});

it("leaves and drops the edits on 'Bỏ thay đổi', on the plan page too", async () => {
  const { router, fetchMock } = open("/cai-dat#ke-hoach");
  const field = (await screen.findAllByRole("textbox"))[0] as HTMLElement;
  fireEvent.change(field, { target: { value: "18:30 tan làm" } });
  back();
  fireEvent.click(within(asked() as HTMLElement).getByRole("button", { name: "Bỏ thay đổi" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  expect(fetchMock.mock.calls.some(([, init]) => init?.method === "PUT")).toBe(false);
});
