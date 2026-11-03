import {
  dayFlags,
  energyTargets,
  profiles,
  pushLog,
  pushSubscriptions,
  users,
  weighIns,
} from "@forge/db";
import {
  DATA_HOLDS,
  dueReminders,
  type HabitStatus,
  inWindow,
  localDate,
  REMINDERS,
  weekStartLocal,
} from "@forge/engine";
import { and, eq, exists, or, sql } from "drizzle-orm";
import { generateNote } from "../ai/weekly-note.ts";
import type { AppDeps } from "../app.ts";
import { latestScreeningBlocked } from "../auth/screening-guard.ts";
import { loadTargets } from "../nutrition/targets.ts";
import { reminderPayload } from "../push/messages.ts";
import { sendToUser } from "../push/send.ts";
import { loadHabit } from "../training/habit.ts";

type TickDeps = Pick<AppDeps, "db" | "ai" | "now" | "env" | "push">;
type Candidate = { id: string; aiEnabled: boolean; preferredTime: string | null; hasPush: boolean };

const NO_HABIT: HabitStatus = {
  expectedToday: false,
  trainedToday: false,
  missState: "none",
  reasons: [],
};

/**
 * One pass of the five-minute loop: reminders for every user first, then weekly notes, so a slow
 * AI call (up to CHAT_TIMEOUT_MS) never delays a reminder past its TTL. Each user is isolated: an
 * error is logged and the next user is handled.
 */
export async function runTick(deps: TickDeps): Promise<void> {
  const { db } = deps;
  const now = deps.now();
  const today = localDate(now);
  const m = weekStartLocal(now);

  const subscribed = exists(
    db
      .select({ id: pushSubscriptions.id })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.userId, users.id)),
  );
  const rows = await db
    .select({
      id: users.id,
      aiEnabled: users.aiEnabled,
      preferredTime: profiles.preferredTime,
      hasPush: sql<boolean>`${subscribed}`,
    })
    .from(users)
    .innerJoin(profiles, eq(profiles.userId, users.id))
    .where(or(eq(users.aiEnabled, true), subscribed));

  // ponytail: one screening query per user (N+1); fine for a handful of users. Upgrade path: fold
  // the latest-screening check into the selection as a NOT EXISTS.
  const candidates: Candidate[] = [];
  for (const u of rows) {
    try {
      if (!(await latestScreeningBlocked(db, u.id))) candidates.push(u);
    } catch (e) {
      console.error("forge tick", e);
    }
  }

  for (const u of candidates) {
    try {
      await remind(deps, u, now, today, m);
    } catch (e) {
      console.error("forge tick", e);
    }
  }

  for (const u of candidates) {
    try {
      if (u.aiEnabled && (await hasWeeklyRow(deps, u.id, m))) await generateNote(deps, u.id);
    } catch (e) {
      console.error("forge tick", e);
    }
  }
}

async function hasWeeklyRow({ db }: TickDeps, userId: string, m: string): Promise<boolean> {
  const [row] = await db
    .select({ id: energyTargets.id })
    .from(energyTargets)
    .where(
      and(
        eq(energyTargets.userId, userId),
        eq(energyTargets.kind, "weekly"),
        eq(energyTargets.weekStart, m),
      ),
    )
    .limit(1);
  return row !== undefined;
}

async function remind(deps: TickDeps, u: Candidate, now: Date, today: string, m: string) {
  const { db, push, env } = deps;

  // Monday 07:00–11:00: compute this week's check-in row, like opening the app (Decision 5).
  // Runs without push too, so the weekly note has its row.
  let weeklyReady = false;
  let weeklyHeld = false;
  if (m === today && inWindow(now, REMINDERS.weekly)) {
    try {
      const view = await loadTargets(db, u.id, now);
      weeklyReady = view.intake !== null && view.intake.answer === null;
      weeklyHeld = DATA_HOLDS.includes(view.status);
    } catch (e) {
      // The weigh-in reminder still goes out.
      console.error("forge tick", e);
    }
  }
  if (!push || !u.hasPush) return;

  const [habit, weighed, flagged, sent] = await Promise.all([
    loadHabit(db, u.id, now),
    db
      .select({ day: weighIns.day })
      .from(weighIns)
      .where(and(eq(weighIns.userId, u.id), eq(weighIns.day, today)))
      .limit(1),
    // Any mark (ill, away, another break): the check-in leaves that day's weigh-in out.
    db
      .select({ day: dayFlags.day })
      .from(dayFlags)
      .where(and(eq(dayFlags.userId, u.id), eq(dayFlags.day, today)))
      .limit(1),
    db
      .select({ kind: pushLog.kind })
      .from(pushLog)
      .where(and(eq(pushLog.userId, u.id), eq(pushLog.localDate, today))),
  ]);
  const due = dueReminders({
    now,
    preferredTime: u.preferredTime,
    weighedToday: weighed.length > 0,
    excusedToday: flagged.length > 0,
    habit: habit ?? NO_HABIT,
    weeklyReady,
    weeklyHeld,
    sentToday: sent.map((s) => s.kind),
  });
  for (const r of due) {
    // The primary key is the claim: a second tick or a restarted process gets no row back.
    // The claim stays when sending fails: no catch-up, no duplicate.
    const claimed = await db
      .insert(pushLog)
      .values({ userId: u.id, kind: r.kind, localDate: today, createdAt: now })
      .onConflictDoNothing()
      .returning({ kind: pushLog.kind });
    if (claimed.length === 0) continue;
    await sendToUser(db, push, u.id, reminderPayload(r.kind, r.variant, env.ORIGIN, today), {
      ttl: r.ttlSeconds,
      topic: r.kind,
    });
  }
}
