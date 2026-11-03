import { exerciseById } from "@forge/content";
import { declaredLoads } from "@forge/db";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { readBody } from "../http/body.ts";

const declaredLoadsBody = z.object({
  items: z
    .array(
      z.object({
        exerciseId: z.string().refine((id) => exerciseById(id) !== undefined, {
          error: "Bài tập không có trong danh sách",
        }),
        loadKg: z.number().gt(0, { error: "Mức tạ phải lớn hơn 0 kg" }).max(500, {
          error: "Mức tạ tối đa 500 kg",
        }),
        reps: z.number().int().min(1).max(10, { error: "Số lần phải từ 1 đến 10" }),
      }),
    )
    .refine((items) => new Set(items.map((i) => i.exerciseId)).size === items.length, {
      error: "Mỗi bài chỉ nhập một lần",
    }),
});

export function declaredLoadRoutes(deps: AppDeps) {
  const { db, now } = deps;
  return new Hono<AuthVars>().put("/declared-loads", requireUser(deps), async (c) => {
    const body = await readBody(c, declaredLoadsBody);
    if (!body.ok) return body.response;
    const userId = c.var.user.id;
    const { items } = body.data;
    const declaredAt = now();
    // PUT replaces every declared load of the user.
    await db.transaction(async (tx) => {
      await tx.delete(declaredLoads).where(eq(declaredLoads.userId, userId));
      if (items.length) {
        await tx.insert(declaredLoads).values(items.map((i) => ({ ...i, userId, declaredAt })));
      }
    });
    return c.json({ items });
  });
}
