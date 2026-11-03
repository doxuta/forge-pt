import type { HabitStatus, MissState } from "./habit.ts";
import { localDate, localMidnight, weekStartLocal } from "./time.ts";

export type ReminderKind = "weigh_in" | "training" | "weekly";

export const REMINDERS = {
  tickMinutes: 5,
  weighIn: { from: "07:00", to: "10:00" }, // [Brief] ~07:00; skipped once weighed in today
  weekly: { from: "07:00", to: "11:00" }, // Mondays; when due it replaces that day's weigh-in reminder [Claude]
  trainingLeadMinutes: 60, // to = clamp(preferred ?? "18:00", "06:30", "21:00"); from = max(to − 60 min, "06:00") [Claude]
  trainingDefault: "18:00", // when profiles.preferred_time is null [Claude]
  quiet: { from: "21:00", to: "06:00" }, // [Claude] (§7.9 only says "có giờ im lặng"); nothing in [21:00, 06:00)
  maxPerDay: 2, // [Spec] §7.9
} as const;

// "hold": Monday's check-in held the target for want of weigh-ins, so no new calories to show.
export type ReminderVariant = "plain" | "weigh_first" | "hold" | MissState;

export interface DueReminder {
  kind: ReminderKind;
  variant: ReminderVariant;
  ttlSeconds: number;
}

interface Window {
  from: string;
  to: string;
}

const toMinutes = (hhmm: string): number => {
  const [h, m] = hhmm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

const toHhmm = (minutes: number): string =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** Whole minutes since local midnight (+07). */
export function localMinutes(now: Date): number {
  return Math.floor((now.getTime() - localMidnight(localDate(now)).getTime()) / 60_000);
}

/** Half-open `[from, to)` in local minutes; a window with `from > to` wraps past midnight. */
export function inWindow(now: Date, w: Window): boolean {
  const m = localMinutes(now);
  const from = toMinutes(w.from);
  const to = toMinutes(w.to);
  return from <= to ? m >= from && m < to : m >= from || m < to;
}

export function trainingWindow(preferredTime: string | null): Window {
  const to = Math.min(
    Math.max(toMinutes(preferredTime ?? REMINDERS.trainingDefault), toMinutes("06:30")),
    toMinutes(REMINDERS.quiet.from),
  );
  const from = Math.max(to - REMINDERS.trainingLeadMinutes, toMinutes(REMINDERS.quiet.to));
  return { from: toHhmm(from), to: toHhmm(to) };
}

/** Seconds left in today's window, at least 1: a reminder must not outlive its window. */
function ttlSeconds(now: Date, w: Window): number {
  const end = localMidnight(localDate(now)).getTime() + toMinutes(w.to) * 60_000;
  return Math.max(1, Math.floor((end - now.getTime()) / 1000));
}

/**
 * Reminders to send on this tick, in the order weekly, weigh_in, training.
 * Never catches up: outside a window nothing is due, even if it was never sent.
 */
export function dueReminders(x: {
  now: Date;
  preferredTime: string | null;
  weighedToday: boolean;
  /** Today is marked ill or away: its weigh-in would be left out, so none is asked for. */
  excusedToday: boolean;
  habit: HabitStatus;
  weeklyReady: boolean;
  /** This week's check-in is calibrating, few_weighins or too_little_data. */
  weeklyHeld: boolean;
  sentToday: readonly ReminderKind[];
}): DueReminder[] {
  const { now, sentToday } = x;
  // Defense in depth: every window above already lies inside 06:00–21:00 (trainingWindow clamps
  // to it), so no input reaches this line today; it keeps the quiet-hours rule if a window moves.
  if (inWindow(now, REMINDERS.quiet)) return [];
  const picked: DueReminder[] = [];
  const room = () => sentToday.length + picked.length < REMINDERS.maxPerDay;
  const fresh = (kind: ReminderKind) => !sentToday.includes(kind);

  const isMonday = weekStartLocal(now) === localDate(now);
  if (room() && isMonday && x.weeklyReady && fresh("weekly") && inWindow(now, REMINDERS.weekly)) {
    picked.push({
      kind: "weekly",
      variant: x.weeklyHeld ? "hold" : x.weighedToday || x.excusedToday ? "plain" : "weigh_first",
      ttlSeconds: ttlSeconds(now, REMINDERS.weekly),
    });
  }
  // Monday's check-in reminder stands in for the weigh-in one, whether picked now or sent earlier today.
  const weeklyCovers = picked.length > 0 || !fresh("weekly"); // picked can only hold weekly here
  if (
    room() &&
    !weeklyCovers &&
    !x.weighedToday &&
    !x.excusedToday &&
    fresh("weigh_in") &&
    inWindow(now, REMINDERS.weighIn)
  ) {
    picked.push({
      kind: "weigh_in",
      variant: "plain",
      ttlSeconds: ttlSeconds(now, REMINDERS.weighIn),
    });
  }
  const training = trainingWindow(x.preferredTime);
  if (room() && x.habit.expectedToday && fresh("training") && inWindow(now, training)) {
    picked.push({
      kind: "training",
      variant: x.habit.missState,
      ttlSeconds: ttlSeconds(now, training),
    });
  }
  return picked;
}
