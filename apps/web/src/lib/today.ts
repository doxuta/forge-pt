import { localDate } from "@forge/engine";

// Built by hand, not Intl's weekday: Safari and Node word the long weekday differently.
const WEEKDAY = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
/** "Thứ Năm, 29 tháng 10": the day `at` falls on in Vietnam time (+07). */
export function dayLabel(at: Date): string {
  const day = localDate(at); // YYYY-MM-DD
  const weekday = WEEKDAY[new Date(`${day}T00:00:00Z`).getUTCDay()];
  return `${weekday}, ${Number(day.slice(8, 10))} tháng ${Number(day.slice(5, 7))}`;
}
