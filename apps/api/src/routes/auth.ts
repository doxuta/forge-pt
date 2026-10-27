import { type Db, passkeys, users, webauthnChallenges } from "@forge/db";
import { generateAuthenticationOptions, generateRegistrationOptions } from "@simplewebauthn/server";
import { and, DrizzleQueryError, eq, gt, lte, sql, TransactionRollbackError } from "drizzle-orm";
import { type Context, Hono } from "hono";
import { getCookie } from "hono/cookie";
import { z } from "zod";
import type { AppDeps } from "../app.ts";
import { checkInvite, consumeInvite, getInvite } from "../auth/invites.ts";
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

// 23505: a concurrent register/verify for the same invite already inserted this user id.
const isUniqueViolation = (err: unknown) =>
  err instanceof DrizzleQueryError &&
  (err.cause as { code?: string } | undefined)?.code === "23505";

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
  // Message only: the error never carries the credential, and test output stays quiet.
  const failed =
    (what: string) =>
    (err: unknown): { verified: false; newCounter: number } => {
      if (env.NODE_ENV !== "test") {
        const message = err instanceof Error ? err.message : "unknown error";
        console.warn(`passkey ${what} verification failed: ${message}`);
      }
      return { verified: false, newCounter: 0 };
    };

  return new Hono()
    .use("/auth/*", async (c, next) => {
      // CSRF guard: browsers always send Origin on cross-site POSTs (SameSite=Lax alone does not
      // stop a cross-site login/logout).
      const origin = c.req.header("origin");
      if (origin && origin !== env.ORIGIN) return c.json({ error: "bad_origin" }, 403);
      await next();
    })
    .post("/auth/register/options", async (c) => {
      const body = await parseBody(c, registerOptionsBody);
      if (!body) return c.json({ error: "invalid_body" }, 400);
      const t = now();
      const invite = await getInvite(db, body.inviteCode, t);
      if (!invite) return c.json({ error: "invite_not_found" }, 404);
      if (invite.status === "used") return c.json({ error: "invite_used" }, 409);
      if (invite.status === "expired") return c.json({ error: "invite_expired" }, 410);

      // The invite id becomes the user id and the WebAuthn user handle, so a retry with the same
      // invite reuses the handle and the authenticator replaces an orphaned passkey.
      const options = await generateRegistrationOptions({
        rpName: env.RP_NAME,
        rpID: env.RP_ID,
        userName: body.displayName,
        userDisplayName: body.displayName,
        userID: uuidToBytes(invite.id),
        attestationType: "none",
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
      });
      const challengeId = await issueChallenge(
        db,
        {
          challenge: options.challenge,
          kind: "register",
          inviteId: invite.id,
          displayName: body.displayName,
        },
        t,
      );
      return c.json({ challengeId, options });
    })
    .post("/auth/register/verify", async (c) => {
      const body = await parseBody(c, registerVerifyBody);
      if (!body) return c.json({ error: "invalid_body" }, 400);
      const t = now();
      const challenge = await takeChallenge(db, body.challengeId, "register", t);
      const { inviteId: userId, displayName } = challenge ?? {};
      if (!challenge || !userId || !displayName) {
        return c.json({ error: "challenge_expired" }, 400);
      }
      // The code must name the invite the options call was issued for (and whose id is the handle).
      if ((await getInvite(db, body.inviteCode, t))?.id !== userId) {
        return c.json({ error: "invite_mismatch" }, 400);
      }

      const result = await webauthn
        .verifyRegistration({
          response: body.response,
          expectedChallenge: challenge.challenge,
          ...expected,
        })
        .catch(failed("registration"));
      if (!result.verified) return c.json({ error: "verification_failed" }, 400);

      const created = await db
        .transaction(async (tx) => {
          // The user row must exist first: invites.used_by references it. A concurrent verify for
          // the same invite fails right here on the primary key.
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
          if (err instanceof TransactionRollbackError || isUniqueViolation(err)) return null;
          throw err;
        });
      if (!created) {
        // Rolled back: say whether the invite expired since options or someone else used it.
        return (await checkInvite(db, body.inviteCode, t)) === "expired"
          ? c.json({ error: "invite_expired" }, 410)
          : c.json({ error: "invite_used" }, 409);
      }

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
        .catch(failed("login"));
      if (!result.verified) return c.json({ error: "verification_failed" }, 400);

      await db
        .update(passkeys)
        // Never backwards, even if a verifier reports a lower counter.
        .set({ counter: sql`greatest(${passkeys.counter}, ${result.newCounter})`, lastUsedAt: t })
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
