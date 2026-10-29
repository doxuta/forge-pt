// Vietnam has no DST, but we still resolve the zone through Intl so the intent is explicit.
const VN_DATE = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
const DAY_MS = 86_400_000;

/** YYYY-MM-DD of the Monday that starts the week containing `at`, in Vietnam time (+07). */
export function weekStartLocal(at: Date): string {
  const localDay = VN_DATE.format(at); // en-CA formats as YYYY-MM-DD
  const midnight = new Date(`${localDay}T00:00:00Z`);
  const daysSinceMonday = (midnight.getUTCDay() + 6) % 7;
  return new Date(midnight.getTime() - daysSinceMonday * DAY_MS).toISOString().slice(0, 10);
}

/** Signed, fractional hours from `a` to `b`. */
export function hoursBetween(a: Date, b: Date): number {
  return (b.getTime() - a.getTime()) / 3_600_000;
}

/** YYYY-MM-DD of `at` in Vietnam time (+07). */
export function localDate(at: Date): string {
  return VN_DATE.format(at);
}

/** The instant a Vietnam local day starts. */
export function localMidnight(day: string): Date {
  return new Date(`${day}T00:00:00+07:00`);
}

// Local days are plain calendar dates, so day arithmetic runs on UTC midnights.
export function addDays(day: string, n: number): string {
  return new Date(Date.parse(day) + n * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
}

export function mondayOnOrAfter(day: string): string {
  return addDays(day, (8 - new Date(Date.parse(day)).getUTCDay()) % 7);
}

/** "2026-11-20" as "20/11". */
export const ddmm = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;
