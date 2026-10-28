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
