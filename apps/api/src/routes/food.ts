import { foodById } from "@forge/content/foods";
import { type Db, foodLogItems } from "@forge/db";
import {
  addDays,
  type FoodRecent,
  type FoodToday,
  foodDayOk,
  foodTotals,
  localDate,
  nutrientsFor,
  type RecentFood,
} from "@forge/engine";
import { and, asc, desc, eq, gte, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { legacyParse, parseFood } from "../ai/food-parse.ts";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { requireNotBlocked } from "../auth/screening-guard.ts";
import { readBody } from "../http/body.ts";
import { flagBody } from "./nutrition.ts";

// Logging and deleting go through POST /api/sync (food.log, food.delete); searching the store runs
// on the device. These routes only read, plus the AI parse.

const TEXT = "Gõ món đã ăn, tối đa 200 ký tự";
export const parseBody = z.object({
  text: z.string({ error: TEXT }).normalize("NFC").trim().min(1, TEXT).max(200, TEXT),
  // "dish": the "Tìm bằng AI" row, its own budget and no fallback (spec §5.4). None, or one it does
  // not know: a bundle from before F1 reading a meal (see legacyParse).
  mode: z.enum(["read", "dish"]).optional().catch(undefined),
  lang: z.enum(["vi", "en"]).catch("vi"),
});

/** "Món quen": today and the 29 days before it, at most 8 chips. */
const RECENT = { days: 30, max: 8 } as const;
/** "Món của bạn": custom lines of today and the 364 days before it, at most 200 names. */
const MINE = { days: 365, max: 200 } as const;

const line = {
  id: foodLogItems.id,
  loggedAt: foodLogItems.loggedAt,
  foodId: foodLogItems.foodId,
  name: foodLogItems.name,
  size: foodLogItems.size,
  quantity: foodLogItems.quantity,
  kcal: foodLogItems.kcal,
  proteinG: foodLogItems.proteinG,
  fatG: foodLogItems.fatG,
  carbG: foodLogItems.carbG,
  estimate: foodLogItems.estimate,
};

/** A store dish as the store has it now (the server recomputes it on log anyway); null if gone. */
function asChip(row: RecentFood): RecentFood | null {
  if (row.foodId === null) return row;
  const food = foodById(row.foodId);
  if (!food || !row.size) return null;
  return {
    foodId: food.id,
    name: food.nameVi,
    size: row.size,
    quantity: row.quantity,
    ...nutrientsFor(food, row.size, row.quantity),
    estimate: !food.verified,
  };
}

const live = (userId: string) =>
  and(eq(foodLogItems.userId, userId), isNull(foodLogItems.deletedAt));

/** GET /api/food/today; also the assistant's context. */
export const foodToday = (db: Db, userId: string, at: Date) => foodDay(db, userId, localDate(at));

/** One Vietnam day's live lines in eating order, and their totals. */
export async function foodDay(db: Db, userId: string, day: string): Promise<FoodToday> {
  const rows = await db
    .select(line)
    .from(foodLogItems)
    .where(and(live(userId), eq(foodLogItems.day, day)))
    .orderBy(asc(foodLogItems.loggedAt), asc(foodLogItems.createdAt), asc(foodLogItems.id));
  const items = rows.map((r) => ({ ...r, loggedAt: r.loggedAt.toISOString() }));
  return { day, items, totals: foodTotals(items) };
}

export function foodRoutes(deps: AppDeps) {
  const { db, now } = deps;
  return new Hono<AuthVars>()
    .get("/food/today", requireUser(deps), requireNotBlocked(deps), async (c) =>
      c.json(await foodToday(db, c.var.user.id, now())),
    )
    .get("/food/day", requireUser(deps), requireNotBlocked(deps), async (c) => {
      // A day whose meals can still be logged and fixed: today or one of the 7 days before, every
      // day the outbox still takes a line for and Tuần qua counts.
      const day = c.req.query("day") ?? "";
      if (!flagBody.shape.day.safeParse(day).success || !foodDayOk(day, localDate(now())))
        return c.json({ error: "invalid", message: "Ngày không hợp lệ" }, 422);
      return c.json(await foodDay(db, c.var.user.id, day));
    })
    .get("/food/recent", requireUser(deps), requireNotBlocked(deps), async (c) => {
      const since = addDays(localDate(now()), -(RECENT.days - 1));
      const rows = await db
        .select(line)
        .from(foodLogItems)
        .where(and(live(c.var.user.id), gte(foodLogItems.day, since)))
        .orderBy(desc(foodLogItems.loggedAt));
      // Store dishes group by (dish, size, quantity), custom entries by (name, kcal, protein).
      // Rows come newest first, so each group's first row is its latest and the map keeps groups
      // in order of their latest line.
      const groups = new Map<string, { chip: RecentFood | null; count: number }>();
      for (const { id: _id, loggedAt: _at, ...row } of rows) {
        const key = JSON.stringify(
          row.foodId === null
            ? [null, row.name, row.kcal, row.proteinG]
            : [row.foodId, row.size, row.quantity],
        );
        const group = groups.get(key);
        if (group) group.count++;
        else groups.set(key, { chip: asChip(row), count: 1 });
      }
      // Stable sort: equal counts stay most recent first.
      const items = [...groups.values()]
        .sort((a, b) => b.count - a.count)
        .flatMap((g) => (g.chip ? [g.chip] : []))
        .slice(0, RECENT.max);
      return c.json({ items } satisfies FoodRecent);
    })
    .get("/food/mine", requireUser(deps), requireNotBlocked(deps), async (c) => {
      // Spec §5.6: the dishes he typed or took from the AI, searched on the device with the store.
      // ponytail: derived from his log, so a name is gone once its last line is deleted; a table of
      // its own if the owner ever misses one. No shared table of AI numbers: the first one would be
      // everyone's for good with no way to fix it, and one person's logged lines already keep his.
      const since = addDays(localDate(now()), -(MINE.days - 1));
      const rows = await db
        .select(line)
        .from(foodLogItems)
        .where(and(live(c.var.user.id), isNull(foodLogItems.foodId), gte(foodLogItems.day, since)))
        .orderBy(desc(foodLogItems.loggedAt));
      // One per name, its latest line; the key keeps the marks (Bánh bơ is not Bánh bò).
      const latest = new Map<string, RecentFood>();
      for (const { id: _id, loggedAt: _at, ...row } of rows) {
        const key = row.name.normalize("NFC").toLowerCase();
        if (!latest.has(key)) latest.set(key, row);
      }
      return c.json({ items: [...latest.values()].slice(0, MINE.max) } satisfies FoodRecent);
    })
    .post("/food/parse", requireUser(deps), requireNotBlocked(deps), async (c) => {
      const body = await readBody(c, parseBody);
      if (!body.ok) return body.response;
      const { text, mode, lang } = body.data;
      const parse = await parseFood(deps, c.var.user.id, text, { mode: mode ?? "read", lang });
      return c.json(mode ? parse : legacyParse(parse));
    });
}
