import { List } from "konsta/react";
import { t } from "../../lib/i18n.ts";
import type { ScheduleValue } from "../../lib/onboarding.ts";
import { FieldRow } from "../ui.tsx";
import { Choice } from "./Choice.tsx";

// One programme per number of days (templateForDays), each with what a week of it is.
const DAYS = [
  [2, "2 buổi: toàn thân mỗi buổi"],
  [3, "3 buổi: toàn thân mỗi buổi"],
  [4, "4 buổi: thân trên và thân dưới xen kẽ"],
  [5, "5 buổi: thân trên, thân dưới, đẩy, kéo, chân"],
] as const;
const MINUTES = [45, 60, 75, 90] as const;

/**
 * Days per week, minutes per session and usual training time. Shared by onboarding and Cài đặt,
 * which passes `daysNote`: there the days are a change, and it switches the programme.
 */
export function ScheduleStep({
  value,
  onChange,
  daysNote,
}: {
  value: ScheduleValue;
  onChange: (value: ScheduleValue) => void;
  /** One line under the days. */
  daysNote?: string;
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
      {daysNote && (
        <p className="px-[calc(var(--margin)+16px)] pt-2 t-foot text-text-2">{daysNote}</p>
      )}
      <Choice
        legend="Thời lượng mỗi buổi"
        name="minutes"
        options={MINUTES.map((n) => [n, t("{n} phút", { n })] as const)}
        value={value.minutesPerSession}
        onChange={(minutesPerSession) => onChange({ ...value, minutesPerSession })}
      />
      {/* Audit COMPUTED-2: at 45 min the time box cuts most muscles under their weekly bands. */}
      {value.minutesPerSession === 45 && (
        <p className="mx-[var(--margin)] t-sub text-text-2">
          {t(
            "Buổi 45 phút không đủ số hiệp mỗi tuần cho mọi nhóm cơ, nên Forge sẽ bớt bài phụ và bật nhảy. Chọn 60 phút hoặc thêm một buổi nếu được.",
          )}
        </p>
      )}
      <List strong inset>
        <FieldRow
          id="preferred-time"
          label={t("Giờ hay tập")}
          className="w-auto"
          type="time"
          value={value.preferredTime ?? ""}
          onChange={(e) => onChange({ ...value, preferredTime: e.target.value || null })}
        />
      </List>
    </>
  );
}
