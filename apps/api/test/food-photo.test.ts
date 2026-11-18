import { users } from "@forge/db";
import { eq } from "drizzle-orm";
import { afterEach, expect, it, vi } from "vitest";
import { AiUnavailableError, type ChatMessage } from "../src/ai/gateway.ts";
import { authed, setupApp } from "./utils.ts";

const IMAGE = `data:image/jpeg;base64,${"A".repeat(400)}`;

afterEach(() => {
  vi.restoreAllMocks();
});

async function setup() {
  const env = await setupApp();
  const u = await authed(env.app, env.db, env.clock);
  const seen: { route: string; messages: ChatMessage[] }[] = [];
  let photo: () => string = () => JSON.stringify({ text: "1 tô phở bò,\n 1 quả trứng chần" });
  vi.spyOn(env.deps.ai, "chat").mockImplementation(async (route, messages) => {
    seen.push({ route, messages });
    return photo();
  });
  const send = (body: unknown) => u.post("/api/food/photo", body);
  const answer = (f: () => string) => {
    photo = f;
  };
  return { env, u, seen, send, answer };
}

it("names what the photo shows as one typed line, in one vision call", async () => {
  const { seen, send } = await setup();
  const res = await send({ image: IMAGE });
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ text: "1 tô phở bò, 1 quả trứng chần" });
  expect(seen.map((s) => s.route)).toEqual(["food_photo"]);
  expect(JSON.stringify(seen[0]?.messages)).toContain(IMAGE);
});

it("answers an empty line for a photo with no food", async () => {
  const { send, answer } = await setup();
  answer(() => JSON.stringify({ text: "  " }));
  expect(await (await send({ image: IMAGE })).json()).toEqual({ text: "" });
});

it("cuts an over-long sentence to a typed meal's length", async () => {
  const { send, answer } = await setup();
  answer(() => JSON.stringify({ text: `1 tô phở bò ${"rất dài ".repeat(60)}` }));
  const body = (await (await send({ image: IMAGE })).json()) as { text: string };
  expect(body.text).toHaveLength(200);
});

it("says the AI could not look when it is down, answers nonsense, or is off for him", async () => {
  const { env, u, send, answer } = await setup();
  const down = {
    error: "ai_unavailable",
    message: "AI chưa xem được ảnh lúc này. Thử lại sau, hoặc gõ tên món.",
  };
  answer(() => {
    throw new AiUnavailableError("resting");
  });
  const res = await send({ image: IMAGE });
  expect(res.status).toBe(503);
  expect(await res.json()).toEqual(down);
  answer(() => "not json");
  expect((await send({ image: IMAGE })).status).toBe(503);
  answer(() => JSON.stringify({ dishes: [] }));
  expect((await send({ image: IMAGE })).status).toBe(503);

  await env.db.update(users).set({ aiEnabled: false }).where(eq(users.id, u.userId));
  const off = await send({ image: IMAGE });
  expect(off.status).toBe(503);
  expect(await off.json()).toEqual({
    error: "ai_unavailable",
    message: "AI đang tắt cho tài khoản này.",
  });
});

it("refuses what is not a photo, and a body over its cap", async () => {
  const { env, u, seen, send } = await setup();
  expect((await send({ image: "https://example.com/meal.jpg" })).status).toBe(422);
  expect((await send({ image: "data:image/svg+xml;base64,AAAA" })).status).toBe(422);
  expect((await send({})).status).toBe(422);
  const big = await send({ image: `data:image/jpeg;base64,${"A".repeat(1_600_000)}` });
  expect(big.status).toBe(413);
  expect((await env.app.request("/api/food/photo", { method: "POST", body: "{}" })).status).toBe(
    401,
  );
  void u;
  expect(seen).toEqual([]);
});
