import { programs, sessions, users, weeklyNotes } from "@forge/db";
import { NOTE_FALLBACK, type Reason } from "@forge/engine";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AiUnavailableError } from "../src/ai/gateway.ts";
import { currentFacts, factsHash, generateNote } from "../src/ai/weekly-note.ts";
import { adjustedOn1123, USER_A } from "./part2-fixtures.ts";
import { authed, setupApp } from "./utils.ts";

type Note = { text: string; by: "ai" | "forge"; reasons: Reason[] };
type Env = Awaited<ReturnType<typeof adjustedOn1123>>;

const GOOD = "Chỉ tiêu đổi từ 2360 thành 2240 kcal.";
const REASONS = [{ ruleId: "checkin.ai_comment" }];

const note = async (u: Env["u"]) => {
  const res = await u.get("/api/checkin/note");
  expect(res.status).toBe(200);
  return (await res.json()) as Note;
};

const noteRow = async (env: Env) => {
  const [row] = await env.db.select().from(weeklyNotes).where(eq(weeklyNotes.userId, env.u.userId));
  return row;
};

const later = (env: Env, minutes: number, from: Date) => {
  env.clock.now = new Date(from.getTime() + minutes * 60_000);
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("weekly note", () => {
  it("serves the fallback without calling AI", async () => {
    const env = await adjustedOn1123();
    const chat = vi.spyOn(env.deps.ai, "chat");
    expect(await note(env.u)).toEqual({ by: "forge", text: NOTE_FALLBACK, reasons: REASONS });
    expect(chat).toHaveBeenCalledTimes(0);
  });

  it("serves the fallback in the first week, before any weekly row", async () => {
    const env = await setupApp(new Date("2026-11-04T01:00:00Z"));
    const u = await authed(env.app, env.db, env.clock);
    expect((await u.put("/api/profile", USER_A)).status).toBe(200);
    expect((await u.get("/api/targets/today")).status).toBe(200);
    const chat = vi.spyOn(env.deps.ai, "chat");
    const res = await u.get("/api/checkin/note");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ by: "forge", text: NOTE_FALLBACK, reasons: REASONS });
    expect(await generateNote(env.deps, u.userId)).toBe("skipped");
    expect(chat).toHaveBeenCalledTimes(0);
  });

  it("serves a stored note only for the facts it was written for", async () => {
    const env = await adjustedOn1123();
    const chat = vi.spyOn(env.deps.ai, "chat").mockResolvedValue(GOOD);
    expect(await generateNote(env.deps, env.u.userId)).toBe("stored");
    expect(await note(env.u)).toEqual({ by: "ai", text: GOOD, reasons: REASONS });

    expect((await env.u.put("/api/intake", { answer: "more" })).status).toBe(200);
    expect(await note(env.u)).toEqual({ by: "forge", text: NOTE_FALLBACK, reasons: REASONS });

    // The answer turns the change into a hold, so 2240 is no longer a fact: reply without digits.
    const held = "Chỉ tiêu tuần này được giữ để khớp với bữa ăn thực tế.";
    chat.mockResolvedValue(held);
    later(env, 1, env.clock.now);
    expect(await generateNote(env.deps, env.u.userId)).toBe("stored");
    expect(chat).toHaveBeenCalledTimes(2);
    expect(await note(env.u)).toEqual({ by: "ai", text: held, reasons: REASONS });
  });

  it("writes notes with spacing and a cap, and never sends identifiers", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const env = await adjustedOn1123();
    const t0 = env.clock.now;
    const chat = vi
      .spyOn(env.deps.ai, "chat")
      .mockRejectedValue(new AiUnavailableError("9router answered 429"));
    expect(await generateNote(env.deps, env.u.userId)).toBe("failed");
    expect((await noteRow(env))?.attempts).toBe(1);

    later(env, 5, t0);
    expect(await generateNote(env.deps, env.u.userId)).toBe("skipped");
    expect(chat).toHaveBeenCalledTimes(1);

    later(env, 60, t0); // the boundary is ≥ 60 minutes
    expect(await generateNote(env.deps, env.u.userId)).toBe("failed");
    expect(chat).toHaveBeenCalledTimes(2);

    for (const k of [2, 3, 4, 5]) {
      later(env, 60 * k, t0);
      expect(await generateNote(env.deps, env.u.userId)).toBe("failed");
    }
    expect(chat).toHaveBeenCalledTimes(6);
    expect((await noteRow(env))?.attempts).toBe(6);
    later(env, 60 * 6, t0);
    expect(await generateNote(env.deps, env.u.userId)).toBe("skipped");
    expect(chat).toHaveBeenCalledTimes(6);

    const sent = JSON.stringify(chat.mock.calls);
    expect(sent).not.toContain("Tài");
    expect(sent).not.toContain(env.u.userId);
    expect(chat.mock.calls[0]?.[0]).toBe("weekly_note");
    expect(chat.mock.calls[0]?.[2]).toEqual({ maxTokens: 1024 });
  });

  it.each([
    ["an empty reply", "", "empty_or_long"],
    ["a number that is not in the facts", "Chỉ tiêu lên 3500 kcal.", "number"],
    ["an empty JSON list", '{"items":[]}', "not_prose"],
  ])("does not store %s", async (_, reply, guard) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const env = await adjustedOn1123();
    vi.spyOn(env.deps.ai, "chat").mockResolvedValue(reply);
    expect(await generateNote(env.deps, env.u.userId)).toBe("failed");
    // The log names the guard that turned the reply away (review RR-2).
    expect(log).toHaveBeenCalledWith(`weekly note: reply rejected by the ${guard} guard`);
    const row = await noteRow(env);
    expect(row?.attempts).toBe(1);
    expect(row?.text).toBeNull();
  });

  it("does not store a note whose facts changed during the AI call", async () => {
    const env = await adjustedOn1123();
    vi.spyOn(env.deps.ai, "chat").mockImplementation(async () => {
      // The intake answer (or Hoàn tác) lands while the AI is writing.
      await env.db.update(weeklyNotes).set({ factsHash: "changed" });
      return GOOD;
    });
    expect(await generateNote(env.deps, env.u.userId)).toBe("skipped");
    expect((await noteRow(env))?.text).toBeNull();
  });

  it("never calls AI again once a note is stored", async () => {
    const env = await adjustedOn1123();
    const t0 = env.clock.now;
    const chat = vi.spyOn(env.deps.ai, "chat").mockResolvedValue(GOOD);
    expect(await generateNote(env.deps, env.u.userId)).toBe("stored");
    later(env, 61, t0);
    expect(await generateNote(env.deps, env.u.userId)).toBe("skipped");
    expect(chat).toHaveBeenCalledTimes(1);
  });

  it("keeps the note across a mid-week weigh-in", async () => {
    const env = await adjustedOn1123();
    vi.spyOn(env.deps.ai, "chat").mockResolvedValue(GOOD);
    expect(await generateNote(env.deps, env.u.userId)).toBe("stored");
    const before = await currentFacts(env.db, env.u.userId, env.clock.now);

    env.clock.now = new Date("2026-11-24T00:30:00Z");
    expect((await env.u.post("/api/weigh-ins", { kg: 79 })).status).toBe(200);
    const after = await currentFacts(env.db, env.u.userId, env.clock.now);
    expect(before).not.toBeNull();
    expect(factsHash(after!)).toBe(factsHash(before!));
    expect(await note(env.u)).toEqual({ by: "ai", text: GOOD, reasons: REASONS });
  });

  it("counts last week's done sessions against the active program's slots", async () => {
    const env = await adjustedOn1123();
    const [program] = await env.db
      .insert(programs)
      .values({ userId: env.u.userId, templateKey: "ulppl5" })
      .returning();
    const session = (startedAt: string, status: "done" | "abandoned") => ({
      id: crypto.randomUUID(),
      userId: env.u.userId,
      programId: program!.id,
      templateKey: "ulppl5" as const,
      slotKey: "upper_a",
      status,
      plan: {},
      startedAt: new Date(startedAt),
    });
    await env.db.insert(sessions).values([
      session("2026-11-15T16:59:00Z", "done"), // Sunday 11-15 23:59 +07: the week before
      session("2026-11-15T17:00:00Z", "done"), // Monday 11-16 00:00 +07: counted
      session("2026-11-20T10:00:00Z", "abandoned"),
      session("2026-11-22T16:59:00Z", "done"), // Sunday 11-22 23:59 +07: counted
      session("2026-11-22T17:00:00Z", "done"), // Monday 11-23 00:00 +07: this week
    ]);
    const facts = await currentFacts(env.db, env.u.userId, env.clock.now);
    expect(facts).toMatchObject({ sessionsDone: 2, sessionsTarget: 4 });
  });

  it("serves the fallback and skips AI when ai_enabled is false", async () => {
    const env = await adjustedOn1123();
    const chat = vi.spyOn(env.deps.ai, "chat").mockResolvedValue(GOOD);
    await env.db.update(users).set({ aiEnabled: false }).where(eq(users.id, env.u.userId));
    expect(await note(env.u)).toEqual({ by: "forge", text: NOTE_FALLBACK, reasons: REASONS });
    expect(await generateNote(env.deps, env.u.userId)).toBe("skipped");
    expect(chat).not.toHaveBeenCalled();
  });
});
