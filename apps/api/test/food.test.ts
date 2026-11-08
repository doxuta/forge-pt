import { foodById } from "@forge/content/foods";
import { users } from "@forge/db";
import { type FoodParse, type FoodRecent, type FoodToday, nutrientsFor } from "@forge/engine";
import { eq, sql } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AiUnavailableError } from "../src/ai/gateway.ts";
import { authed, setupApp } from "./utils.ts";

// 12:00 on 2 Nov in Vietnam
const NOW = new Date("2026-11-02T05:00:00.000Z");

type Env = Awaited<ReturnType<typeof setupApp>>;

const localDay = (at: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(at);

const store = (foodId: string, loggedAt: string, size = "M", quantity = 1) => ({
  op: "food.log",
  id: crypto.randomUUID(),
  loggedAt,
  day: localDay(new Date(loggedAt)),
  foodId,
  name: foodById(foodId)!.nameVi,
  size,
  quantity,
  ...nutrientsFor(foodById(foodId)!, size as "M", quantity),
});
const custom = (name: string, kcal: number, proteinG: number, loggedAt: string) => ({
  op: "food.log",
  id: crypto.randomUUID(),
  loggedAt,
  day: localDay(new Date(loggedAt)),
  foodId: null,
  name,
  size: null,
  quantity: 1,
  kcal,
  proteinG,
});

async function member(env: Env, name = "Tài") {
  const u = await authed(env.app, env.db, env.clock, name);
  const sync = async (ops: unknown[]) => {
    const res = await u.post("/api/sync", { ops });
    expect(res.status).toBe(200);
    expect((await res.json()) as { rejected: unknown[] }).toMatchObject({ rejected: [] });
  };
  const json = async <T>(path: string) => {
    const res = await u.get(path);
    expect(res.status).toBe(200);
    return (await res.json()) as T;
  };
  return { ...u, sync, json };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("GET /api/food/today", () => {
  it("starts empty", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    expect(await u.json<FoodToday>("/api/food/today")).toEqual({
      day: "2026-11-02",
      items: [],
      totals: { kcal: 0, proteinG: 0, fatG: 0, carbG: 0, approx: false },
    });
  });

  it("lists today's live lines in eating order and adds them up", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    const other = await member(env, "Khác");
    const lunch = store("com-tam-suon", "2026-11-02T04:40:00.000Z");
    const breakfast = store("pho-bo", "2026-11-02T00:30:00.000Z", "L", 1);
    const coffee = custom("Cà phê nhà pha", 60, 1, "2026-11-02T01:00:00.000Z");
    const gone = store("tra-sua-tran-chau", "2026-11-02T03:00:00.000Z");
    // 23:30 on 1 Nov in Vietnam: yesterday, though it is the same UTC date
    const yesterday = store("banh-mi-thit", "2026-11-01T16:30:00.000Z");
    await u.sync([lunch, breakfast, coffee, gone, yesterday]);
    await u.sync([{ op: "food.delete", id: gone.id, at: NOW.toISOString() }]);
    await other.sync([store("pho-ga", "2026-11-02T02:00:00.000Z")]);

    const today = await u.json<FoodToday>("/api/food/today");
    expect(today.day).toBe("2026-11-02");
    expect(today.items.map((i) => i.id)).toEqual([breakfast.id, coffee.id, lunch.id]);
    expect(today.items[0]).toEqual({
      id: breakfast.id,
      loggedAt: breakfast.loggedAt,
      foodId: "pho-bo",
      name: "Phở bò",
      size: "L",
      quantity: 1,
      ...nutrientsFor(foodById("pho-bo")!, "L", 1),
      estimate: true,
    });
    expect(today.items[1]).toMatchObject({ foodId: null, size: null, fatG: null, estimate: false });
    const pho = nutrientsFor(foodById("pho-bo")!, "L", 1);
    const tam = nutrientsFor(foodById("com-tam-suon")!, "M", 1);
    expect(today.totals).toEqual({
      kcal: pho.kcal + 60 + tam.kcal,
      proteinG: Math.round((pho.proteinG + 1 + tam.proteinG) * 10) / 10,
      fatG: Math.round((pho.fatG + tam.fatG) * 10) / 10,
      carbG: Math.round((pho.carbG + tam.carbG) * 10) / 10,
      approx: true,
    });
  });

  it("rolls over at midnight in Vietnam and is exact with custom entries only", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    await u.sync([custom("Cơm nhà", 600, 25, "2026-11-02T04:00:00.000Z")]); // 11:00
    expect((await u.json<FoodToday>("/api/food/today")).totals).toEqual({
      kcal: 600,
      proteinG: 25,
      fatG: 0,
      carbG: 0,
      approx: false,
    });
    env.clock.now = new Date("2026-11-02T17:01:00.000Z"); // 00:01 on 3 Nov
    expect(await u.json<FoodToday>("/api/food/today")).toMatchObject({
      day: "2026-11-03",
      items: [],
    });
  });
});

describe("GET /api/food/recent", () => {
  it("groups the last 30 days into at most 8 dishes, most logged first, then most recent", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    const daysAgo = (n: number, hour = 1) =>
      new Date(NOW.getTime() - n * 86_400_000 - (4 - hour) * 3_600_000).toISOString();
    const ops = [
      // 3 × phở bò M 1 (one of them deleted, so it counts 2)
      store("pho-bo", daysAgo(1)),
      store("pho-bo", daysAgo(2)),
      store("pho-bo", daysAgo(3)),
      // 2 × cà phê sữa đá, the latest yesterday at 03:00
      store("ca-phe-sua-da", daysAgo(4)),
      store("ca-phe-sua-da", daysAgo(1, 3)),
      // phở bò in another size is its own chip
      store("pho-bo", daysAgo(5), "L"),
      // 2 × the same custom entry; a different number makes another chip
      custom("Cơm mẹ nấu", 650, 30, daysAgo(2)),
      custom("Cơm mẹ nấu", 650, 30, daysAgo(6)),
      custom("Cơm mẹ nấu", 700, 30, daysAgo(6)),
    ];
    await u.sync(ops);
    await u.sync([{ op: "food.delete", id: ops[2]!.id, at: NOW.toISOString() }]);
    for (const id of ["banh-mi-thit", "xoi-ga", "bun-cha", "che-thai", "nuoc-mia"]) {
      await u.sync([store(id, daysAgo(6))]);
    }
    // The newest line of all, but logged once: it comes after every dish logged twice.
    await u.sync([store("tra-dao", daysAgo(0))]);

    const { items } = await u.json<FoodRecent>("/api/food/recent");
    expect(items).toHaveLength(8);
    expect(items[3]?.foodId).toBe("tra-dao");
    const pho = foodById("pho-bo")!;
    // Ties at 2: cà phê (latest 1 day ago, 03:00) beats phở (1 day ago, 01:00) and cơm mẹ nấu.
    expect(items.slice(0, 3)).toEqual([
      {
        foodId: "ca-phe-sua-da",
        name: "Cà phê sữa đá",
        size: "M",
        quantity: 1,
        ...nutrientsFor(foodById("ca-phe-sua-da")!, "M", 1),
        estimate: true,
      },
      {
        foodId: "pho-bo",
        name: pho.nameVi,
        size: "M",
        quantity: 1,
        ...nutrientsFor(pho, "M", 1),
        estimate: true,
      },
      {
        foodId: null,
        name: "Cơm mẹ nấu",
        size: null,
        quantity: 1,
        kcal: 650,
        proteinG: 30,
        fatG: null,
        carbG: null,
        estimate: false,
      },
    ]);
    expect(items.filter((i) => i.foodId === "pho-bo").map((i) => i.size)).toEqual(["M", "L"]);
  });

  it("looks back over today and the 29 days before it", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    await u.sync([store("pho-bo", "2026-11-01T01:00:00.000Z")]); // 1 Nov
    env.clock.now = new Date("2026-11-30T16:59:00.000Z"); // 23:59 on 30 Nov
    expect((await u.json<FoodRecent>("/api/food/recent")).items).toHaveLength(1);
    env.clock.now = new Date("2026-11-30T17:00:00.000Z"); // 00:00 on 1 Dec
    expect((await u.json<FoodRecent>("/api/food/recent")).items).toEqual([]);
  });
});

describe("GET /api/food/mine", () => {
  it("lists his own dishes of the last 365 days, one per name with its marks, latest first", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    const other = await member(env, "Khác");
    const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();
    // Logged on the day itself: the outbox takes a line a week back at most.
    const back = async (n: number, op: ReturnType<typeof custom>) => {
      env.clock.now = new Date(daysAgo(n));
      await u.sync([op]);
      env.clock.now = NOW;
    };
    await back(364, custom("Cơm mẹ nấu", 650, 30, daysAgo(364))); // the first day of the 365
    await back(365, custom("Cháo cũ", 300, 10, daysAgo(365))); // a day too old
    const gone = custom("Gỏi gà", 300, 25, daysAgo(1));
    await u.sync([
      custom("Bánh bò", 150, 2, daysAgo(3)),
      custom("bánh bò", 160, 2, daysAgo(2)), // same name, later: this one
      custom("Bánh bơ", 200, 3, daysAgo(5)), // only the marks differ: another dish
      store("pho-bo", daysAgo(1)), // the store's: not his own dish
      gone,
    ]);
    await u.sync([{ op: "food.delete", id: gone.id, at: NOW.toISOString() }]);
    await other.sync([custom("Món của người khác", 400, 20, daysAgo(1))]);

    const { items } = await u.json<FoodRecent>("/api/food/mine");
    expect(items.map((i) => [i.name, i.kcal])).toEqual([
      ["bánh bò", 160],
      ["Bánh bơ", 200],
      ["Cơm mẹ nấu", 650],
    ]);
    expect(items[0]).toEqual({
      foodId: null,
      name: "bánh bò",
      size: null,
      quantity: 1,
      kcal: 160,
      proteinG: 2,
      fatG: null,
      carbG: null,
      estimate: false,
    });
  });

  it("keeps at most 200 names", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    const at = new Date(NOW.getTime() - 3_600_000).toISOString();
    const ops = Array.from({ length: 205 }, (_, i) => custom(`Món ${i}`, 100, 1, at));
    for (let i = 0; i < ops.length; i += 50) await u.sync(ops.slice(i, i + 50));
    expect((await u.json<FoodRecent>("/api/food/mine")).items).toHaveLength(200);
  });

  it("can read its rows through the (user, day) index", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    // PGlite plans a seq scan on a table this small whatever the indexes: turning seq scans off
    // shows the index can serve the query, not that the planner picks it at scale.
    await env.db.execute(sql`set enable_seqscan = off`);
    const plan = await env.db.execute(
      sql`explain select * from food_log_items where user_id = ${u.userId} and deleted_at is null and food_id is null and day >= '2025-11-03' order by logged_at desc`,
    );
    expect(JSON.stringify(plan)).toContain("food_log_items_user_id_day_idx");
  });
});

describe("editing a line (the app deletes it and logs it again under a new id)", () => {
  it("leaves only the changed line in today, the day's sums and Món quen", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    const pho = store("pho-bo", "2026-11-02T00:30:00.000Z"); // 07:30
    const guess = {
      ...custom("Cơm cháy chà bông", 600, 15, "2026-11-02T03:45:00.000Z"),
      fatG: 24,
      carbG: 80,
      estimate: true,
    };
    await u.sync([pho, guess]);
    // Phở: 2 servings at 08:00. Cơm cháy: 500 kcal instead, still an estimate, same time.
    const pho2 = store("pho-bo", "2026-11-02T01:00:00.000Z", "M", 2);
    const guess2 = { ...guess, id: crypto.randomUUID(), kcal: 500, fatG: null, carbG: null };
    await u.sync([
      { op: "food.delete", id: pho.id, at: NOW.toISOString() },
      pho2,
      { op: "food.delete", id: guess.id, at: NOW.toISOString() },
      guess2,
    ]);

    const today = await u.json<FoodToday>("/api/food/today");
    const two = nutrientsFor(foodById("pho-bo")!, "M", 2);
    expect(today.items.map((i) => [i.id, i.loggedAt, i.quantity, i.kcal, i.estimate])).toEqual([
      [pho2.id, pho2.loggedAt, 2, two.kcal, true],
      [guess2.id, guess2.loggedAt, 1, 500, true],
    ]);
    expect(today.totals).toMatchObject({ kcal: two.kcal + 500, approx: true });

    const { items } = await u.json<FoodRecent>("/api/food/recent");
    // Most recent first; the old lines count for nothing.
    expect(items.map((i) => [i.name, i.quantity, i.kcal])).toEqual([
      ["Cơm cháy chà bông", 1, 500],
      ["Phở bò", 2, two.kcal],
    ]);
  });
});

describe("POST /api/food/parse", () => {
  const reply = (items: unknown[]) => JSON.stringify({ items });

  it("answers with the dishes AI picked from the store, sending only what was typed", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    const chat = vi.spyOn(env.deps.ai, "chat").mockResolvedValue(
      reply([
        { foodId: "pho-bo", size: "M", quantity: 1 },
        { foodId: "trung-chan", size: "M", quantity: 1 },
      ]),
    );
    const res = await u.post("/api/food/parse", { text: "  1 tô phở bò thêm trứng " });
    expect(res.status).toBe(200);
    expect((await res.json()) as FoodParse).toEqual({
      source: "ai",
      items: [
        { foodId: "pho-bo", size: "M", quantity: 1 },
        { foodId: "trung-chan", size: "M", quantity: 1 },
      ],
    });
    expect(chat).toHaveBeenCalledTimes(1);
    const [route, messages, opts] = chat.mock.calls[0]!;
    expect(route).toBe("food_text");
    expect(messages).toHaveLength(2);
    // A fixed system prompt; the store's shortlist and the trimmed text in the user turn.
    const user = String(messages[1]!.content);
    expect(user).toContain("pho-bo | Phở bò | 1 tô");
    expect(user).toMatch(/<goc>1 tô phở bò thêm trứng<\/goc>$/);
    for (const m of messages) {
      expect(String(m.content)).not.toContain(u.userId);
      expect(String(m.content)).not.toContain("Tài");
    }
    expect(opts?.timeoutMs).toBeGreaterThan(0);
    expect(opts?.timeoutMs).toBeLessThanOrEqual(12_000);
    // No id list and no array cap in the schema: the parser checks ids and cuts lines itself.
    const schema = JSON.stringify(opts?.jsonSchema);
    expect(schema).not.toContain("maxItems");
    expect(schema).not.toContain('"pho-bo"');
  });

  it("asks the AI alone for the Tìm bằng AI row, with its own budget", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    const chat = vi
      .spyOn(env.deps.ai, "chat")
      .mockRejectedValue(new AiUnavailableError("9router unreachable"));
    const res = await u.post("/api/food/parse", { text: "phở gà", mode: "dish", lang: "en" });
    expect(res.status).toBe(200);
    // Not the search's Phở gà: the row says the AI did not answer.
    expect(await res.json()).toEqual({ source: "search", items: [] });
    expect(chat.mock.calls[0]![2]?.timeoutMs).toBeGreaterThan(12_000);
    // A value it does not know reads as the meal reader, as from a client that sends none.
    const old = await u.post("/api/food/parse", { text: "phở gà", mode: "x", lang: 5 });
    expect(await old.json()).toEqual({
      source: "search",
      items: [{ foodId: "pho-ga", size: "M", quantity: 1 }],
    });
    expect(chat.mock.calls[1]![2]?.timeoutMs).toBeLessThanOrEqual(12_000);
  });

  it("gives a bundle from before F1 the line it logs: the whole amount, no flagged estimate", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    const est = {
      name: "bánh tráng mỡ hành",
      portion: "1 cái ~120 g",
      quantity: 3,
      nhom: "kho",
      parts: [
        { n: "bánh tráng", g: 60 },
        { n: "trứng", g: 50 },
        { n: "dầu", g: 10 },
      ],
      grams: 120,
      kcal: 250, // 4·10 + 4·30 + 9·10
      proteinG: 10,
      fatG: 10,
      carbG: 30,
      alcoholG: 0,
    };
    const doubted = { ...est, name: "bánh tráng mắm ruốc", quantity: 1, kcal: 300 }; // 17 % off
    vi.spyOn(env.deps.ai, "chat").mockResolvedValue(
      JSON.stringify({ items: [], unknown: [est, doubted] }),
    );
    const text = "3 cái bánh tráng mỡ hành, bánh tráng mắm ruốc";
    // That bundle sends no mode, logs an estimate's numbers once at quantity 1, ticks every one and
    // never reads `flagged`.
    const old = await u.post("/api/food/parse", { text });
    expect(await old.json()).toEqual({
      source: "ai",
      items: [],
      estimates: [
        {
          ...est,
          portion: "3 × 1 cái ~120 g",
          quantity: 1,
          kcal: 750,
          proteinG: 30,
          fatG: 30,
          carbG: 90,
        },
      ],
    });
    // One that sends a mode gets one portion and its quantity, the doubted one to show unticked.
    const now = await u.post("/api/food/parse", { text, mode: "read" });
    expect(((await now.json()) as FoodParse).estimates).toEqual([
      est,
      { ...doubted, flagged: true },
    ]);
  });

  it("falls back to the store search when AI is resting", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    vi.spyOn(env.deps.ai, "chat").mockRejectedValue(new AiUnavailableError("9router unreachable"));
    const res = await u.post("/api/food/parse", { text: "2 bánh mì, 1 ly cà phê sữa đá" });
    expect(await res.json()).toEqual({
      source: "search",
      items: [
        { foodId: "banh-mi-thit", size: "M", quantity: 2 },
        { foodId: "ca-phe-sua-da", size: "M", quantity: 1 },
      ],
    });
  });

  it("never calls AI for a user who turned it off", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    await env.db.update(users).set({ aiEnabled: false }).where(eq(users.id, u.userId));
    const chat = vi.spyOn(env.deps.ai, "chat");
    const res = await u.post("/api/food/parse", { text: "phở gà" });
    expect(await res.json()).toEqual({
      source: "search",
      items: [{ foodId: "pho-ga", size: "M", quantity: 1 }],
    });
    expect(chat).not.toHaveBeenCalled();
  });

  it("wants 1-200 characters of text", async () => {
    const env = await setupApp(NOW);
    const u = await member(env);
    const chat = vi.spyOn(env.deps.ai, "chat");
    for (const body of [
      {},
      { text: "" },
      { text: "   " },
      { text: "x".repeat(201) },
      { text: 5 },
    ]) {
      const res = await u.post("/api/food/parse", body);
      expect(res.status).toBe(422);
      expect(((await res.json()) as { message: string }).message).toBe(
        "Gõ món đã ăn, tối đa 200 ký tự",
      );
    }
    expect(chat).not.toHaveBeenCalled();
    expect((await u.post("/api/food/parse", { text: "x".repeat(200) })).status).toBe(200);
  });

  it("needs a signed-in user who is not blocked by screening", async () => {
    const env = await setupApp(NOW);
    for (const path of [
      "/api/food/today",
      "/api/food/day?day=2026-11-01",
      "/api/food/recent",
      "/api/food/mine",
    ]) {
      expect((await env.app.request(path)).status).toBe(401);
    }
    const anon = await env.app.request("/api/food/parse", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "phở" }),
    });
    expect(anon.status).toBe(401);
    const u = await member(env);
    await u.post("/api/screening", {
      answers: {
        age: 17,
        exercisesRegularly: true,
        knownDisease: false,
        symptoms: false,
        pregnantOrBreastfeeding: false,
        insulinOrSulfonylurea: false,
        kidneyDisease: false,
      },
      attestedClearance: false,
    });
    expect((await u.get("/api/food/today")).status).toBe(403);
    expect((await u.get("/api/food/day?day=2026-11-01")).status).toBe(403);
    expect((await u.get("/api/food/recent")).status).toBe(403);
    expect((await u.get("/api/food/mine")).status).toBe(403);
    expect((await u.post("/api/food/parse", { text: "phở" })).status).toBe(403);
  });
});
