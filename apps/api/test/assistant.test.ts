import { EQUIPMENT } from "@forge/content";
import { foodById } from "@forge/content/foods";
import { users } from "@forge/db";
import { type AssistantReply, type AssistantSession, nutrientsFor } from "@forge/engine";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AI_FAILED, ASSISTANT, verdictVi } from "../src/ai/assistant.ts";
import { AiUnavailableError, type ChatMessage } from "../src/ai/gateway.ts";
import { USER_A } from "./part2-fixtures.ts";
import { authed, setupApp } from "./utils.ts";

// The clock starts at 2026-10-28 07:00 in Vietnam.
const TODAY = "2026-10-28";

const SESSION: AssistantSession = {
  exercises: [
    {
      exerciseId: "bench-press",
      nameVi: "Đẩy ngực",
      done: 1,
      sets: 3,
      next: { loadKg: 40, reps: [8, 10] },
    },
  ],
};

type Script = (messages: ChatMessage[]) => unknown;

async function setup() {
  const env = await setupApp();
  const u = await authed(env.app, env.db, env.clock);
  const chat = vi.spyOn(env.deps.ai, "chat");
  /** The assistant answers with `script`; the food parse with `food` (nothing found by default). */
  const fake = (script: Script, food: unknown = { items: [], unknown: [] }) =>
    chat.mockImplementation(async (route, messages) => {
      if (route === "food_text") return JSON.stringify(food);
      const r = script(messages);
      return typeof r === "string" ? r : JSON.stringify(r);
    });
  const ask = async (text: string, activeSession?: AssistantSession, lang?: string) => {
    const res = await u.post("/api/assistant", {
      messages: [{ role: "user", text }],
      ...(activeSession && { activeSession }),
      ...(lang && { lang }),
    });
    return { status: res.status, body: (await res.json()) as AssistantReply };
  };
  return { env, u, chat, fake, ask };
}

const answer =
  (actions: unknown[], reply = "Bấm Áp dụng để lưu.") =>
  () => ({ reply, actions });

afterEach(() => {
  vi.restoreAllMocks();
});

describe("POST /api/assistant", () => {
  it("keeps a weigh-in in range and drops one out of range, saying why", async () => {
    const { fake, ask } = await setup();
    fake(
      answer([
        { type: "weigh_in", kg: 55.4 },
        { type: "weigh_in", kg: 900 },
      ]),
    );
    const { status, body } = await ask("sáng nay cân 55,4");
    expect(status).toBe(200);
    expect(body.actions).toEqual([{ type: "weigh_in", kg: 55.4 }]);
    expect(body.reply).toContain("Cân nặng phải từ 30 đến 250 kg");
  });

  it("checks sleep, steps and a day mark against their endpoints' bounds", async () => {
    const { fake, ask } = await setup();
    fake(
      answer([
        { type: "sleep", bedTime: "23:45", wakeTime: "06:30" },
        { type: "sleep", bedTime: "23:45", wakeTime: "23:50" },
        { type: "steps", steps: 7500 },
        { type: "steps", steps: 7500.5 },
        { type: "day_flag", kind: "sick", day: TODAY },
        { type: "day_flag", kind: "travel", day: "2026-10-01" },
        { type: "day_flag", kind: "party", day: TODAY },
      ]),
    );
    const { body } = await ask("…");
    expect(body.actions).toEqual([
      { type: "sleep", bedTime: "23:45", wakeTime: "06:30" },
      { type: "steps", steps: 7500 },
      { type: "day_flag", kind: "sick", day: TODAY },
    ]);
    expect(body.reply).toContain("Giấc ngủ phải dài từ 30 phút đến 18 tiếng");
    expect(body.reply).toContain("Số bước phải từ 0 đến 100.000");
    expect(body.reply).toContain("Chỉ đánh dấu được hôm nay hoặc tối đa 6 ngày trước");
  });

  it('turns "ăn đủ ngủ đủ từ ngày X" into one mark over the days a mark can go on', async () => {
    const { fake, ask } = await setup();
    fake(
      answer([
        // From a week and more ago: cut to the 6 days before today; to null is up to yesterday,
        // as today is not over.
        { type: "day_mark", from: "2026-10-15", to: null, food: true, sleep: true },
        { type: "day_mark", from: "2026-10-26", to: "2026-10-27", food: false, sleep: true },
        { type: "day_mark", from: "2026-10-27", to: null, food: false, sleep: false },
        { type: "day_mark", from: "2026-10-01", to: "2026-10-10", food: true, sleep: false },
      ]),
    );
    const { body } = await ask("từ ngày 15 tôi ăn đủ ngủ đủ, tự điền giúp");
    expect(body.actions).toEqual([
      {
        type: "day_mark",
        days: ["2026-10-27", "2026-10-26", "2026-10-25", "2026-10-24", "2026-10-23", "2026-10-22"],
        food: true,
        sleep: true,
      },
      { type: "day_mark", days: ["2026-10-27", "2026-10-26"], food: false, sleep: true },
    ]);
    expect(body.reply).toContain("Chưa rõ là ăn đủ hay ngủ đủ.");
    expect(body.reply).toContain("Chỉ đánh dấu được hôm nay hoặc tối đa 6 ngày trước");
  });

  it("marks no day still being lived when told at 03:53, nor tonight's sleep, unless today is named", async () => {
    const { env, fake, ask } = await setup();
    // His own message, sent at 03:53: the 28th has only begun, the 27th is still his evening.
    env.clock.now = new Date("2026-10-28T03:53:00+07:00");
    fake(
      answer([
        { type: "day_mark", from: "2026-10-25", to: null, food: true, sleep: true },
        // Today named outright: still cut to the day being lived.
        { type: "day_mark", from: "2026-10-28", to: "2026-10-28", food: true, sleep: false },
      ]),
    );
    const { body } = await ask("Từ ngày 25 đến giờ tôi ăn đủ ngủ đủ, tự fill cho tôi đi");
    expect(body.actions).toEqual([
      { type: "day_mark", days: ["2026-10-26", "2026-10-25"], food: true, sleep: true },
    ]);
    expect(body.reply).toContain("Ngày đó chưa hết nên chưa đánh dấu được.");
    // In the afternoon, "hôm nay ăn đủ rồi" marks today.
    env.clock.now = new Date("2026-10-28T15:00:00+07:00");
    fake(
      answer([
        { type: "day_mark", from: "2026-10-28", to: "2026-10-28", food: true, sleep: false },
      ]),
    );
    const later = await ask("hôm nay ăn đủ rồi");
    expect(later.body.actions).toEqual([
      { type: "day_mark", days: ["2026-10-28"], food: true, sleep: false },
    ]);
  });

  it("keeps the measured sites in range and names the rest", async () => {
    const { fake, ask } = await setup();
    fake(
      answer([
        {
          type: "measure",
          entries: [
            { site: "waist", cm: 78 },
            { site: "arm", cm: 32 },
            { site: "nose", cm: 5 },
            { site: "calf", cm: 300 },
          ],
        },
        { type: "measure", entries: [{ site: "elbow", cm: 20 }] },
      ]),
    );
    const { body } = await ask("eo 78 bắp tay 32");
    expect(body.actions).toEqual([
      {
        type: "measure",
        entries: [
          { site: "waist", cm: 78 },
          { site: "arm", cm: 32 },
        ],
      },
    ]);
    expect(body.reply.match(/Forge chỉ đo các vòng/g)).toHaveLength(1);
    expect(body.reply).toContain("Bắp chân");
  });

  it("keeps a sport with no effort said (the card asks) and drops a future end or 0 minutes", async () => {
    const { fake, ask } = await setup();
    fake(
      answer([
        { type: "sport", kind: "football", durationMin: 90, effort: null, endedAt: null },
        { type: "sport", kind: "run", durationMin: 30, effort: 6, endedAt: "06:30" },
        { type: "sport", kind: "run", durationMin: 30, effort: 6, endedAt: "18:00" },
        { type: "sport", kind: "run", durationMin: 0, effort: 6, endedAt: null },
        { type: "sport", kind: "run", durationMin: 30, effort: 11, endedAt: null },
      ]),
    );
    const { body } = await ask("…");
    expect(body.actions).toEqual([
      { type: "sport", kind: "football", durationMin: 90, srpe: null, day: TODAY, endedAt: null },
      { type: "sport", kind: "run", durationMin: 30, srpe: 6, day: TODAY, endedAt: "06:30" },
    ]);
    expect(body.reply).toContain("không được ở tương lai");
  });

  it("puts a meal or a match on the day said, at most 6 days back, its time judged on that day", async () => {
    const { env, chat, fake, ask } = await setup();
    env.clock.now = new Date(`${TODAY}T08:00:00+07:00`);
    const yesterday = "2026-10-27";
    fake(
      answer([
        { type: "food", text: "bún bò", day: yesterday, at: "20:00" },
        // No day said: today, where 20:00 has not come yet.
        { type: "food", text: "bún bò", day: null, at: "20:00" },
        // Older than the 6 days the outbox and Bữa hôm nay go back, or no such day.
        { type: "food", text: "bún bò", day: "2026-10-21", at: "20:00" },
        { type: "food", text: "bún bò", day: "2026-02-30", at: "20:00" },
        {
          type: "sport",
          kind: "football",
          durationMin: 90,
          effort: 7,
          day: yesterday,
          endedAt: "21:00",
        },
        // A past day's match with no time ends that evening, never "now".
        { type: "sport", kind: "run", durationMin: 30, effort: 6, day: yesterday, endedAt: null },
        {
          type: "sport",
          kind: "run",
          durationMin: 30,
          effort: 6,
          day: "2026-11-02",
          endedAt: null,
        },
      ]),
      { items: [{ foodId: "bun-bo-hue", size: "M", quantity: 1 }], unknown: [] },
    );
    const { body } = await ask("tối qua ăn bún bò lúc 20h");
    const bun = foodById("bun-bo-hue")!;
    expect(body.actions).toEqual([
      {
        type: "food",
        text: "bún bò",
        day: yesterday,
        at: "20:00",
        guessed: false,
        lines: [
          {
            foodId: "bun-bo-hue",
            name: bun.nameVi,
            size: "M",
            quantity: 1,
            ...nutrientsFor(bun, "M", 1),
            estimate: !bun.verified,
          },
        ],
      },
      {
        type: "sport",
        kind: "football",
        durationMin: 90,
        srpe: 7,
        day: yesterday,
        endedAt: "21:00",
      },
      { type: "sport", kind: "run", durationMin: 30, srpe: 6, day: yesterday, endedAt: "19:00" },
    ]);
    expect(body.reply).toContain("Giờ ăn 20:00 chưa tới");
    expect(body.reply.match(/Chỉ ghi được hôm nay hoặc tối đa 6 ngày trước\./g)).toHaveLength(1);
    // The model is told a meal or a match may name its day, and what yesterday is.
    const system = (chat.mock.calls[0]![1] as ChatMessage[])[0]!.content as string;
    expect(system).toContain("day là ngày ăn dạng YYYY-MM-DD");
    expect(system).toContain("tối qua");
    expect(system).toContain(`(${TODAY}), lúc 08:00`);
    const schema = JSON.stringify(chat.mock.calls[0]![2]?.jsonSchema);
    expect(schema).toContain('"required":["type","text","day","at"]');
  });

  it("refuses a set without a session in progress and offers to start one", async () => {
    const { fake, ask } = await setup();
    fake(answer([{ type: "set", exerciseId: "bench-press", loadKg: 40, reps: 8, repsLeft: 2 }]));
    const { body } = await ask("bench 40 ký 8 lần còn 2");
    expect(body.actions).toEqual([{ type: "start_session" }]);
    expect(body.reply).toContain("Chưa có buổi đang tập");
  });

  it("keeps a set of an exercise in the session, and only of one", async () => {
    const { chat, fake, ask } = await setup();
    fake(
      answer([
        { type: "set", exerciseId: "bench-press", loadKg: 40, reps: 8, repsLeft: 2 },
        { type: "set", exerciseId: "squat", loadKg: 60, reps: 5, repsLeft: null },
        { type: "set", exerciseId: "bench-press", loadKg: 40, reps: 0, repsLeft: null },
        { type: "start_session" },
      ]),
    );
    const { body } = await ask("bench 40 ký 8 lần còn 2", SESSION);
    expect(body.actions).toEqual([
      { type: "set", exerciseId: "bench-press", loadKg: 40, reps: 8, rir: 2 },
    ]);
    expect(body.reply).toContain("Bài này không có trong buổi đang tập");
    // The model saw the session and its exercise ids.
    const system = (chat.mock.calls[0]![1] as ChatMessage[])[0]!.content as string;
    expect(system).toContain("bench-press | Đẩy ngực | 1/3 hiệp | 40 kg × 8–10 lần");
  });

  it("takes a plank's 60 s top, tells the model it is seconds, and turns 101 away (spec §4.7)", async () => {
    const { chat, fake, ask } = await setup();
    fake(
      answer([{ type: "set", exerciseId: "front-plank", loadKg: null, reps: 60, repsLeft: null }]),
    );
    const plank = (top: number): AssistantSession => ({
      exercises: [
        {
          exerciseId: "front-plank",
          nameVi: "Plank",
          done: 0,
          sets: 3,
          next: { loadKg: null, reps: [20, top] },
        },
      ],
    });
    const { status, body } = await ask("plank 60 giây", plank(60));
    expect(status).toBe(200);
    expect(body.actions).toEqual([
      { type: "set", exerciseId: "front-plank", loadKg: null, reps: 60, rir: null },
    ]);
    const system = (chat.mock.calls[0]![1] as ChatMessage[])[0]!.content as string;
    expect(system).toContain("front-plank | Plank | 0/3 hiệp | không tạ × 20–60 giây");
    // ponytail: the DB keeps reps at 100 at most, and so does the route.
    expect((await ask("plank", plank(100))).status).toBe(200);
    expect((await ask("plank", plank(101))).status).toBe(422);
  });

  it("reads reps left beyond the app's 5+ as 5+, never RIR 10", async () => {
    const { fake, ask } = await setup();
    fake(answer([{ type: "set", exerciseId: "bench-press", loadKg: 40, reps: 8, repsLeft: 10 }]));
    const { body } = await ask("bench 40 ký 8 lần còn 10", SESSION);
    expect(body.actions).toEqual([
      { type: "set", exerciseId: "bench-press", loadKg: 40, reps: 8, rir: 5 },
    ]);
  });

  it("takes grams for grams, not for the hour of a breakfast still to come", async () => {
    const { env, fake, ask } = await setup();
    env.clock.now = new Date(`${TODAY}T06:30:00+07:00`);
    const said = async (text: string) => {
      fake(answer([{ type: "food", text, at: "07:00" }]), {
        items: [{ foodId: "pho-bo", size: "M", quantity: 1 }],
        unknown: [],
      });
      return (await ask(text)).body;
    };
    for (const text of [
      "sáng nay ăn 50g yến mạch",
      "sáng nay ăn 50 g yến mạch",
      "sáng nay ăn 100g gà",
    ])
      expect((await said(text)).actions, text).toEqual([
        expect.objectContaining({ type: "food", day: TODAY, at: "06:30" }),
      ]);
    // An hour he did say, "g" or not, stays a time to come.
    for (const text of ["sáng nay 7g ăn phở", "sáng nay ăn phở lúc 7h", "sáng nay 7 giờ ăn phở"]) {
      const body = await said(text);
      expect(body.actions, text).toEqual([]);
      expect(body.reply, text).toContain("Giờ ăn 07:00 chưa tới");
    }
  });

  it("resolves food through the food parse, with the store's numbers, and drops a future meal", async () => {
    const { chat, fake, ask } = await setup();
    fake(
      answer([
        { type: "food", text: "phở bò", at: "07:00" },
        { type: "food", text: "cơm tấm", at: "12:00" },
      ]),
      { items: [{ foodId: "pho-bo", size: "M", quantity: 1 }], unknown: [] },
    );
    const { body } = await ask("ăn phở bò lúc 7h");
    const pho = foodById("pho-bo")!;
    expect(body.actions).toEqual([
      {
        type: "food",
        text: "phở bò",
        day: TODAY,
        at: "07:00",
        guessed: false,
        lines: [
          {
            foodId: "pho-bo",
            name: pho.nameVi,
            size: "M",
            quantity: 1,
            ...nutrientsFor(pho, "M", 1),
            estimate: !pho.verified,
          },
        ],
      },
    ]);
    expect(body.reply).toContain("Giờ ăn 12:00");
    // The food parse got the sentence part only (after the store shortlist in the same turn).
    const food = chat.mock.calls.find(([route]) => route === "food_text")!;
    const turn = (food[1] as ChatMessage[]).at(-1)!;
    expect(turn.role).toBe("user");
    expect(turn.content).toMatch(/<goc>phở bò<\/goc>$/);
  });

  it("logs an estimate as its portion times the quantity said, and leaves a flagged one off the card", async () => {
    const { fake, ask } = await setup();
    // 4·20 + 4·70 + 9·10 = 450; 4·60 + 4·156 + 9·70 = 1 494.
    const estimate = (name: string, kcal: number, quantity: number) => ({
      name,
      portion: "1 tô ~500 g",
      quantity,
      nhom: "nuoc",
      parts: [{ n: name, g: 500 }],
      grams: 500,
      kcal,
      ...(kcal === 450
        ? { proteinG: 20, fatG: 10, carbG: 70 }
        : { proteinG: 60, fatG: 70, carbG: 156 }),
      alcoholG: 0,
    });
    fake(answer([{ type: "food", text: "2 tô phở chua với phở sốt me", at: "07:00" }]), {
      items: [],
      // 3 kcal a gram against the store's phở at 1: flagged.
      unknown: [estimate("phở chua", 450, 2), estimate("phở sốt me", 1500, 1)],
    });
    const { body } = await ask("sáng ăn 2 tô phở chua với phở sốt me");
    expect(body.actions).toEqual([
      {
        type: "food",
        text: "2 tô phở chua với phở sốt me",
        day: TODAY,
        at: "07:00",
        guessed: false,
        lines: [
          {
            foodId: null,
            name: "Phở chua",
            size: null,
            quantity: 2,
            kcal: 900,
            proteinG: 40,
            fatG: 20,
            carbG: 140,
            estimate: true,
          },
        ],
      },
    ]);
    expect(body.reply).toContain(
      "Số AI ước tính cho “phở sốt me” có thể chưa đúng nên mình chưa ghi",
    );

    // Flagged alone: why, and not "no dish found".
    fake(answer([{ type: "food", text: "phở sốt me", at: "07:00" }]), {
      items: [],
      unknown: [estimate("phở sốt me", 1500, 1)],
    });
    const only = (await ask("sáng ăn phở sốt me", undefined, "en")).body;
    expect(only).toEqual({
      reply:
        "Couldn't log that: The AI's numbers for “phở sốt me” may be off, so they weren't logged. Log it with the + button to check them.",
      actions: [],
    });
  });

  it("marks food found by the plain search when the food parse's AI fails", async () => {
    const { chat, ask } = await setup();
    chat.mockImplementation(async (route) => {
      if (route === "food_text") throw new AiUnavailableError("down");
      return JSON.stringify({
        reply: "Ok",
        actions: [{ type: "food", text: "phở bò", at: "07:00" }],
      });
    });
    const { body } = await ask("ăn phở bò");
    expect(body.actions).toHaveLength(1);
    expect(body.actions[0]).toMatchObject({ type: "food", guessed: true });
  });

  it("answers the plain failure message, with no action, when the AI is down and the words say nothing plain", async () => {
    const { chat, ask } = await setup();
    chat.mockRejectedValue(new AiUnavailableError("9router answered 429"));
    expect((await ask("hôm nay tôi còn thiếu bao nhiêu đạm")).body).toEqual({
      reply: AI_FAILED,
      actions: [],
    });
  });

  it("reads a weight or the store's dishes itself when the AI is down, marked for checking", async () => {
    const { chat, ask } = await setup();
    chat.mockRejectedValue(new AiUnavailableError("9router answered 429"));
    const weight = (await ask("sáng nay cân 55,4 kg")).body;
    expect(weight.actions).toEqual([{ type: "weigh_in", kg: 55.4, guessed: true }]);
    expect(weight.reply).toMatch(/Kiểm tra lại/);
    const food = (await ask("trưa ăn phở bò với 1 đĩa cơm cháy mắm hành")).body;
    expect(food.actions).toHaveLength(1);
    expect(food.actions[0]).toMatchObject({
      type: "food",
      guessed: true,
      day: TODAY,
      at: "07:00",
      lines: [expect.objectContaining({ foodId: "pho-bo" })],
    });
    // Yesterday named is yesterday, at its meal's hour: never last night's dinner on today.
    const last = (await ask("tối qua ăn bún bò lúc 20h")).body;
    expect(last.actions).toEqual([
      expect.objectContaining({
        type: "food",
        guessed: true,
        day: "2026-10-27",
        at: "19:00",
        lines: [expect.objectContaining({ foodId: "bun-bo-hue" })],
      }),
    ]);
    // Out of range stays out, as with the AI, and is never read as a dish.
    const far = (await ask("cân 900")).body;
    expect(far.actions).toEqual([]);
    expect(far.reply).toMatch(/^Mình chưa ghi được: /);
    // A number of grams is a portion being weighed out, not the owner's weight.
    expect((await ask("cân 200g thịt bò")).body.actions).not.toContainEqual(
      expect.objectContaining({ type: "weigh_in" }),
    );
  });

  it("repairs a broken reply once, then gives up", async () => {
    const { chat, ask } = await setup();
    chat
      .mockResolvedValueOnce('{"reply": "Ok", "actions": [')
      .mockResolvedValueOnce(
        JSON.stringify({ reply: "Ok", actions: [{ type: "steps", steps: 8000 }] }),
      );
    expect((await ask("8000 bước")).body.actions).toEqual([{ type: "steps", steps: 8000 }]);
    expect(chat).toHaveBeenCalledTimes(2);
    expect((chat.mock.calls[1]![1] as ChatMessage[]).at(-1)!.content).not.toContain("English");

    chat.mockReset();
    chat.mockResolvedValue("Bạn cân 55 kg");
    expect((await ask("hôm nay thế nào")).body).toEqual({ reply: AI_FAILED, actions: [] });
    expect(chat).toHaveBeenCalledTimes(2);
  });

  it("asks again for a reply that uses a word the owner cannot read", async () => {
    const { chat, ask } = await setup();
    chat
      .mockResolvedValueOnce(JSON.stringify({ reply: "Hiệp này RIR 2.", actions: [] }))
      .mockResolvedValueOnce(JSON.stringify({ reply: "Hiệp này còn dư 2 lần.", actions: [] }));
    expect((await ask("hiệp vừa rồi sao")).body.reply).toBe("Hiệp này còn dư 2 lần.");
    expect(chat).toHaveBeenCalledTimes(2);
  });

  it("stops waiting when the turn runs out of time", async () => {
    const { env, u, chat } = await setup();
    chat.mockImplementation(() => new Promise<string>(() => {}));
    const { askAssistant } = await import("../src/ai/assistant.ts");
    const started = Date.now();
    const res = await askAssistant(
      env.deps,
      u.userId,
      [{ role: "user", text: "hôm nay thế nào" }],
      undefined,
      {
        budgetMs: 50,
      },
    );
    expect(res).toEqual({ reply: AI_FAILED, actions: [] });
    expect(Date.now() - started).toBeLessThan(2_000);
  });

  it("tells the model each taped site's standard and grade, as the Chuẩn số đo card shows them", async () => {
    const { u, chat, ask, fake } = await setup();
    const entries = (
      [
        ["chest", 82],
        ["waist", 73],
        ["shoulder", 97.3],
        ["arm", 31],
        ["forearm", 24],
        ["wrist", 15],
      ] as const
    ).map(([site, cm]) => ({ site, readings: [cm], confirm: true }));
    expect((await u.put("/api/profile", USER_A)).status).toBe(200);
    expect((await u.post("/api/measurements", { entries })).status).toBe(200);
    fake(answer([], "Ngực và vai của bạn đang dưới chuẩn."));
    await ask("ngực tôi có nhỏ không?");
    const system = (chat.mock.calls[0]![1] as ChatMessage[])[0]!.content as string;
    const line = system.split("\n").find((l) => l.includes("Chuẩn số đo trong app"));
    // Height 175 cm, wrist 15: by height and wrist for the upper body, half the height for the
    // waist. The forearm and the wrist itself have no standard, the lower body no ankle yet.
    expect(line).toContain("ngực 82 cm (chuẩn 88,2–94,4): dưới chuẩn");
    expect(line).toContain("eo 73 cm (chuẩn dưới 87,5): tốt");
    expect(line).toContain("vai 97,3 cm (chuẩn 104,5–110,1): dưới chuẩn");
    expect(line).toContain("bắp tay 31 cm (chuẩn 27,7–31,1): vừa");
    expect(line).not.toMatch(/cẳng tay|cổ tay|bắp chân/);
  });

  it("answers 403 when AI is off for the user, without calling it", async () => {
    const { env, u, chat, ask } = await setup();
    await env.db.update(users).set({ aiEnabled: false }).where(eq(users.id, u.userId));
    const { status, body } = await ask("cân 55");
    expect(status).toBe(403);
    expect(body).toMatchObject({ error: "ai_off" });
    expect(chat).not.toHaveBeenCalled();
  });

  it("refuses a chat that does not end with the user's turn", async () => {
    const { u } = await setup();
    const res = await u.post("/api/assistant", { messages: [{ role: "assistant", text: "Chào" }] });
    expect(res.status).toBe(422);
  });

  it("gives the AI today's numbers to answer from", async () => {
    const { env, u, chat, fake, ask } = await setup();
    expect((await u.put("/api/profile", USER_A)).status).toBe(200);
    // A full gym and a program, so there is a next session to describe.
    await u.put("/api/equipment", { equipmentIds: EQUIPMENT.map((q) => q.id) });
    expect((await u.post("/api/program", {})).status).toBeLessThan(300);
    const pho = foodById("pho-bo")!;
    const n = nutrientsFor(pho, "M", 1);
    const sync = await u.post("/api/sync", {
      ops: [
        {
          op: "food.log",
          id: crypto.randomUUID(),
          loggedAt: "2026-10-28T00:00:00.000Z",
          day: TODAY,
          foodId: "pho-bo",
          name: pho.nameVi,
          size: "M",
          quantity: 1,
          ...n,
        },
      ],
    });
    expect(sync.status).toBe(200);
    fake(answer([], "Bạn đã ăn phở bò."));
    const { body } = await ask("hôm nay tôi ăn gì rồi?");
    expect(body).toEqual({ reply: "Bạn đã ăn phở bò.", actions: [] });
    const system = (chat.mock.calls[0]![1] as ChatMessage[])[0]!.content as string;
    expect(system).toContain(`07:00 ${pho.nameVi} (M × 1) ${n.kcal} kcal`);
    expect(system).toMatch(/Còn lại so với chỉ tiêu: \d+ kcal/);
    expect(system).toContain("Buổi đang tập: không có.");
    // Who he is and where his body stands, so "bao nhiêu ký là đẹp?" has an answer.
    expect(system).toContain(
      "Hồ sơ: nam, 30 tuổi, cao 175 cm; mục tiêu giảm mỡ khoảng 0,5% cân nặng mỗi tuần; đã tập một thời gian; kế hoạch 4 buổi mỗi tuần, mỗi buổi 60 phút.",
    );
    expect(system).toMatch(/Chỉ số BMI hiện tại \d+,\d: /);
    expect(system).toContain(
      "Với chiều cao 175 cm, cân nặng trong mức bình thường là khoảng 56,7–70,4 kg.",
    );
    expect(system).toMatch(/Vòng eo chia chiều cao: 0,5 /);
    // And what the next session holds, for "buổi tập hôm nay có gì?".
    expect(system).toMatch(/Buổi tập tới: .+, khoảng \d+ phút: .+ \d hiệp × \d+–\d+ lần/);
    // Train or rest today: the same verdict Hôm nay shows (from /api/stats), never its own.
    const { habit } = (await (await u.get("/api/stats")).json()) as {
      habit: { expectedToday: boolean; trainedToday: boolean };
    };
    expect(system).toContain(
      habit.expectedToday ? "Hôm nay: nên tập để giữ nhịp tuần" : "Hôm nay: nghỉ cũng được",
    );
    expect(system).toContain("trả lời đúng theo dòng “Hôm nay:” trong Dữ liệu");
    expect(env.clock.now.toISOString()).toBe("2026-10-28T00:00:00.000Z");
  });
});

describe("POST /api/assistant in English", () => {
  /** Any Vietnamese letter with a mark: none may be left in Forge's own words. */
  const VIETNAMESE = /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;
  const systemOf = (chat: Awaited<ReturnType<typeof setup>>["chat"]) =>
    (chat.mock.calls[0]![1] as ChatMessage[])[0]!.content as string;

  it("tells the model to reply in English, and only when asked", async () => {
    const { chat, fake, ask } = await setup();
    fake(answer([], "You have had nothing yet today."));
    const { status, body } = await ask("what did I eat today?", undefined, "en");
    expect(status).toBe(200);
    expect(body).toEqual({ reply: "You have had nothing yet today.", actions: [] });
    expect(systemOf(chat)).toContain("Write `reply` in English only");
    chat.mockClear();
    await ask("hôm nay tôi ăn gì rồi?", undefined, "vi");
    expect(systemOf(chat)).not.toContain("English");
  });

  it("gives every reason an action is left out in English", async () => {
    const { fake, ask } = await setup();
    // Two turns of at most 8 proposals each, none usable.
    const batches = [
      [
        { type: "weigh_in", kg: 900 },
        { type: "sleep", bedTime: "23:45", wakeTime: "23:50" },
        { type: "sleep", bedTime: "11pm", wakeTime: "06:30" },
        { type: "steps", steps: 7500.5 },
        { type: "day_flag", kind: "party", day: TODAY },
        { type: "day_flag", kind: "travel", day: "2026-10-01" },
        { type: "day_flag", kind: "sick", day: "2026-10-32" },
        { type: "measure", entries: [{ site: "nose", cm: 5 }] },
      ],
      [
        { type: "measure", entries: [{ site: "calf", cm: 300 }] },
        { type: "sport", kind: "run", durationMin: 0, effort: 6, endedAt: null },
        { type: "sport", kind: "run", durationMin: 30, effort: 11, endedAt: null },
        { type: "food", text: "lasagna", day: "2026-10-01", at: "06:30" },
      ],
    ];
    let replies = "";
    for (const batch of batches) {
      fake(answer(batch, "Saved!"));
      const { body } = await ask("…", undefined, "en");
      expect(body.actions).toEqual([]);
      // Nothing usable: Forge's line replaces the model's "Saved!".
      expect(body.reply).toMatch(/^Couldn't log that: /);
      replies += `${body.reply}\n`;
    }
    for (const line of [
      "Weight must be 30–250 kg.",
      "Sleep must be between 30 minutes and 18 hours.",
      "Enter a time like 23:30.",
      "Steps must be 0–100,000.",
      "Choose Sick, Away or Off for another reason.",
      "You can mark today or up to 6 days back.",
      "That date isn't valid.",
      "Forge only measures: chest, waist, hips,",
      "Calf must be 20–80 cm, e.g. 37.",
      "A sport session needs a sport and 1–600 minutes.",
      "Effort must be 1–10.",
      "You can only log today or up to 6 days back.",
    ])
      expect(replies).toContain(line);
    expect(replies).not.toMatch(VIETNAMESE);

    fake(
      answer(
        [
          { type: "steps", steps: 8000 },
          { type: "sport", kind: "run", durationMin: 30, effort: 6, endedAt: "18:00" },
          { type: "set", exerciseId: "squat", loadKg: 60, reps: 5, repsLeft: null },
          { type: "set", exerciseId: "bench-press", loadKg: 40, reps: 0, repsLeft: null },
          { type: "food", text: "lasagna", at: "12:00" },
          { type: "food", text: "lasagna", at: "06:30" },
          { type: "food", text: "", at: "06:30" },
          { type: "nap", minutes: 20 },
        ],
        "",
      ),
    );
    const some = (await ask("…", SESSION, "en")).body;
    expect(some.actions).toEqual([{ type: "steps", steps: 8000 }]);
    // No words from the model: Forge's own, then what was left out.
    expect(some.reply).toMatch(/^Tap Apply to save\.\n\nNot logged: /);
    for (const line of [
      "A sport session can't end in the future.",
      "That exercise isn't in this workout.",
      "The set's weight or reps don't look right.",
      "Meal time 12:00 is in the future or isn't a valid time.",
      "Couldn't find a dish in “lasagna”. Log it with the + button.",
      "A meal has no dish name.",
      "One suggestion couldn't be read.",
    ])
      expect(some.reply).toContain(line);
    expect(some.reply).not.toMatch(VIETNAMESE);

    fake(answer([{ type: "set", exerciseId: "squat", loadKg: 60, reps: 5, repsLeft: null }], ""));
    const noSession = (await ask("squat 60 kg 5 reps", undefined, "en")).body;
    expect(noSession.actions).toEqual([{ type: "start_session" }]);
    expect(noSession.reply).toContain("There's no workout in progress, so sets can't be logged.");

    fake(answer([], ""));
    expect((await ask("hmm", undefined, "en")).body.reply).toBe(
      "I didn't quite get that. Could you say it another way?",
    );
  });

  it("answers in English without the AI too", async () => {
    const { chat, ask } = await setup();
    chat.mockRejectedValue(new AiUnavailableError("9router answered 429"));
    expect((await ask("how much protein is left today", undefined, "en")).body).toEqual({
      reply: "Couldn't reach the AI. Try again, or log it with the + button.",
      actions: [],
    });
    const weight = (await ask("weighed 55.4 kg this morning", undefined, "en")).body;
    expect(weight).toEqual({
      reply: "The AI is busy, so Forge read your message itself. Check it before you tap Apply.",
      actions: [{ type: "weigh_in", kg: 55.4, guessed: true }],
    });
    expect((await ask("cân 900", undefined, "en")).body.reply).toBe(
      "Couldn't log that: Weight must be 30–250 kg.",
    );
    // "Can" is the English verb and "100 g" a portion: neither is a weigh-in.
    expect((await ask("Can 100 g rice fit today?", undefined, "en")).body).toEqual({
      reply: "Couldn't reach the AI. Try again, or log it with the + button.",
      actions: [],
    });
    for (const text of [
      "How many calories can 100 g rice have",
      "weighed 150 g chicken",
      "scan 60 kg",
    ])
      expect((await ask(text, undefined, "en")).body.actions).not.toContainEqual(
        expect.objectContaining({ type: "weigh_in" }),
      );
  });

  it("asks for English again when it repairs a reply", async () => {
    const { chat, ask } = await setup();
    chat
      .mockResolvedValueOnce("Sure, 8,000 steps.")
      .mockResolvedValueOnce(
        JSON.stringify({ reply: "Tap Apply to save.", actions: [{ type: "steps", steps: 8000 }] }),
      );
    const { body } = await ask("averaged 8000 steps a day last week", undefined, "en");
    expect(body).toEqual({
      reply: "Tap Apply to save.",
      actions: [{ type: "steps", steps: 8000 }],
    });
    expect(chat).toHaveBeenCalledTimes(2);
    const turn = (chat.mock.calls[1]![1] as ChatMessage[]).at(-1)!;
    expect(turn.role).toBe("user");
    expect(turn.content).toContain("Write `reply` in English.");
  });

  it("refuses a language it does not speak", async () => {
    const { chat, ask } = await setup();
    expect((await ask("bonjour", undefined, "fr")).status).toBe(422);
    expect(chat).not.toHaveBeenCalled();
  });
});

describe("verdictVi", () => {
  const v = {
    kind: "not_losing" as const,
    weightChange: -1.0,
    expectedChange: -2.3,
    waistChange: null,
    sitesUp: [],
    liftsUp: [],
    liftsDown: [],
  };

  it("never tells the AI a slow cut or a slow gain has not moved", () => {
    // Down 1 kg against 2,3 expected (cutter-woman W8): the weight did go down.
    expect(verdictVi(v)).not.toMatch(/chưa xuống/);
    expect(verdictVi(v)).toContain("cân có giảm");
    expect(verdictVi({ ...v, weightChange: 0.1 })).toMatch(/chưa xuống/);
    const gain = { ...v, kind: "not_gaining" as const, expectedChange: 2.3 };
    expect(verdictVi({ ...gain, weightChange: 1.0 })).not.toMatch(/chưa lên/);
    expect(verdictVi({ ...gain, weightChange: -0.2 })).toMatch(/chưa lên/);
  });
});

describe("POST /api/assistant, sentences that must not log what they seem to", () => {
  const down = async () => {
    const s = await setup();
    s.chat.mockRejectedValue(new AiUnavailableError("9router answered 429"));
    return s;
  };

  it("without AI, keeps a weight said of another day off today's weigh-in", async () => {
    const { ask } = await down();
    for (const text of [
      "hôm qua tôi cân 63",
      "hôm qua cân 63 kg",
      "ghi cân 56 cho ngày mai",
      "tuần trước cân 64",
      "sáng qua cân nặng 63,2",
      "hom qua can 63",
    ])
      expect((await ask(text)).body, text).toEqual({
        reply: "Forge chỉ ghi cân nặng của hôm nay, nên số này mình chưa ghi.",
        actions: [],
      });
    expect((await ask("weighed 63 kg yesterday", undefined, "en")).body).toEqual({
      reply: "Forge only logs today's weight, so this number wasn't logged.",
      actions: [],
    });
    // Today's words are today's.
    for (const text of ["sáng nay cân 62,4", "hôm nay cân 62,4", "cân 62,4"])
      expect((await ask(text)).body.actions, text).toEqual([
        { type: "weigh_in", kg: 62.4, guessed: true },
      ]);
    // Food reads the same words as a day it can log.
    expect((await ask("tối qua ăn 1 bát phở bò")).body.actions[0]).toMatchObject({
      type: "food",
      day: "2026-10-27",
      at: "19:00",
    });
  });

  it("without AI, reads no weigh-in from another person's weight, a price or pounds", async () => {
    const { ask } = await down();
    for (const text of [
      "con tôi cân 35 kg",
      "anh tôi cân 63",
      "vợ tôi cân nặng 48",
      "vợ cân 48",
      "bé nhà mình cân 30",
      "mua cái cân 200 nghìn",
      "mua cái cân 200",
      "cái cân này 200",
      "cân 200 nghìn",
      "cân 200k",
      "cân 150 đồng",
      "mai cân 56",
    ])
      expect((await ask(text)).body.actions, text).not.toContainEqual(
        expect.objectContaining({ type: "weigh_in" }),
      );
    for (const text of [
      "I weigh 134 lbs this morning",
      "my weight is 134 pounds",
      "weighed 134 lb this morning",
      "my son weighs 35 kg",
      "she weighs 50 kg",
    ])
      expect((await ask(text, undefined, "en")).body.actions, text).toEqual([]);
    // Words like those that are his own weight still read: "mà", "còn", and "em"/"anh" for "I".
    for (const [text, kg] of [
      ["sao mà tôi cân 63", 63],
      ["còn mình cân 55", 55],
      ["em cân 52", 52],
      ["anh cân 70", 70],
      ["cân 63 kg", 63],
      ["cân 63 ký", 63],
    ] as const)
      expect((await ask(text)).body.actions, text).toEqual([
        { type: "weigh_in", kg, guessed: true },
      ]);
  });

  it("says when a dish is logged at the cap, whichever way it was read", async () => {
    const { chat, fake, ask } = await setup();
    const reply = "Tôi sẽ ghi 40 tô phở cho hôm nay. Bấm Áp dụng để lưu.";
    fake(answer([{ type: "food", text: "40 tô phở", day: null, at: "07:00" }], reply), {
      items: [{ foodId: "pho-bo", size: "M", quantity: 40 }],
      unknown: [],
    });
    const ai = (await ask("sáng ăn 40 tô phở")).body;
    expect(ai.actions[0]).toMatchObject({ lines: [{ foodId: "pho-bo", quantity: 10 }] });
    expect(ai.reply).toContain(
      "Phần chưa ghi được: Mỗi món tối đa 10 phần: Phở bò ghi 10 thay vì 40, phần còn lại ghi thêm bằng nút +.",
    );

    // The same dish twice, each under the cap.
    fake(answer([{ type: "food", text: "trứng", day: null, at: "07:00" }]), {
      items: [
        { foodId: "pho-bo", size: "M", quantity: 8 },
        { foodId: "pho-bo", size: "M", quantity: 7.5 },
      ],
      unknown: [],
    });
    expect((await ask("8 tô phở, thêm 7,5 tô phở")).body.reply).toContain("thay vì 15,5");

    // Nothing to say at the cap or under it.
    fake(answer([{ type: "food", text: "phở", day: null, at: "07:00" }], "Bấm Áp dụng."), {
      items: [{ foodId: "pho-bo", size: "M", quantity: 10 }],
      unknown: [],
    });
    expect((await ask("10 tô phở")).body.reply).toBe("Bấm Áp dụng.");

    // Without AI, and in English.
    chat.mockReset();
    chat.mockRejectedValue(new AiUnavailableError("down"));
    const search = (await ask("40 tô phở bò")).body;
    expect(search.actions[0]).toMatchObject({ lines: [{ foodId: "pho-bo", quantity: 10 }] });
    expect(search.reply).toContain("Phở bò ghi 10 thay vì 40");
    expect((await ask("40 tô phở bò", undefined, "en")).body.reply).toContain(
      "Each dish is capped at 10 servings: Phở bò is logged as 10, not 40.",
    );
  });

  it("gives the chat room for the model's real latency, and no repair it cannot finish", async () => {
    const { env, u, chat, ask } = await setup();
    chat.mockResolvedValue(JSON.stringify({ reply: "Ok", actions: [] }));
    await ask("hôm nay thế nào");
    // Measured: half the calls on this prompt take over 9 s, many over 10.
    expect(chat.mock.calls[0]![2]?.timeoutMs).toBeGreaterThan(15_000);

    // A broken first answer with too little left: straight to the fallback, not a doomed call.
    chat.mockReset();
    chat.mockResolvedValue("Bạn cân 55 kg");
    const { askAssistant } = await import("../src/ai/assistant.ts");
    const short = await askAssistant(
      env.deps,
      u.userId,
      [{ role: "user", text: "hôm nay thế nào" }],
      undefined,
      { budgetMs: ASSISTANT.minRepairMs - 1_000 },
    );
    expect(short).toEqual({ reply: AI_FAILED, actions: [] });
    expect(chat).toHaveBeenCalledTimes(1);
  });

  it("dates a match that ran past midnight by the evening it was named by", async () => {
    const { env, fake, ask } = await setup();
    env.clock.now = new Date("2026-11-04T09:00:00+07:00");
    const sport = (day: string | null, endedAt: string, durationMin: number) => ({
      type: "sport",
      kind: "football",
      durationMin,
      effort: 7,
      day,
      endedAt,
    });
    const ok = (day: string, endedAt: string, durationMin: number) => ({
      type: "sport",
      kind: "football",
      durationMin,
      srpe: 7,
      day,
      endedAt,
    });
    fake(
      answer([
        // "tối qua ... xong lúc 0h30": over at 00:30 today, so it started yesterday at 23:00.
        sport("2026-11-03", "00:30", 90),
        // Two nights ago, the same.
        sport("2026-11-02", "00:30", 90),
        // Ended and started on the day named: an early run, not a late match.
        sport("2026-11-03", "03:30", 30),
        // Today's, already over.
        sport(null, "00:30", 90),
      ]),
    );
    expect((await ask("tối qua đá bóng 90 phút, xong lúc 0h30")).body.actions).toEqual([
      ok("2026-11-04", "00:30", 90),
      ok("2026-11-03", "00:30", 90),
      ok("2026-11-03", "03:30", 30),
      ok("2026-11-04", "00:30", 90),
    ]);
    // Said at 00:10, that end has not come yet.
    env.clock.now = new Date("2026-11-04T00:10:00+07:00");
    fake(answer([sport("2026-11-03", "00:30", 90)], "Ok"));
    expect((await ask("tối qua đá bóng")).body.actions).toEqual([]);
  });

  it("reads an hour said with no day as just past, or the part of the day already begun", async () => {
    const { env, fake, ask } = await setup();
    const at = (hhmm: string) => {
      env.clock.now = new Date(`2026-11-04T${hhmm}:00+07:00`);
    };
    const pho = { items: [{ foodId: "pho-bo", size: "M", quantity: 1 }], unknown: [] };
    const food = (day: string | null, hour: string) => ({
      type: "food",
      text: "phở bò",
      day,
      at: hour,
    });
    const logged = async (day: string | null, hour: string) => {
      fake(answer([food(day, hour)], "Ok"), pho);
      return (await ask("…")).body;
    };
    // 00:30: last night's 23:30, not one still to come.
    at("00:30");
    expect((await logged(null, "23:30")).actions[0]).toMatchObject({
      day: "2026-11-03",
      at: "23:30",
    });
    // Breakfast before the 07:00 the rules give "sáng": now.
    at("06:30");
    expect((await logged(null, "07:00")).actions[0]).toMatchObject({
      day: "2026-11-04",
      at: "06:30",
    });
    at("14:30");
    expect((await logged(null, "16:00")).actions[0]).toMatchObject({ at: "14:30" });
    // A dinner still ahead is a plan, whatever the hour: never logged as eaten now.
    at("14:00");
    const plan = await logged(null, "19:00");
    expect(plan.actions).toEqual([]);
    expect(plan.reply).toContain("Giờ ăn 19:00 chưa tới");
    // A clock hour he said himself is meant: a plan, even with its part of the day begun.
    at("17:30");
    fake(answer([food(null, "19:00")], "Ok"), pho);
    expect((await ask("tối nay 7h ăn phở")).body.actions).toEqual([]);
    fake(answer([food(null, "19:00")], "Ok"), pho);
    expect((await ask("tối nay ăn phở lúc 19:00")).body.actions).toEqual([]);
    fake(answer([food(null, "19:00")], "Ok"), pho);
    expect((await ask("tối nay ăn 2 hộp phở")).body.actions[0]).toMatchObject({ at: "17:30" });
    // An hour that is no meal word's, and a day named, stay refused.
    at("08:00");
    expect((await logged(null, "20:00")).actions).toEqual([]);
    at("06:30");
    expect((await logged("2026-11-04", "07:00")).actions).toEqual([]);
    expect((await logged(null, "10:30")).actions).toEqual([]);

    // A match: only the hour just past. It is not logged as over before it is.
    at("00:30");
    const sport = { type: "sport", kind: "football", durationMin: 60, effort: 6, day: null };
    fake(answer([{ ...sport, endedAt: "23:00" }], "Ok"));
    expect((await ask("…")).body.actions[0]).toMatchObject({ day: "2026-11-03", endedAt: "23:00" });
    at("14:30");
    fake(answer([{ ...sport, endedAt: "16:00" }], "Ok"));
    const later = (await ask("chiều nay đá bóng 60 phút")).body;
    expect(later.actions).toEqual([]);
    expect(later.reply).toContain("không được ở tương lai");
  });

  it("tells the model a part of the day is an hour for a match today too, and a day's steps are no average", async () => {
    const { chat, fake, ask } = await setup();
    fake(answer([], "Ok"));
    await ask("chiều nay đá bóng 90 phút");
    const system = (chat.mock.calls[0]![1] as ChatMessage[])[0]!.content as string;
    const sport = system.split("\n").find((l) => l.startsWith("- sport:"))!;
    expect(sport).toContain("chỉ nói buổi thì sáng 07:00, trưa 12:00, chiều 16:00, tối 19:00");
    expect(sport).not.toContain("ngày trước hôm nay");
    expect(system.split("\n").find((l) => l.startsWith("- steps:"))).toContain(
      "hỏi lại trung bình 7 ngày qua",
    );
  });
});

describe("POST /api/assistant, what the model is told about him", () => {
  const CLEAR = {
    age: 30,
    exercisesRegularly: true,
    knownDisease: false,
    symptoms: false,
    pregnantOrBreastfeeding: false,
    insulinOrSulfonylurea: false,
    kidneyDisease: false,
  };
  const systemFor = async (answers: Partial<typeof CLEAR>) => {
    const { u, chat, fake, ask } = await setup();
    const screening = { answers: { ...CLEAR, ...answers }, attestedClearance: false };
    expect((await u.post("/api/screening", screening)).status).toBeLessThan(300);
    const profile = { ...USER_A, sex: "female", weightKg: 62, heightCm: 158, waistCm: 80 };
    expect((await u.put("/api/profile", profile)).status).toBe(200);
    fake(answer([], "Ok"));
    await ask("Hôm nay còn thiếu bao nhiêu đạm?");
    return (chat.mock.calls[0]![1] as ChatMessage[])[0]!.content as string;
  };

  it("gives a protein limit from the health answers as a ceiling, never a goal to reach", async () => {
    const system = await systemFor({ kidneyDisease: true });
    expect(system).toMatch(/Chỉ tiêu ăn hôm nay: \d+ kcal, đạm tối đa 50 g/);
    expect(system).toMatch(
      /Còn lại so với chỉ tiêu: \d+ kcal, còn tối đa 50 g đạm, không cần ăn cho đủ/,
    );
    // Nothing of the condition itself goes to the provider.
    expect(system).not.toMatch(/thận/);
    const plain = await systemFor({});
    expect(plain).not.toMatch(/đạm tối đa \d|còn tối đa/);
  });

  it("gives no calorie target while the health answers hold it, and no rate of loss", async () => {
    const system = await systemFor({ pregnantOrBreastfeeding: true });
    // NASEM 2023: need rises above maintenance, so no kcal figure goes as a target or a limit.
    expect(system).toContain("Chỉ tiêu ăn hôm nay: không đặt chỉ tiêu calo, đạm");
    expect(system).toContain("Theo câu trả lời sức khỏe, Forge không đặt chỉ tiêu calo");
    expect(system).toContain(
      "mục tiêu giảm mỡ, không đặt chỉ tiêu calo theo câu trả lời sức khỏe;",
    );
    expect(system).not.toMatch(
      /Chỉ tiêu ăn hôm nay: \d|Còn lại so với chỉ tiêu: -?\d+ kcal|chỉ tiêu \d/,
    );
    expect(system).not.toMatch(/mức ăn đủ giữ cân|chưa cắt calo/);
    expect(system).not.toMatch(/cân nặng mỗi tuần/);
    expect(system).not.toMatch(/mang thai|cho con bú/);
    const plain = await systemFor({});
    expect(plain).toMatch(/mục tiêu giảm mỡ khoảng [\d,]+% cân nặng mỗi tuần/);
    expect(plain).not.toContain("Chỉ tiêu ăn hôm nay: không đặt chỉ tiêu calo");
  });

  it("says today's session is done, and the next one is not today's", async () => {
    const { env, u, chat, fake, ask } = await setup();
    await u.put("/api/profile", USER_A);
    await u.put("/api/equipment", { equipmentIds: EQUIPMENT.map((q) => q.id) });
    expect((await u.post("/api/program", {})).status).toBeLessThan(300);
    const system = async () => {
      chat.mockClear();
      fake(answer([], "Ok"));
      await ask("Buổi tập hôm nay có gì?");
      return (chat.mock.calls[0]![1] as ChatMessage[])[0]!.content as string;
    };
    expect(await system()).toMatch(/Buổi tập tới: /);
    expect(await system()).not.toContain("Buổi đã tập hôm nay");

    type Next = {
      slotKey: string;
      plan: { templateKey: string; nameVi: string };
    };
    const next = (await (await u.get("/api/sessions/next")).json()) as Next;
    const id = crypto.randomUUID();
    env.clock.now = new Date("2026-10-28T02:00:00.000Z");
    const sync = await u.post("/api/sync", {
      ops: [
        {
          op: "session.start",
          id,
          slotKey: next.slotKey,
          templateKey: next.plan.templateKey,
          plan: next.plan,
          startedAt: "2026-10-28T00:00:00.000Z",
        },
        {
          op: "session.finish",
          id,
          finishedAt: "2026-10-28T00:50:00.000Z",
          srpe: 7,
          feeling: "ok",
          jointPain: false,
        },
      ],
    });
    expect(((await sync.json()) as { rejected: unknown[] }).rejected).toEqual([]);
    const after = await system();
    expect(after).toContain(
      `Buổi đã tập hôm nay: ${next.plan.nameVi} (đã xong lúc 07:50). Hôm nay nghỉ, không mời tập thêm buổi nữa.`,
    );
    expect(after).toMatch(/Buổi tập sau, không phải hôm nay: /);
    expect(after).not.toMatch(/Buổi tập tới: /);

    // The next day it is the next session again.
    env.clock.now = new Date("2026-10-29T02:00:00.000Z");
    const tomorrow = await system();
    expect(tomorrow).toMatch(/Buổi tập tới: /);
    expect(tomorrow).not.toContain("Buổi đã tập hôm nay");
  });

  it("asks for an answer in words only while Ẩn số is on", async () => {
    const { u, chat, fake } = await setup();
    fake(answer([], "Ok"));
    const send = async (extra: object) => {
      chat.mockClear();
      const body = { messages: [{ role: "user", text: "BMI tôi bao nhiêu?" }], ...extra };
      expect((await u.post("/api/assistant", body)).status).toBe(200);
      return (chat.mock.calls[0]![1] as ChatMessage[])[0]!.content as string;
    };
    expect(await send({ hidden: true })).toContain("ẨN SỐ:");
    expect(await send({})).not.toContain("ẨN SỐ:");
    expect((await u.post("/api/assistant", { messages: [], hidden: "x" })).status).toBe(422);
  });
});
