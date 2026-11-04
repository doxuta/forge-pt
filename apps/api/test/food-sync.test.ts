import { foodById } from "@forge/content/foods";
import { foodLogItems } from "@forge/db";
import { nutrientsFor, type SyncResult } from "@forge/engine";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { authed, setupApp } from "./utils.ts";

// 12:00 on 2 Nov in Vietnam
const NOW = new Date("2026-11-02T05:00:00.000Z");

const log = (patch: Record<string, unknown> = {}) => ({
  op: "food.log",
  id: crypto.randomUUID(),
  loggedAt: "2026-11-02T04:30:00.000Z",
  day: "2026-11-02",
  foodId: "pho-bo",
  name: "Phở bò",
  size: "M",
  quantity: 1,
  kcal: 485,
  proteinG: 29,
  fatG: 11,
  carbG: 67,
  ...patch,
});
const custom = (patch: Record<string, unknown> = {}) =>
  log({
    foodId: null,
    size: null,
    name: "Bánh bò nhà làm",
    kcal: 250,
    proteinG: 4,
    fatG: undefined,
    carbG: undefined,
    ...patch,
  });
const del = (id: string, at = NOW.toISOString()) => ({ op: "food.delete", id, at });

async function member(env: Awaited<ReturnType<typeof setupApp>>, name = "Tài") {
  const u = await authed(env.app, env.db, env.clock, name);
  const sync = async (ops: unknown[]) => {
    const res = await u.post("/api/sync", { ops });
    expect(res.status).toBe(200);
    return (await res.json()) as SyncResult;
  };
  return { ...u, sync };
}

const line = async (env: Awaited<ReturnType<typeof setupApp>>, id: string) =>
  (await env.db.select().from(foodLogItems).where(eq(foodLogItems.id, id)))[0];

const applied = { applied: 1, duplicates: 0, rejected: [] };
const duplicate = { applied: 0, duplicates: 1, rejected: [] };
const rejected = (op: { id: string; op: string }, error: string) => ({
  applied: 0,
  duplicates: 0,
  rejected: [{ id: op.id, op: op.op, error }],
});

describe("POST /api/sync food.log", () => {
  it("stores a store dish once, with name and numbers recomputed from the store", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    // A stale or tampered client: wrong name and numbers.
    const op = log({ size: "L", quantity: 2, name: "Phở gì đó", kcal: 1, proteinG: 0 });
    expect(await u.sync([op])).toEqual(applied);
    expect(await u.sync([op])).toEqual(duplicate);
    const pho = foodById("pho-bo")!;
    expect(await line(env, op.id)).toMatchObject({
      userId: u.userId,
      day: "2026-11-02",
      loggedAt: new Date(op.loggedAt),
      foodId: "pho-bo",
      name: pho.nameVi,
      size: "L",
      quantity: 2,
      ...nutrientsFor(pho, "L", 2),
      estimate: true,
      deletedAt: null,
    });
  });

  it("stores a custom entry exactly as typed, trimmed, never as an estimate", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    const op = custom({ name: "  Bánh bò nhà làm  ", kcal: 3000, proteinG: 300 });
    expect(await u.sync([op])).toEqual(applied);
    expect(await line(env, op.id)).toMatchObject({
      foodId: null,
      name: "Bánh bò nhà làm",
      size: null,
      quantity: 1,
      kcal: 3000,
      proteinG: 300,
      fatG: null,
      carbG: null,
      estimate: false,
    });
  });

  it("keeps an AI estimate's flag on a custom entry, never the client's flag on a store dish", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    const guess = custom({
      name: "Cơm cháy chà bông",
      kcal: 520,
      fatG: 20,
      carbG: 70,
      estimate: true,
    });
    const exact = custom({ estimate: false });
    // pho-bo is unverified: the store's flag wins over what the client sent.
    const store = log({ estimate: false });
    expect((await u.sync([guess, exact, store])).applied).toBe(3);
    expect(await line(env, guess.id)).toMatchObject({ foodId: null, kcal: 520, estimate: true });
    expect((await line(env, exact.id))?.estimate).toBe(false);
    expect((await line(env, store.id))?.estimate).toBe(true);
  });

  it("rejects a dish the store does not have", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    const op = log({ foodId: "pho-sao-hoa" });
    expect(await u.sync([op])).toEqual(rejected(op, "invalid"));
    expect(await line(env, op.id)).toBeUndefined();
  });

  it("rejects bounds before Postgres sees them, one op at a time", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    const bad = [
      custom({ kcal: 3001 }),
      custom({ proteinG: 301 }),
      custom({ name: "   " }),
      custom({ size: "M" }),
      log({ size: null }),
      log({ quantity: 0 }),
      log({ quantity: 1.2 }),
      log({ quantity: 10.5 }),
      log({ day: "2026-11-01" }),
    ];
    const good = log();
    const res = await u.sync([...bad, good]);
    expect(res.applied).toBe(1);
    expect(res.rejected).toEqual(
      bad.map((op) => ({ id: op.id, op: "food.log", error: "invalid" })),
    );
  });

  it("takes lines from today and the 7 days before, and a phone's fast 'now' as the server's", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    const at = (loggedAt: Date) => {
      const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(
        loggedAt,
      );
      return log({ loggedAt: loggedAt.toISOString(), day });
    };
    const min = 60_000;
    const ahead = (ms: number) => at(new Date(NOW.getTime() + ms));
    // 00:00 on 26 Oct, the 7th day back, which Tuần qua counts and Bữa ăn opens; 4 and 59 minutes
    // ahead is a phone clock set by hand.
    const ok = [at(new Date("2026-10-25T17:00:00.000Z")), ahead(4 * min), ahead(59 * min)];
    const late = [at(new Date("2026-10-25T16:59:00.000Z")), ahead(61 * min)];
    const res = await u.sync([...ok, ...late]);
    expect(res.applied).toBe(3);
    expect(res.rejected).toEqual(
      late.map((op) => ({ id: op.id, op: "food.log", error: "invalid" })),
    );
    // The fast phone's line is stored at the server's now.
    expect((await line(env, ok[2]!.id))?.loggedAt).toEqual(NOW);
  });

  it("puts a line from a phone 4 minutes fast at 23:57 on the server's day, which Hôm nay lists", async () => {
    const now = new Date("2026-11-02T16:57:00.000Z"); // 23:57 on 2 Nov
    const env = await setupApp(now);
    const u = await member(env);
    // The phone says 00:01 on 3 Nov.
    const op = log({ loggedAt: "2026-11-02T17:01:00.000Z", day: "2026-11-03" });
    expect(await u.sync([op])).toEqual(applied);
    expect(await line(env, op.id)).toMatchObject({ day: "2026-11-02", loggedAt: now });
    const today = (await (await u.get("/api/food/today")).json()) as { items: { id: string }[] };
    expect(today.items.map((i) => i.id)).toEqual([op.id]);
  });

  it("files a line replayed after a night offline under the day it was eaten", async () => {
    const env = await setupApp(new Date("2026-11-03T01:00:00.000Z")); // 08:00 on 3 Nov
    const u = await member(env);
    // 21:30 on 2 Nov, queued while the Mac slept
    const op = log({ loggedAt: "2026-11-02T14:30:00.000Z", day: "2026-11-02" });
    expect(await u.sync([op])).toEqual(applied);
    expect((await line(env, op.id))?.day).toBe("2026-11-02");
  });
});

describe("POST /api/sync food.delete", () => {
  it("soft-deletes a live line once, and a replayed log does not bring it back", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    const op = log();
    expect(await u.sync([op, del(op.id)])).toEqual({ applied: 2, duplicates: 0, rejected: [] });
    expect((await line(env, op.id))?.deletedAt).toEqual(NOW);
    expect(await u.sync([del(op.id)])).toEqual(duplicate);
    expect(await u.sync([op])).toEqual(duplicate);
    expect((await line(env, op.id))?.deletedAt).toEqual(NOW);
  });

  it("stamps deleted_at with the server clock, not the time the client sent", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    const op = log();
    await u.sync([op]);
    expect(await u.sync([del(op.id, "2099-01-01T00:00:00.000Z")])).toEqual(applied);
    expect((await line(env, op.id))?.deletedAt).toEqual(NOW);
  });

  it("refuses another user's line and reports a line it never saw as invalid", async () => {
    const env = await setupApp(NOW);
    const owner = await member(env, "Chủ");
    const other = await member(env, "Khác");
    const op = log();
    await owner.sync([op]);
    const theirs = del(op.id);
    expect(await other.sync([theirs])).toEqual(rejected(theirs, "forbidden"));
    expect((await line(env, op.id))?.deletedAt).toBeNull();
    const missing = del(crypto.randomUUID());
    expect(await owner.sync([missing])).toEqual(rejected(missing, "invalid"));
  });

  it("undoes a delete by logging a copy under a new id", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    const op = log({ quantity: 1.5 });
    await u.sync([op, del(op.id)]);
    const copy = { ...op, id: crypto.randomUUID() };
    expect(await u.sync([copy])).toEqual(applied);
    expect(await line(env, copy.id)).toMatchObject({ quantity: 1.5, deletedAt: null });
  });
});

describe("POST /api/sync food.log replacing a line (an edit)", () => {
  it("drops the old line only with the new one in, once, even when replayed", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    const first = log();
    await u.sync([first]);
    const edit = log({ quantity: 2, kcal: 970, replaces: first.id });
    expect(await u.sync([edit])).toEqual(applied);
    expect((await line(env, first.id))?.deletedAt).not.toBeNull();
    expect((await line(env, edit.id))?.deletedAt).toBeNull();
    expect(await u.sync([edit])).toEqual(duplicate);
    const today = (await (await u.get("/api/food/today")).json()) as { items: { id: string }[] };
    expect(today.items.map((i) => i.id)).toEqual([edit.id]);
  });

  it("keeps the old line when the new one is refused", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    const first = log();
    await u.sync([first]);
    // Logged a fortnight ago: refused, so the meal it edits must stay.
    const late = log({
      loggedAt: "2026-10-19T04:30:00.000Z",
      day: "2026-10-19",
      replaces: first.id,
    });
    expect(await u.sync([late])).toEqual(rejected(late, "invalid"));
    expect((await line(env, first.id))?.deletedAt).toBeNull();
  });

  it("keeps one edit when two devices edit the same line, and lets a delete win over a stale edit", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    const first = log();
    await u.sync([first]);
    // Device A doubles it, device B (an older copy) makes it 1,5: B's edit comes second, finds the
    // line already replaced and is dropped, not counted on top.
    const a = log({ quantity: 2, replaces: first.id });
    const b = log({ quantity: 1.5, replaces: first.id });
    expect(await u.sync([a])).toEqual(applied);
    expect(await u.sync([b])).toEqual(duplicate);
    expect(await line(env, b.id)).toBeUndefined();
    const today = async () =>
      (await (await u.get("/api/food/today")).json()) as {
        items: { id: string }[];
        totals: { kcal: number };
      };
    expect((await today()).items.map((i) => i.id)).toEqual([a.id]);
    expect((await today()).totals.kcal).toBe(nutrientsFor(foodById("pho-bo")!, "M", 2).kcal);

    // Deleted on one device, edited from a stale copy on the other: the meal stays deleted.
    expect(await u.sync([del(a.id)])).toEqual(applied);
    const stale = log({ quantity: 3, replaces: a.id });
    expect(await u.sync([stale])).toEqual(duplicate);
    expect((await today()).items).toEqual([]);
  });

  it("refuses to replace another user's line, and leaves it alone", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    const other = await member(env, "Khác");
    const theirs = log();
    await other.sync([theirs]);
    const edit = log({ replaces: theirs.id });
    expect(await u.sync([edit])).toEqual(rejected(edit, "forbidden"));
    expect((await line(env, theirs.id))?.deletedAt).toBeNull();
    expect(await line(env, edit.id)).toBeUndefined();
  });
});
