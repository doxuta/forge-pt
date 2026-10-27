import { Hono } from "hono";
import type { AppDeps } from "../app.ts";
import { checkInvite } from "../auth/invites.ts";

export function inviteRoutes({ db, now }: AppDeps) {
  return new Hono().get("/invites/:code", async (c) => {
    return c.json({ status: await checkInvite(db, c.req.param("code"), now()) });
  });
}
