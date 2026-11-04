import { describe, expect, it, vi } from "vitest";
import { AiTruncatedError, AiUnavailableError, createAiGateway } from "../src/ai/gateway.ts";

const models = {
  food_text: "m-text",
  food_photo: "m-photo",
  food_label: "m-label",
  weekly_note: "m-week",
  explain: "m-explain",
  assistant: "m-assistant",
  inbody: "m-inbody",
};
type Fetch = typeof fetch;
const ok = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

describe("ai gateway", () => {
  it("pings GET /models and reports up on 200", async () => {
    const fetch = vi.fn<Fetch>(async () => ok({ data: [] }));
    const ai = createAiGateway({ baseUrl: "http://r/v1", models, fetch });
    expect(await ai.ping()).toBe("up");
    expect(fetch).toHaveBeenCalledWith("http://r/v1/models", expect.anything());
  });

  it("reports down when the router does not answer in time", async () => {
    const fetch = vi.fn<Fetch>(
      (_u, init) =>
        new Promise<Response>((_, rej) =>
          init?.signal?.addEventListener("abort", () => rej(new Error("aborted"))),
        ),
    );
    const ai = createAiGateway({ baseUrl: "http://r/v1", models, fetch, timeoutMs: 50 });
    expect(await ai.ping()).toBe("down");
  });

  it("reports down after a chat the router could not answer, until one works or 2 minutes pass", async () => {
    let status = 503;
    const fetch = vi.fn<Fetch>(async (url) =>
      String(url).endsWith("/models")
        ? ok({ data: [] })
        : status === 200
          ? ok({ choices: [{ message: { content: "x" } }] })
          : new Response("quota", { status }),
    );
    const ai = createAiGateway({ baseUrl: "http://r/v1", models, fetch });
    const chat = () => ai.chat("assistant", [{ role: "user", content: "x" }]);
    expect(await ai.ping()).toBe("up");
    await expect(chat()).rejects.toBeInstanceOf(AiUnavailableError);
    expect(await ai.ping()).toBe("down");
    // ping itself spends no chat call.
    expect(fetch.mock.calls.filter(([u]) => String(u).endsWith("/chat/completions"))).toHaveLength(
      1,
    );

    status = 200;
    await chat();
    expect(await ai.ping()).toBe("up");

    status = 503;
    await expect(chat()).rejects.toBeInstanceOf(AiUnavailableError);
    const later = Date.now() + 2 * 60_000 + 1;
    vi.spyOn(Date, "now").mockReturnValue(later);
    expect(await ai.ping()).toBe("up");
    vi.restoreAllMocks();
  });

  it("does not call the AI down for a chat that ran out of our own time", async () => {
    const fetch = vi.fn<Fetch>((url, init) =>
      String(url).endsWith("/models")
        ? Promise.resolve(ok({ data: [] }))
        : new Promise<Response>((_, rej) =>
            init?.signal?.addEventListener("abort", () => rej(init.signal?.reason)),
          ),
    );
    const ai = createAiGateway({ baseUrl: "http://r/v1", models, fetch });
    await expect(
      ai.chat("assistant", [{ role: "user", content: "x" }], { timeoutMs: 10 }),
    ).rejects.toBeInstanceOf(AiUnavailableError);
    expect(await ai.ping()).toBe("up");
  });

  it("reports down after a chat that could not reach the router", async () => {
    const fetch = vi.fn<Fetch>(async (url) => {
      if (String(url).endsWith("/models")) return ok({ data: [] });
      throw new Error("connection refused");
    });
    const ai = createAiGateway({ baseUrl: "http://r/v1", models, fetch });
    await expect(ai.chat("assistant", [])).rejects.toBeInstanceOf(AiUnavailableError);
    expect(await ai.ping()).toBe("down");
  });

  it("sends the model mapped from the route and the bearer key", async () => {
    const fetch = vi.fn<Fetch>(async () => ok({ choices: [{ message: { content: "xin chào" } }] }));
    const ai = createAiGateway({ baseUrl: "http://r/v1", apiKey: "k", models, fetch });
    expect(await ai.chat("food_text", [{ role: "user", content: "1 tô phở" }])).toBe("xin chào");
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("http://r/v1/chat/completions");
    expect((init!.headers as Record<string, string>).authorization).toBe("Bearer k");
    expect(JSON.parse(init!.body as string).model).toBe("m-text");
  });

  it("requests strict json_schema output when a schema is given", async () => {
    const fetch = vi.fn<Fetch>(async () => ok({ choices: [{ message: { content: "{}" } }] }));
    const ai = createAiGateway({ baseUrl: "http://r/v1", models, fetch });
    await ai.chat("food_text", [{ role: "user", content: "x" }], {
      jsonSchema: { type: "object" },
    });
    expect(JSON.parse(fetch.mock.calls[0][1]!.body as string).response_format).toEqual({
      type: "json_schema",
      json_schema: { name: "out", schema: { type: "object" }, strict: true },
    });
  });

  it("asks for a non-streamed reply (9router streams SSE by default)", async () => {
    const fetch = vi.fn<Fetch>(async () => ok({ choices: [{ message: { content: "x" } }] }));
    const ai = createAiGateway({ baseUrl: "http://r/v1", models, fetch });
    await ai.chat("explain", [{ role: "user", content: "x" }]);
    expect(JSON.parse(fetch.mock.calls[0][1]!.body as string).stream).toBe(false);
  });

  it("also states the schema in a leading system message (Gemini ignores response_format)", async () => {
    const fetch = vi.fn<Fetch>(async () => ok({ choices: [{ message: { content: "{}" } }] }));
    const ai = createAiGateway({ baseUrl: "http://r/v1", models, fetch });
    const user = { role: "user" as const, content: "x" };
    await ai.chat("food_text", [user], { jsonSchema: { type: "object", required: ["kcal"] } });
    const sent = JSON.parse(fetch.mock.calls[0][1]!.body as string).messages;
    expect(sent).toHaveLength(2);
    expect(sent[0].role).toBe("system");
    expect(sent[0].content).toContain('{"type":"object","required":["kcal"]}');
    expect(sent[1]).toEqual(user);
  });

  it("folds the schema into the caller's last system message (9router keeps only that one)", async () => {
    const fetch = vi.fn<Fetch>(async () => ok({ choices: [{ message: { content: "{}" } }] }));
    const ai = createAiGateway({ baseUrl: "http://r/v1", models, fetch });
    const messages = [
      { role: "system" as const, content: "Bạn là chuyên gia dinh dưỡng." },
      { role: "user" as const, content: "x" },
    ];
    await ai.chat("food_text", messages, { jsonSchema: { type: "object" } });
    const sent = JSON.parse(fetch.mock.calls[0][1]!.body as string).messages;
    expect(sent.filter((m: { role: string }) => m.role === "system")).toHaveLength(1);
    expect(sent[0].content).toContain("Bạn là chuyên gia dinh dưỡng.");
    expect(sent[0].content).toContain('{"type":"object"}');
    expect(sent[1]).toEqual(messages[1]);
    expect(messages[0].content).toBe("Bạn là chuyên gia dinh dưỡng."); // caller's array untouched
  });

  it("adds the schema as a text part when the system message has array content", async () => {
    const fetch = vi.fn<Fetch>(async () => ok({ choices: [{ message: { content: "{}" } }] }));
    const ai = createAiGateway({ baseUrl: "http://r/v1", models, fetch });
    const system = { role: "system" as const, content: [{ type: "text" as const, text: "A" }] };
    await ai.chat("food_text", [system, { role: "user", content: "x" }], {
      jsonSchema: { type: "object" },
    });
    const sent = JSON.parse(fetch.mock.calls[0][1]!.body as string).messages;
    expect(sent[0].content).toHaveLength(2);
    expect(sent[0].content[0]).toEqual({ type: "text", text: "A" });
    expect(sent[0].content[1].text).toContain('{"type":"object"}');
    expect(system.content).toHaveLength(1);
  });

  it("leaves messages untouched when no schema is given", async () => {
    const fetch = vi.fn<Fetch>(async () => ok({ choices: [{ message: { content: "x" } }] }));
    const ai = createAiGateway({ baseUrl: "http://r/v1", models, fetch });
    const messages = [{ role: "user" as const, content: "x" }];
    await ai.chat("explain", messages);
    expect(JSON.parse(fetch.mock.calls[0][1]!.body as string).messages).toEqual(messages);
  });

  it("treats Gemini's finish_reason=max_tokens as truncated too", async () => {
    const ai = createAiGateway({
      baseUrl: "http://r/v1",
      models,
      fetch: vi.fn<Fetch>(async () =>
        ok({
          choices: [{ finish_reason: "max_tokens", message: { content: "**Tên món:** Phở" } }],
        }),
      ),
    });
    await expect(ai.chat("food_text", [{ role: "user", content: "x" }])).rejects.toBeInstanceOf(
      AiTruncatedError,
    );
  });

  it("uses a 3 s timeout for ping and 60 s for chat by default", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    try {
      const fetch = vi.fn<Fetch>(async () => ok({ choices: [{ message: { content: "x" } }] }));
      const ai = createAiGateway({ baseUrl: "http://r/v1", models, fetch });
      await ai.ping();
      expect(timeout).toHaveBeenLastCalledWith(3000);
      await ai.chat("explain", [{ role: "user", content: "x" }]);
      expect(timeout).toHaveBeenLastCalledWith(60000);
    } finally {
      timeout.mockRestore();
    }
  });

  it("lets one chat call ask for a shorter timeout", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    try {
      const fetch = vi.fn<Fetch>(async () => ok({ choices: [{ message: { content: "x" } }] }));
      const ai = createAiGateway({ baseUrl: "http://r/v1", models, fetch });
      await ai.chat("food_text", [{ role: "user", content: "x" }], { timeoutMs: 4321 });
      expect(timeout).toHaveBeenLastCalledWith(4321);
    } finally {
      timeout.mockRestore();
    }
  });

  it("throws AiTruncatedError (an AiUnavailableError) when the reply hit max_tokens", async () => {
    const ai = createAiGateway({
      baseUrl: "http://r/v1",
      models,
      fetch: vi.fn<Fetch>(async () =>
        ok({ choices: [{ finish_reason: "length", message: { content: '{"kcal": 4' } }] }),
      ),
    });
    const reply = ai.chat("food_text", [{ role: "user", content: "x" }], { maxTokens: 5 });
    await expect(reply).rejects.toBeInstanceOf(AiTruncatedError);
    await expect(reply).rejects.toBeInstanceOf(AiUnavailableError);
  });

  it("throws AiUnavailableError on a non-2xx answer", async () => {
    const ai = createAiGateway({
      baseUrl: "http://r/v1",
      models,
      fetch: vi.fn<Fetch>(async () => new Response("x", { status: 502 })),
    });
    await expect(ai.chat("explain", [{ role: "user", content: "x" }])).rejects.toBeInstanceOf(
      AiUnavailableError,
    );
  });
});
