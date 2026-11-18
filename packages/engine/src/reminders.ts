import type { HabitStatus, MissState } from "./habit.ts";
import { localDate, localMidnight, weekStartLocal } from "./time.ts";

export type ReminderKind = "weigh_in" | "training" | "weekly";

export const REMINDERS = {
  tickMinutes: 5,
  // The morning reminders start at the user's morning hour (morningStart); these are the windows
  // of the default 07:00 and give the lengths, 3 and 4 hours.
  weighIn: { from: "07:00", to: "10:00" }, // [Brief] ~07:00; skipped once weighed in today
  weekly: { from: "07:00", to: "11:00" }, // Mondays; when due it replaces that day's weigh-in reminder [Claude]
  // The hour a user may set, and the bounds a logged wake time is read inside. [Owner 2026-11-11]
  // To 20:00: the owner sleeps by day and wakes between 15:30 and 19:30 (was 14:00, round 3). Not
  // later: the quiet hours start at 22:00 and cut the window short (movedTo).
  morning: { earliest: "04:00", latest: "20:00", minWakeLogs: 3 },
  trainingLeadMinutes: 60, // to = clamp(preferred ?? "18:00", "06:30", "22:00"); from = max(to − 60 min, "06:00") [Claude]
  trainingDefault: "18:00", // when profiles.preferred_time is null [Claude]
  // A preferred time before this is after midnight, a night owl's: its reminder comes at the end
  // of the evening, never at 06:00 (audit 2026-11-11, finding 5).
  lateNightBefore: "04:00",
  // Nothing in [22:00, 06:00); only a morning hour the user set himself opens it earlier.
  // [Owner 2026-11-11: he trains at 20:00 and is up late; was 21:00]
  quiet: { from: "22:00", to: "06:00" },
  maxPerDay: 2, // [Spec] §7.9
} as const;

// "hold": Monday's check-in held the target, so no new calories to show; "hold_weigh" when what it
// is short of is weigh-ins (few_weighins, too_little_data), which weighing more can end.
export type ReminderVariant = "plain" | "weigh_first" | "hold" | "hold_weigh" | MissState;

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

/**
 * Where the morning reminders (the weigh-in, Monday's check-in) start. The hour the user set in
 * Cài đặt wins. Unset, it is 07:00 as before, or the usual wake time when the nights he logged say
 * he wakes later (the middle of `wakeTimes`, from 3 of them): never earlier than 07:00 without his
 * choice. Always inside 04:00–20:00: "morning" is where his day starts, a day-sleeper's included.
 */
export function morningStart(x: {
  reminderTime: string | null;
  /** "HH:MM" wake times of the recent sleep logs, any order. */
  wakeTimes: readonly string[];
}): string {
  const { earliest, latest, minWakeLogs } = REMINDERS.morning;
  const wakes = x.wakeTimes.map(toMinutes).sort((a, b) => a - b);
  const mid = Math.floor(wakes.length / 2);
  const usualWake =
    wakes.length < minWakeLogs
      ? 0
      : wakes.length % 2
        ? (wakes[mid] as number)
        : Math.round(((wakes[mid - 1] as number) + (wakes[mid] as number)) / 2);
  const start =
    x.reminderTime === null
      ? Math.max(toMinutes(REMINDERS.weighIn.from), usualWake)
      : toMinutes(x.reminderTime);
  return toHhmm(Math.min(Math.max(start, toMinutes(earliest)), toMinutes(latest)));
}

/**
 * A default window moved to start at `start`, its length kept up to the quiet hours: a morning
 * that starts at 20:00 has 2 hours, so no push outlives 22:00 on a phone that was offline.
 */
const movedTo = (w: Window, start: string): Window => ({
  from: start,
  to: toHhmm(
    Math.min(
      toMinutes(start) + toMinutes(w.to) - toMinutes(w.from),
      toMinutes(REMINDERS.quiet.from),
    ),
  ),
});
/** Monday's check-in window for a morning that starts at `start` (4 hours, or up to 22:00). */
export const weeklyWindow = (start: string = REMINDERS.weekly.from): Window =>
  movedTo(REMINDERS.weekly, start);

export function trainingWindow(preferredTime: string | null): Window {
  const preferred = toMinutes(preferredTime ?? REMINDERS.trainingDefault);
  const quietFrom = toMinutes(REMINDERS.quiet.from);
  const to =
    preferred < toMinutes(REMINDERS.lateNightBefore)
      ? quietFrom
      : Math.min(Math.max(preferred, toMinutes("06:30")), quietFrom);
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
  /** Where the morning windows start (morningStart); absent = 07:00. */
  morningStart?: string;
  weighedToday: boolean;
  /** Today is marked ill or away: its weigh-in would be left out, so none is asked for. */
  excusedToday: boolean;
  habit: HabitStatus;
  weeklyReady: boolean;
  /** This week's check-in is calibrating, few_weighins or too_little_data. */
  weeklyHeld: boolean;
  /** The hold is for weigh-ins still missing (few_weighins, too_little_data). */
  weeklyNeedsWeighIns?: boolean;
  sentToday: readonly ReminderKind[];
}): DueReminder[] {
  const { now, sentToday } = x;
  const start = x.morningStart ?? REMINDERS.weighIn.from;
  const weighIn = movedTo(REMINDERS.weighIn, start);
  const weekly = weeklyWindow(start);
  // Quiet hours: nothing from 22:00 until 06:00, or until the morning hour when the user's own
  // choice is earlier. The training window is clamped into them too (trainingWindow).
  const quiet = {
    from: REMINDERS.quiet.from,
    to: toHhmm(Math.min(toMinutes(REMINDERS.quiet.to), toMinutes(start))),
  };
  if (inWindow(now, quiet)) return [];
  const picked: DueReminder[] = [];
  const room = () => sentToday.length + picked.length < REMINDERS.maxPerDay;
  const fresh = (kind: ReminderKind) => !sentToday.includes(kind);

  const isMonday = weekStartLocal(now) === localDate(now);
  if (room() && isMonday && x.weeklyReady && fresh("weekly") && inWindow(now, weekly)) {
    picked.push({
      kind: "weekly",
      variant: x.weeklyHeld
        ? x.weeklyNeedsWeighIns
          ? "hold_weigh"
          : "hold"
        : x.weighedToday || x.excusedToday
          ? "plain"
          : "weigh_first",
      ttlSeconds: ttlSeconds(now, weekly),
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
    inWindow(now, weighIn)
  ) {
    picked.push({
      kind: "weigh_in",
      variant: "plain",
      ttlSeconds: ttlSeconds(now, weighIn),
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
