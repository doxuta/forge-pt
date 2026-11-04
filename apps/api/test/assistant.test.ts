import { EQUIPMENT } from "@forge/content";
import { foodById } from "@forge/content/foods";
import { users } from "@forge/db";
import { type AssistantReply, type AssistantSession, nutrientsFor } from "@forge/engine";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AI_FAILED, verdictVi } from "../src/ai/assistant.ts";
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
    // The food parse got the sentence part only.
    const food = chat.mock.calls.find(([route]) => route === "food_text")!;
    expect((food[1] as ChatMessage[]).at(-1)).toEqual({ role: "user", content: "phở bò" });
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
    expect(weight.actions).toEqual([{ type: "weigh_in", kg: 55.4 }]);
    expect(weight.reply).toMatch(/Kiểm tra lại/);
    const food = (await ask("trưa ăn phở bò với 1 đĩa cơm cháy chà bông")).body;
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
      "Với chiều cao 175 cm, cân nặng trong mức bình thường là khoảng 56,7–70,1 kg.",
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
        { type: "food", text: "pizza", day: "2026-10-01", at: "06:30" },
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
          { type: "food", text: "pizza", at: "12:00" },
          { type: "food", text: "pizza", at: "06:30" },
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
      "Couldn't find a dish in “pizza”. Log it with the + button.",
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
      actions: [{ type: "weigh_in", kg: 55.4 }],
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
    const { body } = await ask("8000 steps today", undefined, "en");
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
