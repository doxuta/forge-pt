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
  return { chat, parse };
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
    expect(second[1]).toEqual({ role: "user", content: TEXT });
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
    const COM_CHAY = {
      name: "cơm cháy chà bông",
      portion: "1 đĩa ~150 g",
      kcal: 600,
      proteinG: 15,
      fatG: 24,
      carbG: 80, // 4·15 + 4·80 + 9·24 = 596
    };
    const both = (unknown: unknown[], items: unknown[] = []) => JSON.stringify({ items, unknown });

    it("returns the store's picks and the AI's estimate for the rest", async () => {
      const { chat, parse } = await setup();
      chat.mockResolvedValue(both([COM_CHAY], [{ foodId: "pho-bo", size: "M", quantity: 1 }]));
      expect(await parse("1 tô phở bò với đĩa cơm cháy chà bông")).toEqual({
        source: "ai",
        items: [{ foodId: "pho-bo", size: "M", quantity: 1 }],
        estimates: [{ ...COM_CHAY, name: "cơm cháy chà bông" }],
      });
      expect(chat).toHaveBeenCalledTimes(1);
    });

    it("answers with estimates alone when nothing is in the store", async () => {
      const { chat, parse } = await setup();
      chat.mockResolvedValue(both([COM_CHAY]));
      expect(await parse("cơm cháy chà bông")).toEqual({
        source: "ai",
        items: [],
        estimates: [COM_CHAY],
      });
    });

    it("drops estimates whose numbers cannot be right, and never fixes the picks for them", async () => {
      const { chat, parse } = await setup();
      chat.mockResolvedValue(
        both(
          [
            { ...COM_CHAY, name: "lệch", kcal: 1000 }, // 596 is 40 % under
            { ...COM_CHAY, name: "quá to", kcal: 5000, fatG: 300, carbG: 300, proteinG: 300 },
            { ...COM_CHAY, name: "không calo", kcal: 0, proteinG: 0, fatG: 0, carbG: 0 },
            { ...COM_CHAY, name: "đạm âm", proteinG: -1 },
            { ...COM_CHAY, name: "nhiều đạm", proteinG: 301 },
            { ...COM_CHAY, name: "   " },
            { ...COM_CHAY, name: "x".repeat(61) },
            { ...COM_CHAY, portion: "" },
            { ...COM_CHAY, kcal: "600" },
            { ...COM_CHAY, name: "Phở bò" }, // the store has it: the store wins
            { ...COM_CHAY, name: "bánh căn", kcal: 700, carbG: 105 }, // 4·15+4·105+9·24 = 696
          ],
          [{ foodId: "pho-bo", size: "M", quantity: 1 }],
        ),
      );
      expect(await parse()).toEqual({
        source: "ai",
        items: [{ foodId: "pho-bo", size: "M", quantity: 1 }],
        estimates: [{ ...COM_CHAY, name: "bánh căn", kcal: 700, carbG: 105 }],
      });
      expect(chat).toHaveBeenCalledTimes(1);
    });

    it("rounds the numbers and keeps one of each name", async () => {
      const { chat, parse } = await setup();
      chat.mockResolvedValue(
        both([
          { ...COM_CHAY, kcal: 600.4, proteinG: 15.04 },
          { ...COM_CHAY, name: "Cơm Cháy Chà Bông" },
        ]),
      );
      expect((await parse()).estimates).toEqual([{ ...COM_CHAY, kcal: 600, proteinG: 15 }]);
    });

    it("falls back to today's search when every estimate is dropped and nothing was picked", async () => {
      const { chat, parse } = await setup();
      chat.mockResolvedValue(both([{ ...COM_CHAY, kcal: 5000 }]));
      expect(await parse()).toEqual(SEARCH);
      expect(chat).toHaveBeenCalledTimes(1);
    });

    it("still answers like today when AI is down", async () => {
      const { chat, parse } = await setup();
      chat.mockRejectedValue(new AiUnavailableError("9router answered 502"));
      expect(await parse()).toEqual(SEARCH);
    });

    it("still sends the store list and asks for the unknown dishes apart", async () => {
      const { chat, parse } = await setup();
      chat.mockResolvedValue(both([COM_CHAY]));
      await parse();
      const [system] = chat.mock.calls[0]![1] as ChatMessage[];
      expect(system!.content).toContain("pho-bo | Phở bò |");
      expect(system!.content).toContain("unknown");
      const schema = chat.mock.calls[0]![2]?.jsonSchema as { required: string[] };
      expect(schema.required).toEqual(["items", "unknown"]);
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
    const [system] = chat.mock.calls[0]![1] as ChatMessage[];
    expect(system!.content).toContain("uc-ga-luoc | Ức gà luộc | 1 phần ~150 g");
    // A drink's serving is in millilitres.
    expect(system!.content).toContain("tra-da | Trà đá | 1 ly ~300 ml");
    expect(system!.content).toContain("200 g ức gà luộc (khẩu phần ~150 g) là 1.5");
    // A count said with a weight stays the count, as on the device.
    expect(system!.content).toContain("Đã nói số lượng thì quantity là số lượng đó: 2 lon bia");
    expect(await parse("2 lon bia 330ml", 0)).toEqual({
      source: "search",
      items: [{ foodId: "bia-lon", size: "M", quantity: 2 }],
    });
  });

  it("logs a bug in the AI path but still answers", async () => {
    const { chat, parse } = await setup();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    chat.mockRejectedValue(new TypeError("boom"));
    expect(await parse()).toEqual(SEARCH);
    expect(error).toHaveBeenCalled();
  });
});
