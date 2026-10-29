import { List } from "konsta/react";
import type { ScheduleValue } from "../../lib/onboarding.ts";
import { FieldRow } from "../ui.tsx";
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
      {/* Audit COMPUTED-2: at 45 min the time box cuts most muscles under their weekly bands. */}
      {value.minutesPerSession === 45 && (
        <p className="mx-[var(--margin)] t-sub text-text-2">
          Buổi 45 phút không đủ thời gian cho số hiệp mỗi tuần của mọi nhóm cơ; Forge sẽ cắt bớt bài
          phụ và bật nhảy. Chọn 60 phút hoặc thêm một buổi nếu được.
        </p>
      )}
      <List strong inset>
        <FieldRow
          id="preferred-time"
          label="Giờ hay tập"
          className="w-auto"
          type="time"
          value={value.preferredTime ?? ""}
          onChange={(e) => onChange({ ...value, preferredTime: e.target.value || null })}
        />
      </List>
    </>
  );
}
