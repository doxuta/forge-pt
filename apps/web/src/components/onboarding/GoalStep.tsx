import type { Goal } from "@forge/engine";
import type { GoalValue } from "../../lib/onboarding.ts";
import { Choice } from "./Choice.tsx";

const GOALS = [
  ["gain", "Tăng cân (lên cơ)"],
  ["lose", "Giảm cân (giảm mỡ)"],
  // Trains exactly like gain; only the food differs (maintenance, 1.6 g/kg protein).
  ["recomp", "Thể trạng đẹp (tập như tăng cơ, ăn đủ giữ cân)"],
] as const;

// % of body weight per week. Recomp has no rate to pick and stores 0.
const RATES: Record<Exclude<Goal, "recomp">, [number, string][]> = {
  lose: [
    [0.25, "0,25%/tuần"],
    [0.5, "0,5%/tuần (khuyên dùng)"],
    [0.7, "0,7%/tuần"],
    [1, "1,0%/tuần"],
  ],
  gain: [
    [0.25, "0,25%/tuần (khuyên dùng)"],
    [0.5, "0,5%/tuần"],
  ],
};
const DEFAULT_RATE: Record<Goal, number> = { lose: 0.5, gain: 0.25, recomp: 0 };

/** Goal and weekly rate. Shared by onboarding and Cài đặt. */
export function GoalStep({
  value,
  onChange,
}: {
  value: GoalValue | null;
  onChange: (value: GoalValue) => void;
}) {
  return (
    <>
      <Choice
        legend="Mục tiêu"
        name="goal"
        options={GOALS}
        value={value?.goal}
        onChange={(goal) => onChange({ goal, ratePctPerWeek: DEFAULT_RATE[goal] })}
      />
      {value && value.goal !== "recomp" && (
        <Choice
          legend="Tốc độ thay đổi"
          name="rate"
          options={RATES[value.goal]}
          value={value.ratePctPerWeek}
          onChange={(ratePctPerWeek) => onChange({ goal: value.goal, ratePctPerWeek })}
        />
      )}
    </>
  );
}
