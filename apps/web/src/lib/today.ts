import { ddmm, localDate } from "@forge/engine";
import { lang, locale } from "./i18n.ts";

// Built by hand, not Intl's weekday: Safari and Node word the long weekday differently.
const WEEKDAY = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
/**
 * "Thứ Năm, 29 tháng 10" ("Thursday, October 29" in English): the day `at` falls on in Vietnam
 * time (+07).
 */
export function dayLabel(at: Date): string {
  const day = localDate(at); // YYYY-MM-DD
  const midnight = new Date(`${day}T00:00:00Z`);
  if (lang() === "en") {
    return new Intl.DateTimeFormat(locale(), {
      weekday: "long",
      month: "long",
      day: "numeric",
      timeZone: "UTC",
    }).format(midnight);
  }
  const weekday = WEEKDAY[midnight.getUTCDay()];
  return `${weekday}, ${Number(day.slice(8, 10))} tháng ${Number(day.slice(5, 7))}`;
}

/**
 * A day as a short date: "27/10" in Vietnamese, "Oct 27" in English (en-US reads 27/10 the wrong
 * way round). Every screen that shows a day uses this.
 */
export const dayShort = (day: string): string =>
  lang() === "en"
    ? new Intl.DateTimeFormat(locale(), { month: "short", day: "numeric", timeZone: "UTC" }).format(
        new Date(`${day}T00:00:00Z`),
      )
    : ddmm(day);
