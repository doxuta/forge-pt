import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { GoalStep } from "../src/components/onboarding/GoalStep.tsx";

const lose = { goal: "lose" as const, ratePctPerWeek: 0.5 };
const noop = () => {};

it("offers no weekly loss rate under BMI 20, and says why", () => {
  // 56 kg at 172 cm: BMI 18,9, Forge's "BMI thấp" band, where a cut is held at maintenance.
  render(<GoalStep value={lose} onChange={noop} bmi={56 / 1.72 ** 2} />);
  expect(screen.queryByRole("group", { name: "Tốc độ thay đổi" })).toBeNull();
  expect(screen.queryByText(/khuyên dùng/)).toBeNull();
  expect(
    screen.getByText(/BMI của bạn là 18,9, dưới 20\. Forge sẽ không cắt calo/),
  ).toBeInTheDocument();
});

it("keeps the loss rates from BMI 20 up, and when the BMI is unknown", () => {
  const { unmount } = render(<GoalStep value={lose} onChange={noop} bmi={20} />);
  expect(screen.getByRole("group", { name: "Tốc độ thay đổi" })).toBeInTheDocument();
  unmount();
  render(<GoalStep value={lose} onChange={noop} />);
  expect(screen.getByText("0,5%/tuần (khuyên dùng)")).toBeInTheDocument();
});
