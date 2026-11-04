import { FULL_GYM } from "@forge/content";
import { userEquipment } from "@forge/db";
import { eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import type { AppDeps } from "../app.ts";
import { type AuthVars, requireUser } from "../auth/middleware.ts";
import { readBody } from "../http/body.ts";

const equipmentBody = z.object({
  equipmentIds: z.array(
    z.string().refine((id) => FULL_GYM.has(id), { error: "Có dụng cụ không nằm trong danh sách" }),
  ),
});

export function equipmentRoutes(deps: AppDeps) {
  const { db } = deps;
  const listFor = async (userId: string) => {
    const rows = await db
      .select({ id: userEquipment.equipmentId })
      .from(userEquipment)
      .where(eq(userEquipment.userId, userId))
      .orderBy(userEquipment.equipmentId);
    return rows.map((r) => r.id);
  };
  return new Hono<AuthVars>()
    .get("/equipment", requireUser(deps), async (c) => {
      return c.json({ equipmentIds: await listFor(c.var.user.id) });
    })
    .put("/equipment", requireUser(deps), async (c) => {
      const body = await readBody(c, equipmentBody);
      if (!body.ok) return body.response;
      const userId = c.var.user.id;
      const ids = [...new Set(body.data.equipmentIds)];
      // PUT replaces the whole set. One at a time per user: an overlapping DELETE cannot see what
      // the other PUT just inserted, so its INSERT would hit the primary key and answer 500.
      await db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);
        await tx.delete(userEquipment).where(eq(userEquipment.userId, userId));
        if (ids.length) {
          await tx
            .insert(userEquipment)
            .values(ids.map((equipmentId) => ({ userId, equipmentId })));
        }
      });
      return c.json({ equipmentIds: await listFor(userId) });
    });
}
