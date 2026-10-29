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
    { foodId: "trung-chien", size: "M", quantity: 1 },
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
        { foodId: "trung-chan", size: "M", quantity: 10 },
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

  it("logs a bug in the AI path but still answers", async () => {
    const { chat, parse } = await setup();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    chat.mockRejectedValue(new TypeError("boom"));
    expect(await parse()).toEqual(SEARCH);
    expect(error).toHaveBeenCalled();
  });
});
