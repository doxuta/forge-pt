import { describe, expect, it, vi } from "vitest";
import { AiTruncatedError, AiUnavailableError, createAiGateway } from "../src/ai/gateway.ts";

const models = {
  food_text: "m-text",
  food_photo: "m-photo",
  food_label: "m-label",
  weekly_note: "m-week",
  explain: "m-explain",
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
