import { ENERGY, type Goal, gainRateCap, type Level } from "@forge/engine";
import { useHiddenNumbers } from "../../lib/hideNumbers.ts";
import { t } from "../../lib/i18n.ts";
import { numberVi } from "../../lib/numbers.ts";
import type { GoalValue } from "../../lib/onboarding.ts";
import { Choice } from "./Choice.tsx";

// Labels in Vietnamese; Choice translates them.
const GOALS = [
  ["gain", "Tăng cân (lên cơ)"],
  ["lose", "Giảm cân (giảm mỡ)"],
  // Trains exactly like gain; only the food differs (maintenance, 1.6 g/kg protein).
  ["recomp", "Thể trạng đẹp (tập như lên cơ, ăn đủ giữ cân)"],
] as const;

// % of body weight per week. Recomp has no rate to pick and stores 0. Each label is its own
// catalog line: numberVi rounds to one decimal and would show 0,25 as 0,3.
const RATES: Record<Exclude<Goal, "recomp">, [number, string][]> = {
  lose: [
    [0.25, "0,25%/tuần"],
    [0.5, "0,5%/tuần (khuyên dùng)"],
    [0.7, "0,7%/tuần"],
    [1, "1,0%/tuần"],
  ],
  gain: [
    // Both are inside the sourced range; Phân tích may suggest the faster one.
    [0.25, "0,25%/tuần"],
    [0.5, "0,5%/tuần"],
  ],
};
const DEFAULT_RATE: Record<Goal, number> = { lose: 0.5, gain: 0.25, recomp: 0 };

/**
 * Goal and weekly rate. Shared by onboarding and Cài đặt. `bmi` (from the current weight) below
 * Forge's low band holds a lose goal at maintenance, so no rate is offered as "khuyên dùng" there:
 * the step says so instead of suggesting a deficit the targets will not give. `level`, once known,
 * leaves out a gain rate its cap would never give (effectiveRate), and a stored one reads as the cap.
 */
export function GoalStep({
  value,
  onChange,
  bmi = null,
  level,
}: {
  value: GoalValue | null;
  onChange: (value: GoalValue) => void;
  bmi?: number | null;
  level?: Level;
}) {
  const [hidden] = useHiddenNumbers();
  const heldAtMaintenance = value?.goal === "lose" && bmi !== null && bmi < ENERGY.lowBmi;
  const cap = value?.goal === "gain" && level ? gainRateCap(level) : Number.POSITIVE_INFINITY;
  return (
    <>
      <Choice
        legend="Mục tiêu"
        name="goal"
        options={GOALS}
        value={value?.goal}
        onChange={(goal) => onChange({ goal, ratePctPerWeek: DEFAULT_RATE[goal] })}
      />
      {heldAtMaintenance ? (
        <p className="px-[calc(var(--margin)+16px)] pt-4 t-sub text-text-2">
          {hidden
            ? t(
                "BMI của bạn dưới 20, nên Forge không cắt calo. Muốn bớt mỡ mà vẫn lên cơ, chọn “Thể trạng đẹp”.",
              )
            : t(
                "BMI của bạn là {bmi}, dưới 20, nên Forge không cắt calo. Muốn bớt mỡ mà vẫn lên cơ, chọn “Thể trạng đẹp”.",
                { bmi: numberVi(Math.floor(bmi * 10) / 10) },
              )}
        </p>
      ) : (
        value &&
        value.goal !== "recomp" && (
          <Choice
            legend={value.goal === "lose" ? "Tốc độ giảm cân" : "Tốc độ tăng cân"}
            name="rate"
            options={RATES[value.goal].filter(([rate]) => rate <= cap)}
            value={Math.min(value.ratePctPerWeek, cap)}
            onChange={(ratePctPerWeek) => onChange({ goal: value.goal, ratePctPerWeek })}
          />
        )
      )}
    </>
  );
}
