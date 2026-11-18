import {
  type FoodLogItem,
  type FoodRecent,
  type FoodToday,
  foodDayAt,
  foodTime,
  foodTotals,
  localDate,
  type RecentFood,
  type SyncOp,
  type TodayTargets,
} from "@forge/engine";
import { type Query, queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { ApiError, api } from "../lib/api.ts";
import { readCopy, saveCopy } from "../lib/savedCopy.ts";
import { currentDb } from "./db.ts";
import { enqueue, flushOutbox, onRefused, onSent } from "./outbox.ts";

// Food lines are logged and deleted through the outbox (food.log / food.delete), so a meal is
// counted at once, signal or not. What the screen shows is the server's list for a day (today's,
// or the copy of it saved on this device) with the ops still queued here applied on top.

type FoodLogOp = Extract<SyncOp, { op: "food.log" }>;
type SavedDay = Pick<FoodToday, "day" | "items">;

const SAVED_TODAY = "food.today";

// Which meal and day a time belongs to is the engine's (food.ts).
export { type Meal, mealOf } from "@forge/engine";

/** "07:30": the time of an instant in Vietnam. */
export const timeOf = foodTime;

/** The instant of "07:30" on a Vietnam day. */
export const atTime = (day: string, hhmm: string): Date => new Date(`${day}T${hhmm}:00+07:00`);

// The day picked on Bữa ăn's card, null while it shows its own (today, or the day being lived in
// the small hours): the meal sheet opens on it. Module state, as the card and the sheet only meet
// in the page; the card clears it when it goes.
let shownDay: string | null = null;
export const foodShownDay = () => shownDay;
export const setFoodShownDay = (day: string | null) => {
  shownDay = day;
};

const byTime = (a: FoodLogItem, b: FoodLogItem) =>
  a.loggedAt < b.loggedAt ? -1 : a.loggedAt > b.loggedAt ? 1 : 0;

/**
 * A queued food.log as a line. An op queued before it carried `estimate` counts a store dish as an
 * estimate (every store dish is unverified today). Once sent, the server's row takes its place.
 */
const lineOf = (op: FoodLogOp): FoodLogItem => ({
  id: op.id,
  loggedAt: op.loggedAt,
  foodId: op.foodId,
  name: op.name,
  size: op.size,
  quantity: op.quantity,
  kcal: op.kcal,
  proteinG: op.proteinG,
  fatG: op.fatG ?? null,
  carbG: op.carbG ?? null,
  estimate: op.estimate ?? op.foodId !== null,
});

/** `day`'s lines with queued ops applied in order; a server row wins over its own queued log. */
export function withQueued(day: string, items: FoodLogItem[], ops: SyncOp[]): FoodLogItem[] {
  const lines = new Map(items.map((item) => [item.id, item]));
  for (const op of ops) {
    if (op.op === "food.log") {
      if (op.replaces) lines.delete(op.replaces);
      if (op.day === day && !lines.has(op.id)) lines.set(op.id, lineOf(op));
    } else if (op.op === "food.delete") lines.delete(op.id);
  }
  // Stable: lines logged at the same instant keep the server's order.
  return [...lines.values()].sort(byTime);
}

/**
 * Folds food ops the server just took into today's saved copy. Without it, a line sent by the
 * flush right after enqueue() would be in neither the outbox nor the copy, and would drop out of
 * the rings if the GET that follows fails. A fresh GET replaces the copy as before.
 */
export function foldSentFood(ops: SyncOp[]): void {
  const food = ops.filter((op) => op.op === "food.log" || op.op === "food.delete");
  if (food.length === 0) return;
  const today = localDate(new Date());
  const saved = readCopy<SavedDay>(SAVED_TODAY);
  const base: SavedDay = saved?.day === today ? saved : { day: today, items: [] };
  saveCopy(SAVED_TODAY, { day: today, items: withQueued(today, base.items, food) });
}
onSent(foldSentFood);

const dayOf = (day: string, items: FoodLogItem[]): FoodToday => ({
  day,
  items,
  totals: foodTotals(items),
});

/**
 * GET /api/food/today (`day` null) or /api/food/day with this device's queued food ops applied.
 * Today, offline, on a timeout or a 5xx, starts from its saved copy, or from nothing; a 4xx (403
 * blocked) is final.
 */
async function fetchFoodDay(day: string | null): Promise<FoodToday> {
  const db = currentDb();
  // Read before the flush: an op it sends must still show if the GET then fails. An op the server
  // refuses is in the dead letter table once the flush is over, and is left out below.
  const queued = (await db.outbox.toArray()).map((row) => row.op);
  await flushOutbox().catch(() => {});
  let base: SavedDay;
  try {
    const fresh = await api<FoodToday>(day ? `/api/food/day?day=${day}` : "/api/food/today");
    base = { day: fresh.day, items: fresh.items };
    // The server's own answer only: a saved queued line could outlive its refusal.
    if (!day) saveCopy(SAVED_TODAY, base);
  } catch (err) {
    // ponytail: only today is saved on the device; a past day waits for the network, as its
    // queued lines alone would pass for the whole day.
    if (day || (err instanceof ApiError && err.status < 500)) throw err;
    const today = localDate(new Date());
    const saved = readCopy<SavedDay>(SAVED_TODAY);
    base = saved?.day === today ? saved : { day: today, items: [] };
  }
  const refused = new Set(
    (await db.deadLetter.toArray()).map((row) => `${row.op.op} ${row.op.id}`),
  );
  const ops = queued.filter((op) => !refused.has(`${op.op} ${op.id}`));
  return dayOf(base.day, withQueued(base.day, base.items, ops));
}

// networkMode "always": the default pauses while the browser reports offline, so the saved copy
// and the queued lines would never show. retry false: what the queryFn throws is final.
// refetchOnReconnect: TanStack turns it off for "always" (as nextSessionQueryOptions).
export const foodTodayQueryOptions = queryOptions({
  queryKey: ["food", "today"],
  queryFn: () => fetchFoodDay(null),
  networkMode: "always",
  retry: false,
  refetchOnReconnect: true,
});

/**
 * One of the 7 days before today, for Bữa ăn's day switch and for the day being lived in the small
 * hours (useFoodNow); offline it fails, it has no copy.
 */
export const foodDayQueryOptions = (day: string) =>
  queryOptions({
    queryKey: ["food", "day", day],
    queryFn: () => fetchFoodDay(day),
    networkMode: "always",
    retry: false,
    refetchOnReconnect: true,
  });

/**
 * The food day Hôm nay shows: its date, its dishes and, when it is not today's, its own targets.
 * Food ends its day at 04:00 (engine foodDayAt): in the small hours the day being lived is the
 * evening before, and the server sends that day's targets as `targets.living`. Then the rings, the
 * checklist's food rows, the meals card and the dish suggestions all read that day, so a dinner
 * logged at 02:00 moves what he sees. Today's as before (`lived` false, `targets` null) at any
 * other hour, with a copy of the targets that has no `living` (an older one, the first night of
 * use), and when that day cannot be read: a past day has no copy on the device, so offline it
 * fails and today's shows, never a wait that does not end.
 */
export function useFoodNow(targets: Pick<TodayTargets, "day" | "living"> | null | undefined): {
  day: string;
  lived: boolean;
  data: FoodToday | undefined;
  error: unknown;
  targets: { targetKcal: number; proteinG: number } | null;
} {
  const now = new Date();
  const today = localDate(now);
  // A copy fetched before 04:00 and read after it names a day that is over: the clock decides.
  const living =
    targets?.living && targets.day === today && targets.living.day === foodDayAt(now)
      ? targets.living
      : null;
  const todays = useQuery(foodTodayQueryOptions);
  const past = useQuery({ ...foodDayQueryOptions(living?.day ?? today), enabled: living !== null });
  if (living && (past.data || !past.isError))
    return { day: living.day, lived: true, data: past.data, error: null, targets: living };
  return { day: today, lived: false, data: todays.data, error: todays.error, targets: null };
}

/** The food.log ops the server refused for good, still on this device (the dead letter table). */
async function refusedLogs() {
  const rows = await currentDb().deadLetter.toArray();
  return rows.flatMap((row) => (row.op.op === "food.log" ? [{ seq: row.seq, op: row.op }] : []));
}

/** Whether the server has already refused one of `items` (the flush can beat the screen to it). */
export async function anyRefused(items: FoodLogItem[]): Promise<boolean> {
  const ids = new Set(items.map((item) => item.id));
  return (await refusedLogs()).some((row) => ids.has(row.op.id));
}

/**
 * The lines the server refused, of any day: not saved, so on no day's list and in no total. They
 * stay on this device until sent again or dropped (useFoodLog's retry and remove).
 */
export const foodUnsavedQueryOptions = queryOptions({
  queryKey: ["food", "unsaved"],
  queryFn: async (): Promise<FoodLogItem[]> => {
    // As a day's list: a line refused by the flush under way is in the table once it is over.
    await flushOutbox().catch(() => {});
    return (await refusedLogs()).map((row) => lineOf(row.op));
  },
  networkMode: "always",
  retry: false,
});

/**
 * The refused lines, read again whenever the server refuses another; `onNew` hears of those as
 * they come, to say so at once.
 */
export function useUnsavedFood(onNew: (items: FoodLogItem[]) => void): FoodLogItem[] {
  const queryClient = useQueryClient();
  // A ref, so a new callback on each render does not subscribe again.
  const heard = useRef(onNew);
  heard.current = onNew;
  useEffect(
    () =>
      onRefused((ops) => {
        const lines = ops.flatMap((op) => (op.op === "food.log" ? [lineOf(op)] : []));
        if (lines.length === 0) return;
        // The day lists too: a refused line leaves the day it was shown on.
        void queryClient.invalidateQueries({ queryKey: ["food"] });
        heard.current(lines);
      }),
    [queryClient],
  );
  return useQuery(foodUnsavedQueryOptions).data ?? [];
}

/** A list the meal sheet reads: offline, on a timeout or a 5xx the last one saved (of any day). */
const savedList = (name: "recent" | "mine") =>
  queryOptions({
    queryKey: ["food", name],
    queryFn: async (): Promise<FoodRecent> => {
      try {
        const fresh = await api<FoodRecent>(`/api/food/${name}`);
        saveCopy(`food.${name}`, fresh);
        return fresh;
      } catch (err) {
        const definite = err instanceof ApiError && err.status < 500;
        const saved = definite ? null : readCopy<FoodRecent>(`food.${name}`);
        if (saved) return saved;
        throw err;
      }
    },
    networkMode: "always",
    retry: false,
    refetchOnReconnect: true,
  });

/** "Món quen": the dishes of the last 30 days he logs most. */
export const foodRecentQueryOptions = savedList("recent");

/**
 * "Món của bạn": the dishes he typed in or took from the AI in the past year, searched in the
 * meal sheet with the store. ponytail: a line still queued is not in it until it is sent.
 */
export const foodMineQueryOptions = savedList("mine");

const opOf = (item: FoodLogItem): FoodLogOp => ({
  op: "food.log",
  id: item.id,
  loggedAt: item.loggedAt,
  day: localDate(new Date(item.loggedAt)),
  foodId: item.foodId,
  name: item.name,
  size: item.size,
  quantity: item.quantity,
  kcal: item.kcal,
  proteinG: item.proteinG,
  fatG: item.fatG,
  carbG: item.carbG,
  estimate: item.estimate,
});

/** A logged line as what a new log of it needs (Hoàn tác of a delete logs a copy). */
export const asNew = ({ id: _id, loggedAt: _at, ...line }: FoodLogItem): RecentFood => line;

/** Every day's list on this device: today's and a past day's. */
const DAY_LISTS = {
  queryKey: ["food"],
  predicate: (query: Query) => query.queryKey[1] === "today" || query.queryKey[1] === "day",
};

/** Logs and deletes food lines through the outbox; the day they are on shows the change at once. */
export function useFoodLog() {
  const queryClient = useQueryClient();
  const show = async (ops: SyncOp[]) => {
    // A fetch already under way read the outbox before this change. Left running, it would land
    // without the change, and an invalidation would only join it while there is no data yet.
    await queryClient.cancelQueries(DAY_LISTS);
    // As a fetch applies queued ops: each line lands on its own day only, so one eaten yesterday
    // never reaches today's rings.
    queryClient.setQueriesData<FoodToday>(
      DAY_LISTS,
      (prev) => prev && dayOf(prev.day, withQueued(prev.day, prev.items, ops)),
    );
    // Then the real lists: the server's (or the saved copy) with whatever is still queued.
    void queryClient.invalidateQueries({ queryKey: ["food"] });
  };
  return {
    /** Queues the lines as eaten at `at` (now by default) and resolves with them. */
    async add(lines: RecentFood[], at = new Date()): Promise<FoodLogItem[]> {
      const loggedAt = at.toISOString();
      const items = lines.map((line) => ({ ...line, id: crypto.randomUUID(), loggedAt }));
      const ops = items.map(opOf);
      await enqueue(ops);
      await show(ops);
      return items;
    },
    /**
     * An edit: the line logged again, as changed, under a new id at `at`, replacing the old one.
     * One op: the server drops the old line in the same transaction, only once the new one is in.
     */
    async replace(old: FoodLogItem, line: RecentFood, at: Date): Promise<FoodLogItem> {
      const item = { ...line, id: crypto.randomUUID(), loggedAt: at.toISOString() };
      const op = { ...opOf(item), replaces: old.id };
      await enqueue([op]);
      await show([op]);
      return item;
    },
    /** Deletes the lines; one the server refused is only dropped here, as the server has none. */
    async remove(items: FoodLogItem[]): Promise<void> {
      const refused = new Map((await refusedLogs()).map((row) => [row.op.id, row.seq]));
      await currentDb().deadLetter.bulkDelete(items.flatMap((item) => refused.get(item.id) ?? []));
      const at = new Date().toISOString();
      const ops = items
        .filter((item) => !refused.has(item.id))
        .map((item) => ({ op: "food.delete" as const, id: item.id, at }));
      if (ops.length > 0) await enqueue(ops);
      await show(ops);
    },
    /**
     * Sends a refused line again under a new id, as it was (an edit still replaces its old line);
     * a time still to come, the usual cause, becomes now. Queued first: a kill in between leaves
     * the line both queued and listed as unsaved, never lost.
     */
    async retry(item: FoodLogItem): Promise<void> {
      const row = (await refusedLogs()).find((r) => r.op.id === item.id);
      if (!row) return;
      const now = new Date();
      const at = new Date(item.loggedAt) > now ? now : new Date(item.loggedAt);
      const next = { ...item, id: crypto.randomUUID(), loggedAt: at.toISOString() };
      const op = { ...opOf(next), ...(row.op.replaces && { replaces: row.op.replaces }) };
      await enqueue([op]);
      await currentDb().deadLetter.delete(row.seq);
      await show([op]);
    },
  };
}
