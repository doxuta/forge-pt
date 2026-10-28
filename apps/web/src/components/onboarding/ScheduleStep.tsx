import { List, ListInput } from "konsta/react";
import type { ScheduleValue } from "../../lib/onboarding.ts";
import { Choice } from "./Choice.tsx";

// Part 1 only has the ul4 and ulppl5 templates.
const DAYS = [
  [4, "4"],
  [5, "5"],
] as const;
const MINUTES = [
  [45, "45 phút"],
  [60, "60 phút"],
  [75, "75 phút"],
  [90, "90 phút"],
] as const;

/** Days per week, minutes per session and usual training time. Shared by onboarding and Cài đặt. */
export function ScheduleStep({
  value,
  onChange,
}: {
  value: ScheduleValue;
  onChange: (value: ScheduleValue) => void;
}) {
  return (
    <>
      <Choice
        legend="Số buổi mỗi tuần"
        name="days"
        options={DAYS}
        value={value.daysPerWeek}
        onChange={(daysPerWeek) => onChange({ ...value, daysPerWeek })}
      />
      <Choice
        legend="Thời lượng mỗi buổi"
        name="minutes"
        options={MINUTES}
        value={value.minutesPerSession}
        onChange={(minutesPerSession) => onChange({ ...value, minutesPerSession })}
      />
      <List strong inset>
        <ListInput
          inputId="preferred-time"
          label={<label htmlFor="preferred-time">Giờ hay tập</label>}
          type="time"
          value={value.preferredTime ?? ""}
          onChange={(e: { target: HTMLInputElement }) =>
            onChange({ ...value, preferredTime: e.target.value || null })
          }
        />
      </List>
    </>
  );
}
