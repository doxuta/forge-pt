import { localDate } from "@forge/engine";

// Built by hand, not Intl's weekday: Safari and Node word the long weekday differently.
const WEEKDAY = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
const VN_HOUR = new Intl.DateTimeFormat("en-GB", {
  hour: "numeric",
  hourCycle: "h23",
  timeZone: "Asia/Ho_Chi_Minh",
});

/** "Thứ Năm, 29/10": the day `at` falls on in Vietnam time (+07). */
export function dayLabel(at: Date): string {
  const day = localDate(at); // YYYY-MM-DD
  const weekday = WEEKDAY[new Date(`${day}T00:00:00Z`).getUTCDay()];
  return `${weekday}, ${day.slice(8, 10)}/${day.slice(5, 7)}`;
}

/** A greeting for the hour in Vietnam time; the small hours count as evening. */
export function greeting(at: Date): string {
  const hour = Number(VN_HOUR.format(at));
  if (hour >= 4 && hour < 11) return "Chào buổi sáng";
  if (hour >= 11 && hour < 13) return "Chào buổi trưa";
  if (hour >= 13 && hour < 18) return "Chào buổi chiều";
  return "Chào buổi tối";
}
