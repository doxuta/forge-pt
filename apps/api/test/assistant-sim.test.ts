import { bodyMeasurements, weighIns } from "@forge/db";
import type {
  AssistantAction,
  AssistantReply,
  FoodToday,
  SyncResult,
  TodayTargets,
} from "@forge/engine";
import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ChatMessage } from "../src/ai/gateway.ts";
import type { BodyView } from "../src/routes/body.ts";
import type { Stats } from "../src/routes/progress.ts";
import { USER_A } from "./part2-fixtures.ts";
import { authed, setupApp } from "./utils.ts";

/**
 * A day of "Hỏi Forge" the owner's way: each sentence goes to POST /api/assistant with a fake AI
 * answering realistic JSON, every proposed action is applied through the same endpoint or op the
 * web's card uses, and the day's data must then match what was said. A bad answer (900 kg, a site
 * Forge does not measure) must never reach the database.
 */

const DAY = "2026-11-02";
const at = (hhmm: string) => new Date(`${DAY}T${hhmm}:00+07:00`);

/** The model's JSON: its own field names (effort, repsLeft), checked by the server. */
type AiJson = { reply: string; actions: unknown[] };

type Turn = {
  /** The clock when the sentence is sent. */
  time: string;
  text: string;
  /** What the fake model answers; a function reads the messages it got. */
  ai: AiJson | ((messages: ChatMessage[]) => AiJson);
  /** The food parse's answer, for a turn with food. */
  food?: unknown;
};

const TURNS: Turn[] = [
  {
    time: "07:05",
    text: "sáng nay cân 55,4",
    ai: {
      reply: "Cân nặng sáng nay 55,4 kg. Bấm Áp dụng để lưu.",
      actions: [{ type: "weigh_in", kg: 55.4 }],
    },
  },
  {
    time: "07:40",
    text: "ăn phở bò lúc 7h",
    ai: {
      reply: "Phở bò lúc 07:00.",
      actions: [{ type: "food", text: "phở bò", at: "07:00" }],
    },
    food: { items: [{ foodId: "pho-bo", size: "M", quantity: 1 }], unknown: [] },
  },
  {
    time: "07:45",
    text: "ngủ từ 11h45 tới 6h30",
    ai: {
      reply: "Đêm qua ngủ 6 giờ 45 phút.",
      actions: [{ type: "sleep", bedTime: "23:45", wakeTime: "06:30" }],
    },
  },
  {
    time: "07:50",
    text: "eo 78 bắp tay 32",
    ai: {
      reply: "Eo 78 cm, bắp tay 32 cm.",
      actions: [
        {
          type: "measure",
          entries: [
            { site: "waist", cm: 78 },
            { site: "arm", cm: 32 },
          ],
        },
      ],
    },
  },
  {
    // Last night's dinner, told the next morning: it goes on last night.
    time: "08:00",
    text: "tối qua ăn bún bò lúc 20h",
    ai: {
      reply: "Bún bò Huế tối qua lúc 20:00.",
      actions: [{ type: "food", text: "bún bò", day: "2026-11-01", at: "20:00" }],
    },
    food: { items: [{ foodId: "bun-bo-hue", size: "M", quantity: 1 }], unknown: [] },
  },
  {
    time: "17:40",
    text: "chiều đá banh 90 phút",
    ai: {
      reply: "Đá bóng 90 phút, xong lúc 17:30. Buổi này nặng cỡ nào?",
      actions: [
        { type: "sport", kind: "football", durationMin: 90, effort: null, endedAt: "17:30" },
      ],
    },
  },
  {
    time: "18:00",
    text: "hôm nay tôi ăn gì rồi",
    // Reads the line the server gave it, as a model would.
    ai: (messages) => {
      const system = messages[0]!.content as string;
      const line = system.split("\n").find((l) => l.startsWith("Đã ăn hôm nay:")) ?? "";
      return { reply: line.replace("Đã ăn hôm nay:", "Bạn đã ăn:"), actions: [] };
    },
  },
  {
    time: "18:05",
    text: "cân 900 ký, đo mũi 5",
    ai: {
      reply: "Đã ghi.",
      actions: [
        { type: "weigh_in", kg: 900 },
        { type: "measure", entries: [{ site: "nose", cm: 5 }] },
      ],
    },
  },
];

afterEach(() => {
  vi.restoreAllMocks();
});

describe("a day of chat with Forge", () => {
  // Eight turns through PGlite: a busy Mac needs more than the 20 s default, as food-sim does.
  it("logs what was said through the real endpoints, and nothing invalid", {
    timeout: 60_000,
  }, async () => {
    const env = await setupApp(at("06:50"));
    const u = await authed(env.app, env.db, env.clock);
    expect((await u.put("/api/profile", { ...USER_A, weightKg: 55.5, waistCm: 79 })).status).toBe(
      200,
    );
    const chat = vi.spyOn(env.deps.ai, "chat");

    const replies: AssistantReply[] = [];
    /** What the card's Áp dụng does for each action (srpe as the owner picks it on the card). */
    async function apply(a: AssistantAction) {
      const now = env.clock.now;
      const ok = (res: Response) => expect(res.status, a.type).toBe(200);
      switch (a.type) {
        case "weigh_in":
          return ok(await u.post("/api/weigh-ins", { kg: a.kg }));
        case "sleep":
          return ok(await u.post("/api/sleep", { bedTime: a.bedTime, wakeTime: a.wakeTime }));
        case "steps":
          return ok(await u.post("/api/steps", { steps: a.steps }));
        case "measure":
          return ok(
            await u.post("/api/measurements", {
              entries: a.entries.map((e) => ({ site: e.site, readings: [e.cm] })),
            }),
          );
        case "day_flag":
          return ok(await u.put("/api/day-flag", { kind: a.kind, day: a.day }));
        case "food": {
          // On the card's day, as the web does: never the day it is tapped.
          const loggedAt = new Date(`${a.day}T${a.at}:00+07:00`).toISOString();
          const ops = a.lines.map((l) => ({
            op: "food.log",
            id: crypto.randomUUID(),
            loggedAt,
            day: a.day,
            ...l,
          }));
          const res = (await (await u.post("/api/sync", { ops })).json()) as SyncResult;
          return expect(res.rejected).toEqual([]);
        }
        case "sport": {
          const end = a.endedAt ? new Date(`${a.day}T${a.endedAt}:00+07:00`) : now;
          const op = {
            op: "sport.log",
            id: crypto.randomUUID(),
            kind: a.kind,
            startedAt: new Date(end.getTime() - a.durationMin * 60_000).toISOString(),
            durationMin: a.durationMin,
            srpe: a.srpe ?? 7,
            outdoor: true,
          };
          const res = (await (await u.post("/api/sync", { ops: [op] })).json()) as SyncResult;
          return expect(res.rejected).toEqual([]);
        }
        default:
          throw new Error(`unexpected ${a.type}`);
      }
    }

    for (const turn of TURNS) {
      env.clock.now = at(turn.time);
      chat.mockImplementation(async (route, messages) => {
        if (route === "food_text") return JSON.stringify(turn.food ?? { items: [], unknown: [] });
        return JSON.stringify(typeof turn.ai === "function" ? turn.ai(messages) : turn.ai);
      });
      const res = await u.post("/api/assistant", { messages: [{ role: "user", text: turn.text }] });
      expect(res.status, turn.text).toBe(200);
      const body = (await res.json()) as AssistantReply;
      replies.push(body);
      for (const a of body.actions) await apply(a);
    }

    // Each sentence gave the actions said, and the bad one none.
    expect(replies.map((r) => r.actions.map((a) => a.type))).toEqual([
      ["weigh_in"],
      ["food"],
      ["sleep"],
      ["measure"],
      ["food"],
      ["sport"],
      [],
      [],
    ]);
    expect(replies[4]!.actions[0]).toMatchObject({ day: "2026-11-01", at: "20:00" });
    const sport = replies[5]!.actions[0];
    expect(sport).toEqual({
      type: "sport",
      kind: "football",
      durationMin: 90,
      srpe: null,
      day: DAY,
      endedAt: "17:30",
    });
    // The question was answered from the day's own food line: last night's is not today's.
    expect(replies[6]!.reply).toMatch(/^Bạn đã ăn: 07:00 Phở bò[^;]*\.$/);
    // The model said "Đã ghi."; with nothing usable the reply says so instead.
    expect(replies[7]!.reply).toMatch(/^Mình chưa ghi được: Cân nặng phải từ 30 đến 250 kg/);
    expect(replies[7]!.reply).toContain("Forge chỉ đo các vòng:");
    expect(replies[7]!.reply).not.toContain("Đã ghi");

    // The day as the screens read it.
    const targets = (await (await u.get("/api/targets/today")).json()) as TodayTargets;
    expect(targets.weighIn).toEqual({ day: DAY, kg: 55.4, status: "ok" });
    expect(targets.sleepMinutes).toBe(405);
    expect(targets.sportKcal).toBeGreaterThan(0);
    const food = (await (await u.get("/api/food/today")).json()) as FoodToday;
    expect(food.items.map((i) => [i.foodId, i.size, i.quantity, i.loggedAt])).toEqual([
      ["pho-bo", "M", 1, at("07:00").toISOString()],
    ]);
    const lastNight = (await (await u.get("/api/food/day?day=2026-11-01")).json()) as FoodToday;
    expect(lastNight.items.map((i) => [i.foodId, i.loggedAt])).toEqual([
      ["bun-bo-hue", new Date("2026-11-01T20:00:00+07:00").toISOString()],
    ]);
    const body = (await (await u.get("/api/body")).json()) as BodyView;
    expect(body.series.waist.at(-1)).toEqual({ day: DAY, cm: 78 });
    expect(body.series.arm).toEqual([{ day: DAY, cm: 32 }]);
    const stats = (await (await u.get("/api/stats")).json()) as Stats;
    expect(stats.days.find((d) => d.day === DAY)?.minutes).toBe(90);

    // Nothing invalid reached the database.
    const weights = await env.db.select().from(weighIns).where(eq(weighIns.userId, u.userId));
    expect(weights.map((w) => w.kg)).toEqual([55.4]);
    const girths = await env.db
      .select({ site: bodyMeasurements.site })
      .from(bodyMeasurements)
      .where(eq(bodyMeasurements.userId, u.userId));
    expect(girths.map((g) => g.site)).toEqual(["arm"]);
  });
});
