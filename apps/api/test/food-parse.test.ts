import { users } from "@forge/db";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseFood } from "../src/ai/food-parse.ts";
import { AiTruncatedError, AiUnavailableError, type ChatMessage } from "../src/ai/gateway.ts";
import { authed, setupApp } from "./utils.ts";

const reply = (items: unknown) => JSON.stringify({ items });
const TEXT = "1 tô phở bò thêm trứng";
// What guessFoods makes of TEXT without AI.
const SEARCH = {
  source: "search",
  items: [
    { foodId: "pho-bo", size: "M", quantity: 1 },
    { foodId: "trung-chan", size: "M", quantity: 1 },
  ],
};

async function setup() {
  const env = await setupApp();
  const u = await authed(env.app, env.db, env.clock);
  const chat = vi.spyOn(env.deps.ai, "chat");
  const parse = (text = TEXT, budgetMs?: number) =>
    parseFood(env.deps, u.userId, text, budgetMs === undefined ? {} : { budgetMs });
  const ask = (text: string, opts: Parameters<typeof parseFood>[3]) =>
    parseFood(env.deps, u.userId, text, opts);
  return { env, u, chat, parse, ask };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("parseFood", () => {
  it("keeps the AI's picks that the store has, in a valid size", async () => {
    const { chat, parse } = await setup();
    chat.mockResolvedValue(
      reply([
        { foodId: "pho-bo", size: "L", quantity: 1 },
        { foodId: "pho-sao-hoa", size: "M", quantity: 1 }, // not in the store
        { foodId: "trung-chan", size: "XL", quantity: 1 }, // no such size
        { foodId: "trung-chan", size: "M", quantity: 2 },
      ]),
    );
    expect(await parse()).toEqual({
      source: "ai",
      items: [
        { foodId: "pho-bo", size: "L", quantity: 1 },
        { foodId: "trung-chan", size: "M", quantity: 2 },
      ],
    });
    expect(chat).toHaveBeenCalledTimes(1);
  });

  it("drops 0 servings, caps at 10, snaps to 0.5 and adds up the same dish and size", async () => {
    const { chat, parse } = await setup();
    chat.mockResolvedValue(
      reply([
        { foodId: "pho-bo", size: "M", quantity: 0 },
        { foodId: "trung-chan", size: "M", quantity: 99 },
        { foodId: "com-trang", size: "M", quantity: 1.3 },
        { foodId: "com-trang", size: "M", quantity: 1 },
      ]),
    );
    expect(await parse()).toEqual({
      source: "ai",
      items: [
        // The cap is told to whoever asked: `asked` keeps what was said.
        { foodId: "trung-chan", size: "M", quantity: 10, asked: 99 },
        { foodId: "com-trang", size: "M", quantity: 2.5 },
      ],
    });
  });

  it("returns at most 8 dishes whatever the model sends", async () => {
    const { chat, parse } = await setup();
    const ids = ["pho-bo", "pho-ga", "bun-cha", "bun-ca", "bun-oc", "com-trang", "cha-gio"];
    chat.mockResolvedValue(
      reply(["S", "M"].flatMap((size) => ids.map((foodId) => ({ foodId, size, quantity: 1 })))),
    );
    const res = await parse();
    expect(res.source).toBe("ai");
    expect(res.items).toHaveLength(8);
  });

  it("reads a reply wrapped in a code fence", async () => {
    const { chat, parse } = await setup();
    chat.mockResolvedValue(
      `\`\`\`json\n${reply([{ foodId: "pho-ga", size: "M", quantity: 1 }])}\n\`\`\``,
    );
    expect(await parse()).toEqual({
      source: "ai",
      items: [{ foodId: "pho-ga", size: "M", quantity: 1 }],
    });
  });

  it("asks the AI to fix broken JSON, then uses the fixed answer", async () => {
    const { chat, parse } = await setup();
    chat
      .mockResolvedValueOnce('{"items": [{"foodId": "pho-bo"')
      .mockResolvedValueOnce(reply([{ foodId: "pho-bo", size: "M", quantity: 1 }]));
    expect(await parse()).toEqual({
      source: "ai",
      items: [{ foodId: "pho-bo", size: "M", quantity: 1 }],
    });
    expect(chat).toHaveBeenCalledTimes(2);
    const second = chat.mock.calls[1]![1] as ChatMessage[];
    expect(second).toHaveLength(4);
    // The user turn is the shortlist, then the text as typed.
    expect(second[1]!.role).toBe("user");
    expect(second[1]!.content).toContain(`<goc>${TEXT}</goc>`);
    expect(second[2]).toEqual({ role: "assistant", content: '{"items": [{"foodId": "pho-bo"' });
    expect(second[3]!.role).toBe("user");
  });

  it("falls back to the search after two failed fixes", async () => {
    const { chat, parse } = await setup();
    chat.mockResolvedValue("Phở bò và trứng");
    expect(await parse()).toEqual(SEARCH);
    expect(chat).toHaveBeenCalledTimes(3);
  });

  it("asks for a fix when every pick is wrong, not when there was nothing to pick", async () => {
    const { chat, parse } = await setup();
    chat.mockResolvedValue(reply([{ foodId: "pho-sao-hoa", size: "M", quantity: 1 }]));
    expect(await parse()).toEqual(SEARCH);
    expect(chat).toHaveBeenCalledTimes(3);

    chat.mockReset();
    chat.mockResolvedValue(reply([]));
    expect(await parse()).toEqual(SEARCH);
    expect(chat).toHaveBeenCalledTimes(1);

    chat.mockReset();
    chat.mockResolvedValue(JSON.stringify({ dishes: [] }));
    expect(await parse()).toEqual(SEARCH);
    expect(chat).toHaveBeenCalledTimes(3);
  });

  it("goes straight to the search when AI is down or cut off", async () => {
    const { chat, parse } = await setup();
    chat.mockRejectedValue(new AiUnavailableError("9router answered 502"));
    expect(await parse()).toEqual(SEARCH);
    expect(chat).toHaveBeenCalledTimes(1);
    chat.mockReset();
    chat.mockRejectedValue(new AiTruncatedError("9router reply truncated"));
    expect(await parse()).toEqual(SEARCH);
    expect(chat).toHaveBeenCalledTimes(1);
  });

  it("stops waiting when the whole turn runs out of time", async () => {
    const { chat, parse } = await setup();
    // A gateway that ignores its timeout and never answers.
    chat.mockImplementation(() => new Promise<string>(() => {}));
    const started = Date.now();
    expect(await parse(TEXT, 50)).toEqual(SEARCH);
    expect(Date.now() - started).toBeLessThan(2_000);
    expect(chat).toHaveBeenCalledTimes(1);
    expect(chat.mock.calls[0]![2]?.timeoutMs).toBeLessThanOrEqual(50);
  });

  it("gives every fix only the time left in the turn", async () => {
    const { chat, parse } = await setup();
    chat.mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 30));
      return "not json";
    });
    expect(await parse(TEXT, 1_000)).toEqual(SEARCH);
    const timeouts = chat.mock.calls.map((c) => c[2]?.timeoutMs ?? Number.NaN);
    expect(timeouts).toHaveLength(3);
    expect(timeouts[0]).toBeLessThanOrEqual(1_000);
    expect(timeouts[1]).toBeLessThan(timeouts[0]!);
    expect(timeouts[2]).toBeLessThan(timeouts[1]!);
  });

  describe("dishes the store does not have", () => {
    // Every field the prompt asks for: the parser drops a line missing any (spec §5.3). Head word
    // bánh: no store dish to compare against, so nothing here is flagged by accident.
    const BANH_CAN = {
      name: "bánh mơ",
      portion: "1 đĩa ~250 g",
      quantity: 1,
      nhom: "kho",
      parts: [
        { n: "bánh mơ", g: 200 },
        { n: "trứng cút", g: 30 },
        { n: "mỡ hành", g: 20 },
      ],
      grams: 250,
      kcal: 380,
      proteinG: 14,
      fatG: 12,
      carbG: 54, // 4·14 + 4·54 + 9·12 = 380
      alcoholG: 0,
    };
    const both = (unknown: unknown[], items: unknown[] = []) => JSON.stringify({ items, unknown });
    const without = (key: keyof typeof BANH_CAN) => {
      const { [key]: _, ...rest } = BANH_CAN;
      return { ...rest, name: `thiếu ${key}` };
    };

    it("returns the store's picks and the AI's estimate for the rest", async () => {
      const { chat, parse } = await setup();
      chat.mockResolvedValue(both([BANH_CAN], [{ foodId: "pho-bo", size: "M", quantity: 1 }]));
      expect(await parse("1 tô phở bò với đĩa bánh mơ")).toEqual({
        source: "ai",
        items: [{ foodId: "pho-bo", size: "M", quantity: 1 }],
        estimates: [BANH_CAN],
      });
      expect(chat).toHaveBeenCalledTimes(1);
    });

    it("answers with estimates alone when nothing is in the store", async () => {
      const { chat, parse } = await setup();
      chat.mockResolvedValue(both([BANH_CAN]));
      expect(await parse("bánh mơ")).toEqual({ source: "ai", items: [], estimates: [BANH_CAN] });
    });

    it("drops estimates whose numbers cannot be right or are missing, and never fixes the picks for them", async () => {
      const { chat, parse } = await setup();
      chat.mockResolvedValue(
        both(
          [
            { ...BANH_CAN, name: "lệch", kcal: 600 }, // 380 is 37 % under
            { ...BANH_CAN, name: "quá to", kcal: 5000, fatG: 300, carbG: 300, proteinG: 300 },
            { ...BANH_CAN, name: "không calo", kcal: 0, proteinG: 0, fatG: 0, carbG: 0 },
            { ...BANH_CAN, name: "đạm âm", proteinG: -1 },
            { ...BANH_CAN, name: "nhiều đạm", proteinG: 301 },
            { ...BANH_CAN, name: "   " },
            { ...BANH_CAN, name: "x".repeat(61) },
            { ...BANH_CAN, name: "không phần", portion: "" },
            { ...BANH_CAN, name: "chữ", kcal: "380" },
            // The router does not hold the model to the schema: a reply missing grams (or any new
            // field) is dropped, never shown with the checks that need it skipped.
            without("grams"),
            without("parts"),
            without("quantity"),
            without("nhom"),
            without("alcoholG"),
            { ...BANH_CAN, name: "nhóm lạ", nhom: "soup" },
            { ...BANH_CAN, name: "không phần nào", quantity: 0 },
            { ...BANH_CAN, name: "không thành phần", parts: [] },
            // The parts weigh 150 g of a 250 g portion: 40 % apart.
            { ...BANH_CAN, name: "thiếu cân", parts: [{ n: "bánh", g: 150 }] },
            // 800 kcal a bowl is fine, 4 bowls (3 200 kcal) is more than one custom line holds.
            {
              ...BANH_CAN,
              name: "bánh canh ghẹ",
              portion: "1 tô ~600 g",
              quantity: 4,
              parts: [{ n: "bánh canh ghẹ", g: 600 }],
              grams: 600,
              kcal: 800,
              proteinG: 30,
              fatG: 30,
              carbG: 100, // 4·30 + 4·100 + 9·30 = 790
            },
            // The store has it and it is picked already: not added twice.
            { ...BANH_CAN, name: "Phở bò" },
            { ...BANH_CAN, name: "bánh đúc", kcal: 700, carbG: 134 }, // 4·14+4·134+9·12 = 700
          ],
          [{ foodId: "pho-bo", size: "M", quantity: 1 }],
        ),
      );
      expect(await parse()).toEqual({
        source: "ai",
        items: [{ foodId: "pho-bo", size: "M", quantity: 1 }],
        estimates: [{ ...BANH_CAN, name: "bánh đúc", kcal: 700, carbG: 134 }],
      });
      expect(chat).toHaveBeenCalledTimes(1);
    });

    it("keeps one portion's numbers and the quantity said, up to what a line holds", async () => {
      const { chat, parse } = await setup();
      // 3 × 380 kcal and 3 × 54 g carbs fit a custom line.
      chat.mockResolvedValue(both([{ ...BANH_CAN, quantity: 3.2 }]));
      expect((await parse("3 đĩa bánh mơ")).estimates).toEqual([{ ...BANH_CAN, quantity: 3 }]);
    });

    it("flags, still shown, an estimate 15-25 % off or far from store dishes like it", async () => {
      const { chat, parse } = await setup();
      const pho = (name: string, kcal: number, proteinG: number, fatG: number, carbG: number) => ({
        name,
        portion: "1 tô ~500 g",
        quantity: 1,
        nhom: "nuoc",
        parts: [
          { n: "bánh phở", g: 200 },
          { n: "nước dùng", g: 300 },
        ],
        grams: 500,
        kcal,
        proteinG,
        fatG,
        carbG,
        alcoholG: 0,
      });
      chat.mockResolvedValue(
        both([
          { ...BANH_CAN, name: "bánh ram", kcal: 450 }, // 380 is 16 % under: flagged
          { ...BANH_CAN, name: "bánh lọt", kcal: 520 }, // 27 % under: dropped
          // 3 kcal a gram and 1 500 a bowl against Phở bò's 0,97 and 485: flagged.
          pho("phở sốt me", 1500, 60, 70, 156),
          // Like the store's phở: kept as is.
          pho("phở chua", 500, 25, 15, 66),
          // Fried rice crust is 4 kcal a gram: since spec §5.8 the store has cơm cháy dishes to
          // compare it with, so the old false alarm against cooked rice's 1,3-1,7 is gone.
          {
            ...BANH_CAN,
            name: "cơm cháy mắm hành",
            portion: "1 đĩa ~150 g",
            parts: [{ n: "cơm cháy", g: 150 }],
            grams: 150,
            kcal: 600,
            proteinG: 15,
            fatG: 24,
            carbG: 80,
          },
        ]),
      );
      const flags = (await parse("bánh ram, phở sốt me, phở chua, cơm cháy")).estimates?.map(
        (e) => [e.name, e.flagged ?? false],
      );
      expect(flags).toEqual([
        ["bánh ram", true],
        ["phở sốt me", true],
        ["phở chua", false],
        ["cơm cháy mắm hành", false],
      ]);
    });

    it("flags a bowl far bigger than the store's bowls of it, even at the same kcal a gram", async () => {
      const { chat, parse } = await setup();
      chat.mockResolvedValue(
        both([
          {
            name: "phở sụn",
            portion: "1 tô ~1500 g",
            quantity: 1,
            nhom: "nuoc",
            parts: [{ n: "phở sụn", g: 1500 }],
            grams: 1500,
            kcal: 1500, // 1 a gram like Phở bò's 0,97, but 3 of its 485 kcal bowls
            proteinG: 60,
            fatG: 70,
            carbG: 156,
            alcoholG: 0,
          },
        ]),
      );
      expect((await parse("phở sụn")).estimates?.[0]?.flagged).toBe(true);
    });

    it("compares kcal with every anchor when none has the portion's unit, as on an English phone", async () => {
      const { chat, ask } = await setup();
      const big = (name: string, portion: string) => ({
        name,
        portion,
        quantity: 1,
        nhom: "nuoc",
        parts: [{ n: name, g: 1500 }],
        grams: 1500,
        kcal: 1500, // 1 a gram like Phở bò's 0,97, but 3 of its 485 kcal bowls
        proteinG: 60,
        fatG: 70,
        carbG: 156,
        alcoholG: 0,
      });
      for (const [portion, lang] of [
        ["1 bowl ~1500 g", "en"],
        ["1 phần ~1500 g", "vi"],
      ] as const) {
        chat.mockResolvedValueOnce(
          JSON.stringify({ items: [], unknown: [big("phở sụn", portion)] }),
        );
        const got = await ask("phở sụn", { mode: "dish", lang });
        expect(got.estimates?.[0]?.flagged, portion).toBe(true);
      }
    });

    it("compares a name typed without marks, or with mỳ, by its head word too", async () => {
      const { chat, parse } = await setup();
      // 2,8 kcal a gram and 1 400 a bowl against Phở bò's and Mì Quảng's.
      const rich = (name: string) => ({
        name,
        portion: "1 tô ~500 g",
        quantity: 1,
        nhom: "nuoc",
        parts: [
          { n: "bánh", g: 200 },
          { n: "nước dùng", g: 200 },
          { n: "mỡ", g: 100 },
        ],
        grams: 500,
        kcal: 1400,
        proteinG: 40,
        fatG: 100,
        carbG: 85,
        alcoholG: 0,
      });
      chat.mockResolvedValue(
        both([
          rich("pho sun dac biet"),
          rich("mỳ quảng sụn đặc biệt"),
          rich("my quang sun dac biet"),
        ]),
      );
      const flags = (await parse("pho sun dac biet")).estimates?.map((e) => [e.name, e.flagged]);
      expect(flags).toEqual([
        ["pho sun dac biet", true],
        ["mỳ quảng sụn đặc biệt", true],
        ["my quang sun dac biet", true],
      ]);
    });

    it("compares no bánh or sữa: those head words name too many kinds of dish", async () => {
      const { chat, parse } = await setup();
      const dense = (name: string, portion: string, grams: number) => ({
        ...BANH_CAN,
        name,
        portion,
        parts: [{ n: name, g: grams }],
        grams,
      });
      // 380 kcal: 4,5 a gram against bánh mì's or bánh bèo's 1-2, 3,8 against fresh milk's 0,7.
      chat.mockResolvedValue(
        both([
          dense("bánh đậu ván", "1 hộp ~85 g", 85),
          dense("sữa đặc dừa", "1 hộp ~100 g", 100),
          // Typed without marks: still bánh and sữa.
          dense("banh dau van nuong", "1 hộp ~85 g", 85),
          dense("sua dac dua", "1 hộp ~100 g", 100),
        ]),
      );
      const flags = (await parse("bánh đậu ván, sữa đặc dừa")).estimates?.map((e) => e.flagged);
      expect(flags).toEqual([undefined, undefined, undefined, undefined]);
    });

    it("rounds the numbers and keeps one of each name", async () => {
      const { chat, parse } = await setup();
      chat.mockResolvedValue(
        both([
          { ...BANH_CAN, kcal: 380.4, proteinG: 14.04 },
          { ...BANH_CAN, name: "Bánh Mơ" },
        ]),
      );
      expect((await parse()).estimates).toEqual([BANH_CAN]);
    });

    it("turns an unknown named exactly as a store dish into a pick, marks and all", async () => {
      const { chat, parse } = await setup();
      const cooked = {
        ...BANH_CAN,
        portion: "1 đĩa ~200 g",
        parts: [{ n: "cà tím", g: 200 }],
        grams: 200,
        kcal: 223,
        proteinG: 4,
        fatG: 15,
        carbG: 18,
      };
      chat.mockResolvedValue(
        both([
          { ...cooked, name: "Phở gà", quantity: 2 }, // the store's name: a pick of 2
          { ...cooked, name: "cá kho" }, // an alias of Cá kho tộ, marks and all
          // Only the marks differ from "cá kho": eggplant, not fish. Stays an estimate, unflagged:
          // the one "cà" dish its shortlist holds is Cà phê đen không đường, a drink, no anchor.
          { ...cooked, name: "cà kho" },
          { ...cooked, name: "ca kho" }, // no marks: matched by letters, picked already
        ]),
      );
      expect(await parse("2 tô phở gà, cá kho, cà kho")).toEqual({
        source: "ai",
        items: [
          { foodId: "pho-ga", size: "M", quantity: 2 },
          { foodId: "ca-kho-to", size: "M", quantity: 1 },
        ],
        estimates: [{ ...cooked, name: "cà kho" }],
      });
    });

    it("falls back to today's search when every estimate is dropped and nothing was picked", async () => {
      const { chat, parse } = await setup();
      chat.mockResolvedValue(both([{ ...BANH_CAN, kcal: 5000 }]));
      expect(await parse()).toEqual(SEARCH);
      expect(chat).toHaveBeenCalledTimes(1);
    });

    it("still answers like today when AI is down", async () => {
      const { chat, parse } = await setup();
      chat.mockRejectedValue(new AiUnavailableError("9router answered 502"));
      expect(await parse()).toEqual(SEARCH);
    });

    it("sends a fixed system prompt and the shortlist, with its numbers, in the user turn", async () => {
      const { chat, parse } = await setup();
      chat.mockResolvedValue(both([BANH_CAN]));
      await parse();
      await parse("bánh mơ");
      const [[system, user], [system2, user2]] = chat.mock.calls.map((c) => c[1] as ChatMessage[]);
      // One system prompt whatever is typed: the router caches it.
      expect(system2).toEqual(system);
      expect(system!.content).toContain("unknown");
      expect(system!.content).not.toContain("pho-bo");
      expect(user!.content).toContain("pho-bo | Phở bò | 1 tô ~500 g | 485, ");
      expect(user!.content).not.toContain("banh-can");
      expect(user2!.content).not.toContain("pho-bo |");
      const schema = chat.mock.calls[0]![2]?.jsonSchema as { required: string[] };
      expect(schema.required).toEqual(["items", "unknown"]);
      // No id list, no array cap: the code checks both.
      expect(JSON.stringify(schema)).not.toContain('"pho-bo"');
      expect(JSON.stringify(schema)).not.toContain("maxItems");
    });
  });

  it("gives each serving's weight, so grams typed become servings, AI or not", async () => {
    const { chat, parse } = await setup();
    chat.mockRejectedValueOnce(new AiUnavailableError("9router answered 502"));
    // The search reads grams itself: 200 g of a 150 g serving is 1,5, never 10.
    expect(await parse("200 g ức gà")).toEqual({
      source: "search",
      items: [{ foodId: "uc-ga-luoc", size: "M", quantity: 1.5 }],
    });
    const [system, user] = chat.mock.calls[0]![1] as ChatMessage[];
    expect(user!.content).toContain("uc-ga-luoc | Ức gà luộc | 1 phần ~150 g");
    expect(system!.content).toContain("200 g ức gà luộc (khẩu phần ~150 g) là 1.5");
    // A count said with a weight stays the count, as on the device.
    expect(system!.content).toContain("Đã nói số lượng thì quantity là số lượng đó: 2 lon bia");
    expect(await parse("2 lon bia 330ml", 0)).toEqual({
      source: "search",
      items: [{ foodId: "bia-lon", size: "M", quantity: 2 }],
    });
    // A drink's serving is in millilitres.
    chat.mockRejectedValueOnce(new AiUnavailableError("9router answered 502"));
    await parse("1 ly trà đá");
    expect((chat.mock.calls[1]![1] as ChatMessage[])[1]!.content).toContain(
      "tra-da | Trà đá | 1 ly ~300 ml",
    );
  });

  it("logs a bug in the AI path but still answers", async () => {
    const { chat, parse } = await setup();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    chat.mockRejectedValue(new TypeError("boom"));
    expect(await parse()).toEqual(SEARCH);
    expect(error).toHaveBeenCalled();
  });

  describe("the Tìm bằng AI row (mode dish)", () => {
    const ESTIMATE = {
      name: "bánh mơ",
      portion: "1 plate ~250 g",
      quantity: 1,
      nhom: "kho",
      parts: [{ n: "rice cakes", g: 250 }],
      grams: 250,
      kcal: 380,
      proteinG: 14,
      fatG: 12,
      carbG: 54,
      alcoholG: 0,
    };

    it("gets its own longer budget and tokens; reading a meal keeps 12 s", async () => {
      const { chat, ask } = await setup();
      chat.mockResolvedValue(JSON.stringify({ items: [], unknown: [ESTIMATE] }));
      expect(await ask("bánh mơ", { mode: "dish", lang: "en" })).toEqual({
        source: "ai",
        items: [],
        estimates: [ESTIMATE],
      });
      await ask("bánh mơ", {});
      const [dish, read] = chat.mock.calls.map((c) => c[2]!);
      expect(dish.timeoutMs).toBeGreaterThan(12_000);
      expect(dish.timeoutMs).toBeLessThanOrEqual(20_000);
      expect(read.timeoutMs).toBeLessThanOrEqual(12_000);
      expect(dish.maxTokens).toBeGreaterThan(read.maxTokens!);
      // English asks for the portion in English, in the user turn: the system prompt stays one.
      const [en, vi] = chat.mock.calls.map((c) => c[1] as ChatMessage[]);
      expect(en![0]).toEqual(vi![0]);
      expect(en![1]!.content).toMatch(/tiếng Anh/);
      expect(vi![1]!.content).not.toMatch(/tiếng Anh/);
    });

    it("answers no dish when the AI cannot, never the device's search", async () => {
      const { env, u, chat, ask } = await setup();
      // guessFoods finds "phở bò": the row must not show it as the AI's answer.
      chat.mockRejectedValue(new AiUnavailableError("9router answered 502"));
      const none = { source: "search", items: [] };
      expect(await ask("phở bò", { mode: "dish" })).toEqual(none);
      chat.mockReset();
      chat.mockResolvedValue("not json");
      expect(await ask("phở bò", { mode: "dish" })).toEqual(none);
      expect(chat).toHaveBeenCalledTimes(3);
      await env.db.update(users).set({ aiEnabled: false }).where(eq(users.id, u.userId));
      expect(await ask("phở bò", { mode: "dish" })).toEqual(none);
      expect(chat).toHaveBeenCalledTimes(3);
    });

    it("says the AI answered with no dish, apart from not answering", async () => {
      const { chat, ask } = await setup();
      // Not food, or every estimate dropped by the checks: the AI did answer, so the row must not
      // invite another tap that spends a call on the same answer.
      chat.mockResolvedValueOnce(JSON.stringify({ items: [], unknown: [] }));
      expect(await ask("cái bàn gỗ", { mode: "dish" })).toEqual({ source: "ai", items: [] });
      chat.mockResolvedValueOnce(
        JSON.stringify({ items: [], unknown: [{ ...ESTIMATE, kcal: 5000 }] }),
      );
      expect(await ask("bánh mơ", { mode: "dish" })).toEqual({ source: "ai", items: [] });
      expect(chat).toHaveBeenCalledTimes(2);
    });

    it("asks for kinds of an ambiguous dish in the row only, never when reading a meal", async () => {
      const { chat, ask } = await setup();
      chat.mockResolvedValue(JSON.stringify({ items: [], unknown: [ESTIMATE] }));
      await ask("bánh mơ", { mode: "dish" });
      await ask("bánh mơ", { mode: "read" });
      const [dish, read] = chat.mock.calls.map((c) => c[1] as ChatMessage[]);
      // Đọc món and Hỏi Forge tick every line: three kinds of one plate would log three plates.
      expect(read![0]!.content).not.toMatch(/3 kiểu/);
      expect(read![1]!.content).not.toMatch(/3 kiểu/);
      expect(dish![1]!.content).toMatch(/tối đa 3 kiểu/);
      expect(dish![0]).toEqual(read![0]);
    });
  });

  it("makes at most 30 real AI calls per user a Vietnam day, repairs included", async () => {
    const { env, chat, parse } = await setup();
    const other = await authed(env.app, env.db, env.clock, "Khác");
    // 17:00 UTC is midnight in Vietnam.
    env.clock.now = new Date("2026-10-28T16:00:00Z");
    chat.mockResolvedValue("not json"); // 3 calls a parse: the first and two repairs
    for (let i = 0; i < 10; i++) await parse();
    expect(chat).toHaveBeenCalledTimes(30);
    expect(await parse()).toEqual(SEARCH);
    expect(chat).toHaveBeenCalledTimes(30);
    // Another user has their own 30.
    await parseFood(env.deps, other.userId, TEXT);
    expect(chat).toHaveBeenCalledTimes(33);
    // A new day in Vietnam, a new 30.
    env.clock.now = new Date("2026-10-28T17:00:00Z");
    await parse();
    expect(chat).toHaveBeenCalledTimes(36);
  });
});
