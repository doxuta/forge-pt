import {
  type FoodLogItem,
  type FoodRecent,
  type FoodToday,
  foodTotals,
  localDate,
  type RecentFood,
  type SyncOp,
} from "@forge/engine";
import { queryOptions, useQueryClient } from "@tanstack/react-query";
import { ApiError, api } from "../lib/api.ts";
import { readCopy, saveCopy } from "../lib/savedCopy.ts";
import { currentDb } from "./db.ts";
import { enqueue, flushOutbox, onSent } from "./outbox.ts";

// Food lines are logged and deleted through the outbox (food.log / food.delete), so a meal is
// counted at once, signal or not. What the screen shows is the server's list for today (or the
// copy saved on this device) with the ops still queued here applied on top.

type FoodLogOp = Extract<SyncOp, { op: "food.log" }>;
type SavedDay = Pick<FoodToday, "day" | "items">;

const SAVED_TODAY = "food.today";
const SAVED_RECENT = "food.recent";

export type Meal = "sang" | "trua" | "chieu" | "toi";

const VN_HH_MM = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "Asia/Ho_Chi_Minh",
});

/** "07:30": the time of an instant in Vietnam. */
export const timeOf = (at: Date): string => VN_HH_MM.format(at);

/** The instant of "07:30" on a Vietnam day. */
export const atTime = (day: string, hhmm: string): Date => new Date(`${day}T${hhmm}:00+07:00`);

/** The meal of a line, by its time in Vietnam: before 10:30, 14:30, 17:30, then the evening. */
export function mealOf(loggedAt: string): Meal {
  const hhmm = timeOf(new Date(loggedAt)); // "07:30": zero-padded, so strings compare
  if (hhmm < "10:30") return "sang";
  if (hhmm < "14:30") return "trua";
  if (hhmm < "17:30") return "chieu";
  return "toi";
}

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
    if (op.op === "food.log" && op.day === day && !lines.has(op.id)) lines.set(op.id, lineOf(op));
    else if (op.op === "food.delete") lines.delete(op.id);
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
 * GET /api/food/today with this device's queued food ops applied. Offline, on a timeout or a 5xx it
 * starts from today's saved copy, or from nothing; a 4xx (403 blocked) is final.
 */
async function fetchFoodToday(): Promise<FoodToday> {
  const db = currentDb();
  // Read before the flush: an op it sends must still show if the GET then fails. An op the server
  // refuses is in the dead letter table once the flush is over, and is left out below.
  const queued = (await db.outbox.toArray()).map((row) => row.op);
  await flushOutbox().catch(() => {});
  let base: SavedDay;
  try {
    const fresh = await api<FoodToday>("/api/food/today");
    base = { day: fresh.day, items: fresh.items };
    // The server's own answer only: a saved queued line could outlive its refusal.
    saveCopy(SAVED_TODAY, base);
  } catch (err) {
    if (err instanceof ApiError && err.status < 500) throw err;
    const day = localDate(new Date());
    const saved = readCopy<SavedDay>(SAVED_TODAY);
    base = saved?.day === day ? saved : { day, items: [] };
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
  queryFn: fetchFoodToday,
  networkMode: "always",
  retry: false,
  refetchOnReconnect: true,
});

/** "Món quen": offline, on a timeout or a 5xx the last saved list (of any day). */
export const foodRecentQueryOptions = queryOptions({
  queryKey: ["food", "recent"],
  queryFn: async (): Promise<FoodRecent> => {
    try {
      const fresh = await api<FoodRecent>("/api/food/recent");
      saveCopy(SAVED_RECENT, fresh);
      return fresh;
    } catch (err) {
      const definite = err instanceof ApiError && err.status < 500;
      const saved = definite ? null : readCopy<FoodRecent>(SAVED_RECENT);
      if (saved) return saved;
      throw err;
    }
  },
  networkMode: "always",
  retry: false,
  refetchOnReconnect: true,
});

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

/** Logs and deletes food lines through the outbox; Hôm nay shows the change at once. */
export function useFoodLog() {
  const queryClient = useQueryClient();
  const show = async (change: (items: FoodLogItem[]) => FoodLogItem[]) => {
    const { queryKey } = foodTodayQueryOptions;
    // A fetch already under way read the outbox before this change. Left running, it would land
    // without the change, and an invalidation would only join it while there is no data yet.
    await queryClient.cancelQueries({ queryKey });
    queryClient.setQueryData<FoodToday>(
      queryKey,
      (prev) => prev && dayOf(prev.day, change(prev.items)),
    );
    // Then the real list: the server's (or the saved copy) with whatever is still queued.
    void queryClient.invalidateQueries({ queryKey: ["food"] });
  };
  return {
    /** Queues the lines as eaten at `at` (now by default) and resolves with them. */
    async add(lines: RecentFood[], at = new Date()): Promise<FoodLogItem[]> {
      const loggedAt = at.toISOString();
      const items = lines.map((line) => ({ ...line, id: crypto.randomUUID(), loggedAt }));
      await enqueue(items.map(opOf));
      await show((current) => [...current, ...items].sort(byTime));
      return items;
    },
    /**
     * An edit: the line deleted and logged again, as changed, under a new id at `at`. The same two
     * ops as Xóa then Hoàn tác, in one write, so the server checks the new line like any other.
     * ponytail: no food.edit op. If the new line is refused (queued past a week), the old one is
     * still deleted; the refused op stays in the dead letter table on this device.
     */
    async replace(old: FoodLogItem, line: RecentFood, at: Date): Promise<FoodLogItem> {
      const item = { ...line, id: crypto.randomUUID(), loggedAt: at.toISOString() };
      const gone = { op: "food.delete" as const, id: old.id, at: new Date().toISOString() };
      await enqueue([gone, opOf(item)]);
      await show((current) => [...current.filter((i) => i.id !== old.id), item].sort(byTime));
      return item;
    },
    async remove(items: FoodLogItem[]): Promise<void> {
      const at = new Date().toISOString();
      await enqueue(items.map((item) => ({ op: "food.delete" as const, id: item.id, at })));
      const gone = new Set(items.map((item) => item.id));
      await show((current) => current.filter((item) => !gone.has(item.id)));
    },
  };
}
