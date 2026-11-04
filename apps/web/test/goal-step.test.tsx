import { render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { GoalStep } from "../src/components/onboarding/GoalStep.tsx";
import { setLangForTest } from "../src/lib/i18n.ts";

const lose = { goal: "lose" as const, ratePctPerWeek: 0.5 };
const noop = () => {};

it("offers no weekly loss rate under BMI 20, and says why", () => {
  // 56 kg at 172 cm: BMI 18,9, Forge's "BMI thấp" band, where a cut is held at maintenance.
  render(<GoalStep value={lose} onChange={noop} bmi={56 / 1.72 ** 2} />);
  expect(screen.queryByRole("group", { name: "Tốc độ giảm cân" })).toBeNull();
  expect(screen.queryByText(/khuyên dùng/)).toBeNull();
  expect(
    screen.getByText(/BMI của bạn là 18,9, dưới 20, nên Forge không cắt calo/),
  ).toBeInTheDocument();
});

it("keeps the loss rates from BMI 20 up, and when the BMI is unknown", () => {
  const { unmount } = render(<GoalStep value={lose} onChange={noop} bmi={20} />);
  expect(screen.getByRole("group", { name: "Tốc độ giảm cân" })).toBeInTheDocument();
  unmount();
  render(<GoalStep value={lose} onChange={noop} />);
  expect(screen.getByText("0,5%/tuần (khuyên dùng)")).toBeInTheDocument();
});

it("names the rate by the goal, and recommends neither gain rate over the other", () => {
  render(<GoalStep value={{ goal: "gain", ratePctPerWeek: 0.25 }} onChange={noop} />);
  expect(screen.getByRole("group", { name: "Tốc độ tăng cân" })).toBeInTheDocument();
  expect(screen.getByRole("radio", { name: "0,25%/tuần" })).toBeChecked();
  expect(screen.getByRole("radio", { name: "0,5%/tuần" })).toBeInTheDocument();
  expect(screen.queryByText(/khuyên dùng/)).toBeNull();
});

it("offers an advanced lifter only the gain rate the targets give, even with 0.5 stored", () => {
  const stored = { goal: "gain" as const, ratePctPerWeek: 0.5 };
  const { unmount } = render(<GoalStep value={stored} onChange={noop} level="advanced" />);
  expect(screen.getByRole("radio", { name: "0,25%/tuần" })).toBeChecked();
  expect(screen.queryByRole("radio", { name: "0,5%/tuần" })).toBeNull();
  unmount();
  render(<GoalStep value={stored} onChange={noop} level="intermediate" />);
  expect(screen.getByRole("radio", { name: "0,5%/tuần" })).toBeChecked();
});

afterEach(() => setLangForTest("vi"));

it("speaks English when English is on", () => {
  setLangForTest("en");
  const { container, unmount } = render(<GoalStep value={lose} onChange={noop} />);
  expect(screen.getByRole("group", { name: "Goal" })).toBeInTheDocument();
  expect(screen.getByRole("radio", { name: "Lose weight (burn fat)" })).toBeChecked();
  expect(screen.getByRole("group", { name: "Weight loss pace" })).toBeInTheDocument();
  expect(screen.getByText("0.5%/week (recommended)")).toBeInTheDocument();
  const vi = /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;
  expect(container.textContent).not.toMatch(vi);
  unmount();
  const held = render(<GoalStep value={lose} onChange={noop} bmi={56 / 1.72 ** 2} />);
  expect(
    held.getByText(/^Your BMI is .+, under 20, so Forge won't cut calories/),
  ).toBeInTheDocument();
  expect(held.container.textContent).not.toMatch(vi);
});
