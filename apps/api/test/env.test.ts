import { describe, expect, it } from "vitest";
import webpush from "web-push";
import { parseEnv } from "../src/env.ts";

const base = {
  NODE_ENV: "test",
  DATABASE_URL: "postgres://x",
  ORIGIN: "http://localhost:5173",
  RP_ID: "localhost",
  AI_MODEL_DEFAULT: "gemini-default",
};

describe("parseEnv", () => {
  it("rejects an RP_ID that differs from the ORIGIN host", () => {
    expect(() =>
      parseEnv({ ...base, ORIGIN: "https://forge.tail165c5b.ts.net", RP_ID: "localhost" }),
    ).toThrow("RP_ID phải trùng tên miền của ORIGIN");
  });
  it("rejects an ORIGIN with a trailing slash or a path", () => {
    for (const ORIGIN of [
      "https://forge.tail165c5b.ts.net/",
      "https://forge.tail165c5b.ts.net/app",
    ]) {
      expect(() => parseEnv({ ...base, ORIGIN, RP_ID: "forge.tail165c5b.ts.net" })).toThrow(
        "ORIGIN: ORIGIN chỉ gồm scheme://host[:port]",
      );
    }
    expect(parseEnv({ ...base, ORIGIN: "http://localhost:5173" }).ORIGIN).toBe(
      "http://localhost:5173",
    );
  });
  it("reports a non-URL ORIGIN as an env error, not a TypeError", () => {
    let err: unknown;
    try {
      parseEnv({ ...base, ORIGIN: "not a url" });
    } catch (e) {
      err = e;
    }
    expect(err).not.toBeInstanceOf(TypeError);
    expect(String(err)).toMatch(/^Error: Biến môi trường không hợp lệ:\n.*ORIGIN/);
  });
  it("fills every AI route from AI_MODEL_DEFAULT and applies overrides", () => {
    const env = parseEnv({ ...base, AI_MODEL_FOOD_PHOTO: "gemini-vision" });
    expect(env.AI_MODELS.food_text).toBe("gemini-default");
    expect(env.AI_MODELS.food_photo).toBe("gemini-vision");
  });
  it("applies defaults", () => {
    const env = parseEnv(base);
    expect([env.PORT, env.SESSION_TTL_DAYS, env.AI_BASE_URL]).toEqual([
      3000,
      30,
      "http://127.0.0.1:20128/v1",
    ]);
    expect(env.RP_NAME).toBe("Forge");
  });
  it("strips a trailing slash from AI_BASE_URL", () => {
    expect(parseEnv({ ...base, AI_BASE_URL: "http://x/v1/" }).AI_BASE_URL).toBe("http://x/v1");
  });
  it("coerces PORT and SESSION_TTL_DAYS from strings", () => {
    const env = parseEnv({ ...base, PORT: "8080", SESSION_TTL_DAYS: "7" });
    expect([env.PORT, env.SESSION_TTL_DAYS]).toEqual([8080, 7]);
  });
  it("defaults NODE_ENV to development when unset", () => {
    const { NODE_ENV: _omit, ...rest } = base;
    expect(parseEnv(rest).NODE_ENV).toBe("development");
  });
  it("rejects a missing required variable", () => {
    const { DATABASE_URL: _omit, ...rest } = base;
    expect(() => parseEnv(rest)).toThrow(/DATABASE_URL/);
  });
  it("keeps push off without VAPID keys and requires both", () => {
    const keys = webpush.generateVAPIDKeys();
    const https = { ...base, ORIGIN: "https://forge.example", RP_ID: "forge.example" };
    expect(parseEnv(base).VAPID).toBeUndefined();
    expect(() => parseEnv({ ...https, VAPID_PUBLIC_KEY: keys.publicKey })).toThrow("đi cùng nhau");
    const both = { VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey };
    expect(() => parseEnv({ ...base, ...both })).toThrow("ORIGIN https");
    expect(parseEnv({ ...https, ...both }).VAPID).toEqual({
      publicKey: keys.publicKey,
      privateKey: keys.privateKey,
    });
    expect(() =>
      parseEnv({
        ...https,
        VAPID_PUBLIC_KEY: keys.privateKey,
        VAPID_PRIVATE_KEY: keys.publicKey,
      }),
    ).toThrow("sai định dạng");
    // The error names the key that is wrong.
    const badPrivate = () =>
      parseEnv({ ...https, VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: "x".repeat(10) });
    expect(badPrivate).toThrow("VAPID_PRIVATE_KEY: Khóa VAPID sai định dạng");
    expect(badPrivate).not.toThrow("VAPID_PUBLIC_KEY:");
  });
});
