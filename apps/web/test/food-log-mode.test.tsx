import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { ME_STORAGE_KEY } from "../src/lib/auth.ts";
import { bodiesOf, mockFetch, renderAt } from "./utils.tsx";

const OWNER = { id: "u1", displayName: "Tài", role: "owner", aiEnabled: true };

it("switches Hôm nay to weigh-ins only from Cài đặt, saved at once", async () => {
  localStorage.setItem(ME_STORAGE_KEY, JSON.stringify(OWNER));
  localStorage.setItem("forge.hasProfile.u1", "1");
  const profile = {
    sex: "male",
    heightCm: 172,
    daysPerWeek: 4,
    minutesPerSession: 60,
    goal: "gain",
  };
  const fetchMock = mockFetch({
    "/api/me": [200, { user: OWNER }],
    "/api/profile": [200, { profile }],
    "/api/profile/log-food": [200, { profile: { ...profile, logFood: false } }],
  });
  renderAt("/cai-dat");
  const section = await screen.findByRole("region", { name: "Ghi món ăn" });
  const daily = within(section).getByRole("button", { name: "Ghi món ăn mỗi ngày" });
  const weighOnly = within(section).getByRole("button", { name: "Chỉ cần cân" });
  // A profile saved before the switch existed asks for food.
  expect(daily).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(weighOnly);
  await waitFor(() => expect(weighOnly).toHaveAttribute("aria-pressed", "true"));
  expect(daily).toHaveAttribute("aria-pressed", "false");
  expect(bodiesOf(fetchMock, "PUT", "/api/profile/log-food")).toEqual([{ logFood: false }]);
});
