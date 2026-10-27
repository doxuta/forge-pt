import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { authSessions, createTestDb, invites, passkeys, users } from "@forge/db";
import { isoBase64URL, isoCBOR } from "@simplewebauthn/server/helpers";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.ts";
import { createInvite } from "../src/auth/invites.ts";
import { simpleWebAuthnVerifier, type WebAuthnVerifier } from "../src/auth/webauthn.ts";
import { type Env, parseEnv } from "../src/env.ts";

const baseEnv = {
  NODE_ENV: "test",
  DATABASE_URL: "postgres://x",
  ORIGIN: "http://localhost:5173",
  RP_ID: "localhost",
  AI_MODEL_DEFAULT: "m",
};
const env = parseEnv(baseEnv);
const ai = { ping: async () => "up" as const, chat: async () => "" };

const t0 = new Date("2026-10-28T00:00:00Z");
const minutes = (n: number) => new Date(t0.getTime() + n * 60_000);
const days = (n: number) => new Date(t0.getTime() + n * 86_400_000);

function fakeVerifier(overrides: Partial<WebAuthnVerifier> = {}): WebAuthnVerifier {
  return {
    verifyRegistration: vi.fn(async () => ({
      verified: true as const,
      credentialId: "cred-1",
      publicKey: new Uint8Array([1, 2, 3]),
      counter: 0,
      transports: ["internal"],
    })),
    verifyAuthentication: vi.fn(async () => ({ verified: true, newCounter: 0 })),
    ...overrides,
  };
}

async function setup(opts: { webauthn?: WebAuthnVerifier; env?: Env } = {}) {
  const db = await createTestDb();
  const { code: invite } = await createInvite(db, { role: "owner", now: t0 });
  const clock = { now: t0 };
  const webauthn = opts.webauthn ?? fakeVerifier();
  const app = createApp({ db, env: opts.env ?? env, ai, webauthn, now: () => clock.now });
  return { db, app, invite, clock, webauthn };
}

type App = Awaited<ReturnType<typeof setup>>["app"];

const post = (app: App, path: string, body: unknown = {}, cookie?: string) =>
  app.request(path, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });

const me = (app: App, cookie?: string) =>
  app.request("/api/me", { headers: cookie ? { cookie } : {} });

// Loose view of the JSON bodies these routes return.
type Body = {
  challengeId: string;
  options: Record<string, unknown> & { challenge: string; user: { id: string } };
  user: Record<string, unknown> & { id: string };
};
const json = (res: Response) => res.json() as Promise<Body>;

const cookiePair = (res: Response) => res.headers.get("set-cookie")!.split(";")[0]!;

async function registerOptions(app: App, inviteCode: string, displayName = "Tài") {
  const res = await post(app, "/api/auth/register/options", { inviteCode, displayName });
  return { res, body: await json(res) };
}

async function register(app: App, inviteCode: string, displayName = "Tài") {
  const { body: opt } = await registerOptions(app, inviteCode, displayName);
  const res = await post(app, "/api/auth/register/verify", {
    challengeId: opt.challengeId,
    inviteCode,
    response: {},
  });
  return { res, opt };
}

describe("passkey registration", () => {
  it("registers with a valid invite, consumes it and opens a session", async () => {
    const { app, invite, webauthn } = await setup();
    const { res, opt } = await register(app, invite);
    expect(res.status).toBe(200);

    // Registration options: discoverable credential, user verification required, no attestation.
    expect(opt.options.authenticatorSelection).toMatchObject({
      residentKey: "required",
      userVerification: "required",
    });
    expect(opt.options.attestation).toBe("none");
    expect(opt.options.rp).toEqual({ name: "Forge", id: "localhost" });
    expect(webauthn.verifyRegistration).toHaveBeenCalledWith({
      response: {},
      expectedChallenge: opt.options.challenge,
      expectedOrigin: "http://localhost:5173",
      expectedRPID: "localhost",
    });

    const cookie = res.headers.get("set-cookie")!;
    expect(cookie).toContain("forge_session=");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Path=/");
    expect(cookie).toContain("Max-Age=2592000");
    expect(cookie).not.toContain("Secure");

    const meRes = await me(app, cookiePair(res));
    const { user } = await json(meRes);
    expect(user).toMatchObject({ displayName: "Tài", role: "owner", aiEnabled: true });
    expect((await json(res)).user).toEqual(user);

    // The WebAuthn user handle is the new user's id (the invite id).
    const handle = Buffer.from(isoBase64URL.toBuffer(opt.options.user.id)).toString("hex");
    expect(handle).toBe(user.id.replaceAll("-", ""));
  });

  it("refuses a second registration with the same invite (409 invite_used)", async () => {
    const { app, invite, db } = await setup();
    // Two options calls while the invite is still valid, then two verifies.
    const { body: a } = await registerOptions(app, invite, "A");
    const { body: b } = await registerOptions(app, invite, "B");
    const verify = (challengeId: string) =>
      post(app, "/api/auth/register/verify", { challengeId, inviteCode: invite, response: {} });

    expect((await verify(a.challengeId)).status).toBe(200);
    const second = await verify(b.challengeId);
    expect(second.status).toBe(409);
    expect(await second.json()).toEqual({ error: "invite_used" });

    // The losing transaction left nothing behind.
    expect(await db.select().from(users)).toHaveLength(1);
    expect(await db.select().from(passkeys)).toHaveLength(1);
    expect(await db.select().from(authSessions)).toHaveLength(1);

    // A used invite is refused up front too.
    const used = await registerOptions(app, invite);
    expect(used.res.status).toBe(409);
    expect(used.body).toEqual({ error: "invite_used" });
  });

  it("uses the invite id as the one user handle for every options call", async () => {
    const { app, invite, db } = await setup();
    const { body: a } = await registerOptions(app, invite);
    const { body: b } = await registerOptions(app, invite);
    expect(a.options.user.id).toBe(b.options.user.id);
    const [row] = await db.select().from(invites);
    const handle = Buffer.from(isoBase64URL.toBuffer(a.options.user.id)).toString("hex");
    expect(handle).toBe(row!.id.replaceAll("-", ""));
  });

  it("lets exactly one of two concurrent verifies win; the loser gets 409, not 500", async () => {
    const { app, invite, db } = await setup();
    const { body: a } = await registerOptions(app, invite, "A");
    const { body: b } = await registerOptions(app, invite, "B");
    const verify = (challengeId: string) =>
      post(app, "/api/auth/register/verify", { challengeId, inviteCode: invite, response: {} });
    const results = await Promise.all([verify(a.challengeId), verify(b.challengeId)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const loser = results.find((r) => r.status === 409)!;
    expect(await loser.json()).toEqual({ error: "invite_used" });
    expect(await db.select().from(users)).toHaveLength(1);
  });

  it("returns 410 invite_expired when the invite expires between options and verify", async () => {
    const { app, invite, clock, db } = await setup();
    clock.now = new Date(days(7).getTime() - 2 * 60_000);
    const { body: opt } = await registerOptions(app, invite);
    clock.now = new Date(days(7).getTime() + 60_000);
    const res = await post(app, "/api/auth/register/verify", {
      challengeId: opt.challengeId,
      inviteCode: invite,
      response: {},
    });
    expect(res.status).toBe(410);
    expect(await res.json()).toEqual({ error: "invite_expired" });
    expect(await db.select().from(users)).toHaveLength(0);
  });

  it("refuses a verify whose invite code differs from the options call (400)", async () => {
    const { app, invite, db } = await setup();
    const { code: other } = await createInvite(db, { role: "member", now: t0 });
    const { body: opt } = await registerOptions(app, invite);
    const res = await post(app, "/api/auth/register/verify", {
      challengeId: opt.challengeId,
      inviteCode: other,
      response: {},
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invite_mismatch" });
    expect(await db.select().from(users)).toHaveLength(0);
  });

  it("refuses to replay a registration challenge (400 challenge_expired)", async () => {
    const { app, invite } = await setup();
    const { res, opt } = await register(app, invite);
    expect(res.status).toBe(200);
    const replay = await post(app, "/api/auth/register/verify", {
      challengeId: opt.challengeId,
      inviteCode: invite,
      response: {},
    });
    expect(replay.status).toBe(400);
    expect(await replay.json()).toEqual({ error: "challenge_expired" });
  });

  it("refuses an expired invite (410 invite_expired) and an unknown one (404)", async () => {
    const { app, invite, clock } = await setup();
    clock.now = days(8);
    const expired = await registerOptions(app, invite);
    expect(expired.res.status).toBe(410);
    expect(expired.body).toEqual({ error: "invite_expired" });

    const missing = await registerOptions(app, "nope");
    expect(missing.res.status).toBe(404);
    expect(missing.body).toEqual({ error: "invite_not_found" });
  });

  it("refuses an expired challenge (400 challenge_expired)", async () => {
    const { app, invite, clock, db } = await setup();
    const { body: opt } = await registerOptions(app, invite);
    clock.now = minutes(6);
    const res = await post(app, "/api/auth/register/verify", {
      challengeId: opt.challengeId,
      inviteCode: invite,
      response: {},
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "challenge_expired" });
    expect(await db.select().from(users)).toHaveLength(0);
  });

  it("returns 400 verification_failed when the verifier throws or rejects", async () => {
    const throwing = fakeVerifier({
      verifyRegistration: async () => {
        throw new Error("Unexpected registration response challenge");
      },
    });
    const { app, invite, db } = await setup({ webauthn: throwing });
    const { res } = await register(app, invite);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "verification_failed" });

    const rejecting = fakeVerifier({ verifyRegistration: async () => ({ verified: false }) });
    const s2 = await setup({ webauthn: rejecting });
    const r2 = await register(s2.app, s2.invite);
    expect(r2.res.status).toBe(400);
    expect(await r2.res.json()).toEqual({ error: "verification_failed" });

    expect(await db.select().from(users)).toHaveLength(0);
    expect(await s2.db.select().from(users)).toHaveLength(0);
  });

  it("maps a real @simplewebauthn/server rejection to 400 verification_failed", async () => {
    const { app, invite } = await setup({ webauthn: simpleWebAuthnVerifier });
    const { res } = await register(app, invite);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "verification_failed" });
  });

  it("logs a verifier exception (message only) outside tests", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const throwing = fakeVerifier({
        verifyRegistration: async () => {
          throw new Error("Unexpected registration response origin");
        },
      });
      const prod = parseEnv({ ...baseEnv, NODE_ENV: "production" });
      const { app, invite } = await setup({ webauthn: throwing, env: prod });
      const { res } = await register(app, invite);
      expect(res.status).toBe(400);
      expect(warn).toHaveBeenCalledOnce();
      expect(String(warn.mock.calls[0]![0])).toContain("Unexpected registration response origin");

      warn.mockClear();
      const quiet = await setup({ webauthn: throwing });
      await register(quiet.app, quiet.invite);
      expect(warn).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });

  it("rejects POST /api/auth/* from a foreign Origin (403 bad_origin)", async () => {
    const { app, invite } = await setup();
    const withOrigin = (path: string, origin: string, body: unknown = {}) =>
      app.request(path, {
        method: "POST",
        headers: { "content-type": "application/json", origin },
        body: JSON.stringify(body),
      });
    for (const path of [
      "/api/auth/register/options",
      "/api/auth/login/options",
      "/api/auth/login/verify",
      "/api/auth/logout",
    ]) {
      const res = await withOrigin(path, "https://evil.example");
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: "bad_origin" });
    }
    const same = await withOrigin("/api/auth/register/options", "http://localhost:5173", {
      inviteCode: invite,
      displayName: "Tài",
    });
    expect(same.status).toBe(200);
  });

  it("refuses a body over 64 KB with 413 payload_too_large", async () => {
    const { app } = await setup();
    const res = await post(app, "/api/auth/login/verify", { pad: "x".repeat(64 * 1024) });
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: "payload_too_large" });
  });

  it("rejects a malformed body with 400 invalid_body", async () => {
    const { app, invite } = await setup();
    const res = await post(app, "/api/auth/register/verify", {
      challengeId: "not-a-uuid",
      inviteCode: invite,
      response: {},
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid_body" });
  });

  it("marks the cookie Secure when ORIGIN is https", async () => {
    const httpsEnv = parseEnv({
      ...baseEnv,
      ORIGIN: "https://forge.example.ts.net",
      RP_ID: "forge.example.ts.net",
    });
    const { app, invite } = await setup({ env: httpsEnv });
    const { res } = await register(app, invite);
    expect(res.headers.get("set-cookie")).toContain("Secure");
  });
});

describe("passkey login", () => {
  async function loginVerify(app: App, response: unknown) {
    const opt = await json(await post(app, "/api/auth/login/options"));
    const res = await post(app, "/api/auth/login/verify", {
      challengeId: opt.challengeId,
      response,
    });
    return { res, opt };
  }

  it("logs in with a registered passkey and updates its counter", async () => {
    const webauthn = fakeVerifier({
      verifyAuthentication: vi.fn(async () => ({ verified: true, newCounter: 7 })),
    });
    const { app, invite, db, clock } = await setup({ webauthn });
    await register(app, invite);

    clock.now = days(1);
    const { res, opt } = await loginVerify(app, { id: "cred-1" });
    expect(res.status).toBe(200);
    expect((await json(res)).user).toMatchObject({ displayName: "Tài", role: "owner" });

    // Discoverable credentials: no allowCredentials, user verification required.
    expect(opt.options.allowCredentials).toBeUndefined();
    expect(opt.options.userVerification).toBe("required");
    expect(webauthn.verifyAuthentication).toHaveBeenCalledWith({
      response: { id: "cred-1" },
      expectedChallenge: opt.options.challenge,
      expectedOrigin: "http://localhost:5173",
      expectedRPID: "localhost",
      credential: { id: "cred-1", publicKey: new Uint8Array([1, 2, 3]), counter: 0 },
    });

    const [pk] = await db.select().from(passkeys);
    expect(pk).toMatchObject({ counter: 7, lastUsedAt: days(1) });
    expect((await me(app, cookiePair(res))).status).toBe(200);
  });

  it("never moves the stored counter backwards", async () => {
    const verifyAuthentication = vi
      .fn()
      .mockResolvedValueOnce({ verified: true, newCounter: 7 })
      .mockResolvedValueOnce({ verified: true, newCounter: 3 });
    const { app, invite, db } = await setup({ webauthn: fakeVerifier({ verifyAuthentication }) });
    await register(app, invite);
    expect((await loginVerify(app, { id: "cred-1" })).res.status).toBe(200);
    expect((await loginVerify(app, { id: "cred-1" })).res.status).toBe(200);
    const [pk] = await db.select().from(passkeys);
    expect(pk!.counter).toBe(7);
  });

  it("returns 400 verification_failed when the login verifier throws", async () => {
    const webauthn = fakeVerifier({
      verifyAuthentication: async () => {
        throw new Error("Response counter value 3 was lower than expected 7");
      },
    });
    const { app, invite } = await setup({ webauthn });
    await register(app, invite);
    const { res } = await loginVerify(app, { id: "cred-1" });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "verification_failed" });
  });

  it("rejects login with an unknown credential (401 unknown_credential)", async () => {
    const { app, invite } = await setup();
    await register(app, invite);
    const { res } = await loginVerify(app, { id: "nope" });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unknown_credential" });
  });

  it("refuses to replay a login challenge (400 challenge_expired)", async () => {
    const { app, invite } = await setup();
    await register(app, invite);
    const { res, opt } = await loginVerify(app, { id: "cred-1" });
    expect(res.status).toBe(200);

    const replay = await post(app, "/api/auth/login/verify", {
      challengeId: opt.challengeId,
      response: { id: "cred-1" },
    });
    expect(replay.status).toBe(400);
    expect(await replay.json()).toEqual({ error: "challenge_expired" });
  });

  it("refuses a registration challenge at login/verify (400 challenge_expired)", async () => {
    const { app, invite, db } = await setup();
    await register(app, invite);
    // A second invite yields a live register challenge while cred-1 exists.
    const { code: second } = await createInvite(db, { role: "member", now: t0 });
    const { body: opt } = await registerOptions(app, second);
    const res = await post(app, "/api/auth/login/verify", {
      challengeId: opt.challengeId,
      response: { id: "cred-1" },
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "challenge_expired" });
  });

  it("logs in through the real @simplewebauthn/server verifier with a signed assertion", async () => {
    const { app, db } = await setup({ webauthn: simpleWebAuthnVerifier });
    // A software authenticator: P-256 key, stored as the COSE key a registration would store.
    const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    const jwk = publicKey.export({ format: "jwk" });
    const cose = isoCBOR.encode(
      new Map<number, number | Uint8Array>([
        [1, 2], // kty: EC2
        [3, -7], // alg: ES256
        [-1, 1], // crv: P-256
        [-2, isoBase64URL.toBuffer(jwk.x!)],
        [-3, isoBase64URL.toBuffer(jwk.y!)],
      ]),
    );
    const credId = isoBase64URL.fromBuffer(randomBytes(16));
    const [u] = await db.insert(users).values({ displayName: "Tài", role: "owner" }).returning();
    await db.insert(passkeys).values({ id: credId, userId: u!.id, publicKey: cose });

    const sha256 = (data: Uint8Array | string) => createHash("sha256").update(data).digest();
    const assertion = (challenge: string) => {
      const clientDataJSON = Buffer.from(
        JSON.stringify({ type: "webauthn.get", challenge, origin: "http://localhost:5173" }),
      );
      const counter = Buffer.alloc(4);
      counter.writeUInt32BE(1);
      // rpIdHash | flags UP+UV | signCount
      const authData = Buffer.concat([sha256("localhost"), Buffer.from([0x05]), counter]);
      const signature = sign(
        "sha256",
        Buffer.concat([authData, sha256(clientDataJSON)]),
        privateKey,
      );
      return {
        id: credId,
        rawId: credId,
        type: "public-key",
        clientExtensionResults: {},
        response: {
          clientDataJSON: isoBase64URL.fromBuffer(clientDataJSON),
          authenticatorData: isoBase64URL.fromBuffer(authData),
          signature: isoBase64URL.fromBuffer(signature),
        },
      };
    };

    const opt = await json(await post(app, "/api/auth/login/options"));
    const res = await post(app, "/api/auth/login/verify", {
      challengeId: opt.challengeId,
      response: assertion(opt.options.challenge),
    });
    expect(res.status).toBe(200);
    expect((await json(res)).user).toMatchObject({ id: u!.id, displayName: "Tài" });
    const [pk] = await db.select().from(passkeys);
    expect(pk!.counter).toBe(1);

    // The same signed assertion against a new challenge: the real verifier rejects it.
    const again = await json(await post(app, "/api/auth/login/options"));
    const replay = await post(app, "/api/auth/login/verify", {
      challengeId: again.challengeId,
      response: assertion(opt.options.challenge),
    });
    expect(replay.status).toBe(400);
    expect(await replay.json()).toEqual({ error: "verification_failed" });
  });

  it("returns 400 verification_failed when the assertion does not verify", async () => {
    const webauthn = fakeVerifier({
      verifyAuthentication: async () => ({ verified: false, newCounter: 0 }),
    });
    const { app, invite } = await setup({ webauthn });
    await register(app, invite);
    const { res } = await loginVerify(app, { id: "cred-1" });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "verification_failed" });
  });
});

describe("sessions", () => {
  it("returns 401 unauthorized from /api/me without a session", async () => {
    const { app } = await setup();
    const res = await me(app);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthorized" });
  });

  it("logs out: /api/me returns 401 afterwards", async () => {
    const { app, invite } = await setup();
    const { res } = await register(app, invite);
    const cookie = cookiePair(res);
    expect((await me(app, cookie)).status).toBe(200);

    const out = await post(app, "/api/auth/logout", {}, cookie);
    expect(out.status).toBe(204);
    expect(out.headers.get("set-cookie")).toContain("Max-Age=0");

    // The old cookie is dead server-side, not just cleared in the browser.
    const after = await me(app, cookie);
    expect(after.status).toBe(401);
    expect(await after.json()).toEqual({ error: "unauthorized" });
  });

  it("renews the session and re-sends the cookie once under 15 days remain", async () => {
    const { app, invite, clock } = await setup();
    const { res } = await register(app, invite);
    const cookie = cookiePair(res);

    clock.now = days(1);
    const early = await me(app, cookie);
    expect(early.status).toBe(200);
    expect(early.headers.get("set-cookie")).toBeNull();

    clock.now = days(16);
    const renewed = await me(app, cookie);
    expect(renewed.status).toBe(200);
    const setCookie = renewed.headers.get("set-cookie")!;
    expect(setCookie.split(";")[0]).toBe(cookie);
    for (const attr of ["HttpOnly", "SameSite=Lax", "Path=/", "Max-Age=2592000"]) {
      expect(setCookie).toContain(attr);
    }

    // Without renewal the session would have died at day 30; day 16 pushed it to day 46.
    clock.now = days(45);
    expect((await me(app, cookie)).status).toBe(200);
    // Day 45 renewed it again, to day 75; past that it is gone.
    clock.now = days(76);
    expect((await me(app, cookie)).status).toBe(401);
  });
});
