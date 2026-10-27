import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import type { AppDeps } from "../app.ts";
import type { Env } from "../env.ts";
import { getSessionUser, type User } from "./sessions.ts";

export const SESSION_COOKIE = "forge_session";

const cookieOptions = (env: Env) => ({
  httpOnly: true,
  secure: env.ORIGIN.startsWith("https://"),
  sameSite: "Lax" as const,
  path: "/",
});

export function setSessionCookie(c: Context, env: Env, token: string) {
  setCookie(c, SESSION_COOKIE, token, {
    ...cookieOptions(env),
    maxAge: env.SESSION_TTL_DAYS * 86_400,
  });
}

export function clearSessionCookie(c: Context, env: Env) {
  deleteCookie(c, SESSION_COOKIE, cookieOptions(env));
}

export type AuthVars = { Variables: { user: User } };

/** Sets `c.var.user`, or answers 401. Re-sends the cookie when the session was renewed. */
export function requireUser({ db, env, now }: AppDeps) {
  return createMiddleware<AuthVars>(async (c, next) => {
    const token = getCookie(c, SESSION_COOKIE);
    const session = token ? await getSessionUser(db, token, now(), env.SESSION_TTL_DAYS) : null;
    if (!token || !session) return c.json({ error: "unauthorized" }, 401);
    if (session.renewedUntil) setSessionCookie(c, env, token);
    c.set("user", session.user);
    await next();
  });
}
