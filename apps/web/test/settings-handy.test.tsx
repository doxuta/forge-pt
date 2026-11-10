import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { ScheduleStep } from "../src/components/onboarding/ScheduleStep.tsx";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { mockFetch, renderAt } from "./utils.tsx";

// Small dead ends in Cài đặt: a days change that swaps the programme unannounced.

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

it("says under Số buổi mỗi tuần that changing it switches the programme, in Cài đặt only", async () => {
  open("/cai-dat#lich-tap");
  const days = (await screen.findByRole("radio", { name: "5" })).closest("fieldset");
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
