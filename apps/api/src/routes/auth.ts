import { randomUUID } from "node:crypto";
import { type Db, passkeys, users, webauthnChallenges } from "@forge/db";
import { generateAuthenticationOptions, generateRegistrationOptions } from "@simplewebauthn/server";
import { and, eq, gt, lte, TransactionRollbackError } from "drizzle-orm";
import { type Context, Hono } from "hono";
import { getCookie } from "hono/cookie";
import { z } from "zod";
import type { AppDeps } from "../app.ts";
import { checkInvite, consumeInvite } from "../auth/invites.ts";
import {
  clearSessionCookie,
  requireUser,
  SESSION_COOKIE,
  setSessionCookie,
} from "../auth/middleware.ts";
import { createSession, deleteSession, type User } from "../auth/sessions.ts";
import { simpleWebAuthnVerifier, uuidToBytes } from "../auth/webauthn.ts";

const CHALLENGE_TTL_MS = 5 * 60_000;

const registerOptionsBody = z.object({
  inviteCode: z.string().min(1),
  displayName: z.string().trim().min(1).max(60),
});
const registerVerifyBody = z.object({
  challengeId: z.uuid(),
  inviteCode: z.string().min(1),
  response: z.unknown(),
});
const loginVerifyBody = z.object({
  challengeId: z.uuid(),
  response: z.looseObject({ id: z.string().min(1) }),
});

async function parseBody<T extends z.ZodType>(c: Context, schema: T) {
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  return parsed.success ? parsed.data : null;
}

const publicUser = ({ id, displayName, role, aiEnabled }: User) => ({
  id,
  displayName,
  role,
  aiEnabled,
});

type ChallengeInsert = Omit<typeof webauthnChallenges.$inferInsert, "expiresAt">;

async function issueChallenge(db: Db, values: ChallengeInsert, now: Date): Promise<string> {
  // Verify consumes challenges; abandoned ones (anyone may call login/options) are swept here.
  await db.delete(webauthnChallenges).where(lte(webauthnChallenges.expiresAt, now));
  const [row] = await db
    .insert(webauthnChallenges)
    .values({ ...values, expiresAt: new Date(now.getTime() + CHALLENGE_TTL_MS) })
    .returning({ id: webauthnChallenges.id });
  return row.id;
}

/**
 * Single use: deleting before verifying means a replayed assertion finds no challenge. This is
 * the only replay barrier for synced passkeys, whose signature counter stays 0.
 */
async function takeChallenge(db: Db, id: string, kind: "register" | "login", now: Date) {
  const [row] = await db
    .delete(webauthnChallenges)
    .where(
      and(
        eq(webauthnChallenges.id, id),
        eq(webauthnChallenges.kind, kind),
        gt(webauthnChallenges.expiresAt, now),
      ),
    )
    .returning();
  return row ?? null;
}

export function authRoutes(deps: AppDeps) {
  const { db, env, now } = deps;
  const webauthn = deps.webauthn ?? simpleWebAuthnVerifier;
  const expected = { expectedOrigin: env.ORIGIN, expectedRPID: env.RP_ID };

  return new Hono()
    .post("/auth/register/options", async (c) => {
      const body = await parseBody(c, registerOptionsBody);
      if (!body) return c.json({ error: "invalid_body" }, 400);
      const t = now();
      const status = await checkInvite(db, body.inviteCode, t);
      if (status === "used") return c.json({ error: "invite_used" }, 409);
      if (status === "expired") return c.json({ error: "invite_expired" }, 410);
      if (status === "missing") return c.json({ error: "invite_not_found" }, 404);

      // The user id is fixed now and doubles as the WebAuthn user handle.
      const userId = randomUUID();
      const options = await generateRegistrationOptions({
        rpName: env.RP_NAME,
        rpID: env.RP_ID,
        userName: body.displayName,
        userDisplayName: body.displayName,
        userID: uuidToBytes(userId),
        attestationType: "none",
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
      });
      const challengeId = await issueChallenge(
        db,
        { challenge: options.challenge, kind: "register", userId, displayName: body.displayName },
        t,
      );
      return c.json({ challengeId, options });
    })
    .post("/auth/register/verify", async (c) => {
      const body = await parseBody(c, registerVerifyBody);
      if (!body) return c.json({ error: "invalid_body" }, 400);
      const t = now();
      const challenge = await takeChallenge(db, body.challengeId, "register", t);
      const { userId, displayName } = challenge ?? {};
      if (!challenge || !userId || !displayName) {
        return c.json({ error: "challenge_expired" }, 400);
      }

      const result = await webauthn
        .verifyRegistration({
          response: body.response,
          expectedChallenge: challenge.challenge,
          ...expected,
        })
        .catch(() => ({ verified: false as const }));
      if (!result.verified) return c.json({ error: "verification_failed" }, 400);

      const created = await db
        .transaction(async (tx) => {
          // The user row must exist first: invites.used_by references it.
          await tx.insert(users).values({ id: userId, displayName });
          const invite = await consumeInvite(tx, body.inviteCode, userId, t);
          if (!invite) return tx.rollback();
          const [user] = await tx
            .update(users)
            .set({ role: invite.role })
            .where(eq(users.id, userId))
            .returning();
          await tx.insert(passkeys).values({
            id: result.credentialId,
            userId,
            publicKey: result.publicKey,
            counter: result.counter,
            transports: result.transports,
          });
          const { token } = await createSession(tx, userId, t, env.SESSION_TTL_DAYS);
          return { user, token };
        })
        .catch((err) => {
          if (err instanceof TransactionRollbackError) return null;
          throw err;
        });
      if (!created) return c.json({ error: "invite_used" }, 409);

      setSessionCookie(c, env, created.token);
      return c.json({ user: publicUser(created.user) });
    })
    .post("/auth/login/options", async (c) => {
      const t = now();
      // No allowCredentials: the browser offers this site's discoverable passkeys.
      const options = await generateAuthenticationOptions({
        rpID: env.RP_ID,
        userVerification: "required",
      });
      const challengeId = await issueChallenge(
        db,
        { challenge: options.challenge, kind: "login" },
        t,
      );
      return c.json({ challengeId, options });
    })
    .post("/auth/login/verify", async (c) => {
      const body = await parseBody(c, loginVerifyBody);
      if (!body) return c.json({ error: "invalid_body" }, 400);
      const t = now();
      const challenge = await takeChallenge(db, body.challengeId, "login", t);
      if (!challenge) return c.json({ error: "challenge_expired" }, 400);

      const [passkey] = await db.select().from(passkeys).where(eq(passkeys.id, body.response.id));
      if (!passkey) return c.json({ error: "unknown_credential" }, 401);

      const result = await webauthn
        .verifyAuthentication({
          response: body.response,
          expectedChallenge: challenge.challenge,
          ...expected,
          credential: { id: passkey.id, publicKey: passkey.publicKey, counter: passkey.counter },
        })
        .catch(() => ({ verified: false, newCounter: 0 }));
      if (!result.verified) return c.json({ error: "verification_failed" }, 400);

      await db
        .update(passkeys)
        .set({ counter: result.newCounter, lastUsedAt: t })
        .where(eq(passkeys.id, passkey.id));
      const [user] = await db.select().from(users).where(eq(users.id, passkey.userId));
      const { token } = await createSession(db, passkey.userId, t, env.SESSION_TTL_DAYS);
      setSessionCookie(c, env, token);
      return c.json({ user: publicUser(user) });
    })
    .post("/auth/logout", async (c) => {
      const token = getCookie(c, SESSION_COOKIE);
      if (token) await deleteSession(db, token);
      clearSessionCookie(c, env);
      return c.body(null, 204);
    })
    .get("/me", requireUser(deps), (c) => c.json({ user: publicUser(c.var.user) }));
}
