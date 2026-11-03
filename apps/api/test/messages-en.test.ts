import { users } from "@forge/db";
import { eq } from "drizzle-orm";
import { expect, it } from "vitest";
// The web's English catalog for API messages: the app translates only exact strings.
import EN from "../../web/src/i18n/en/api.ts";
import { INBODY_MESSAGES } from "../src/routes/inbody.ts";
import { USER_A } from "./part2-fixtures.ts";
import { authed, setupApp } from "./utils.ts";

const VIETNAMESE = /[ăâđêôơưàáạảãầấậẩẫằắặẳẵèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i;

it("sends only messages the app has an English line for", async () => {
  const { app, db, clock } = await setupApp();
  const u = await authed(app, db, clock);
  // No profile yet.
  const early = await Promise.all([
    u.get("/api/nope"),
    u.get("/api/targets/today"),
    u.post("/api/weigh-ins", { kg: 900 }),
    u.post("/api/sleep", { bedTime: "11pm", wakeTime: "06:30" }),
    u.post("/api/sleep", { bedTime: "23:45", wakeTime: "23:50" }),
    u.post("/api/steps", { steps: -1 }),
    u.put("/api/day-flag", { kind: "party" }),
    u.put("/api/day-flag", { kind: "sick", day: "2026-13-01" }),
    u.put("/api/day-flag", { kind: "sick", day: "2026-10-01" }),
    u.post("/api/waist", { cm: 5 }),
    u.post("/api/measurements", {
      entries: [
        { site: "waist", readings: [80] },
        { site: "waist", readings: [81] },
      ],
    }),
    u.post("/api/measurements", { entries: [{ site: "calf", readings: [300] }] }),
    u.put("/api/body/focus", { muscles: ["chest", "lats", "abs", "calves"] }),
    u.put("/api/body/focus", { muscles: ["chest", "chest"] }),
    u.put("/api/body/focus", { muscles: ["forearms"] }),
    u.put("/api/profile", { ...USER_A, daysPerWeek: 3 }),
    u.put("/api/equipment", { equipmentIds: ["rocket"] }),
    u.put("/api/declared-loads", { items: [{ exerciseId: "nope", loadKg: 40, reps: 8 }] }),
    u.put("/api/declared-loads", {
      items: [{ exerciseId: "bench-press", loadKg: 0, reps: 8 }],
    }),
    u.put("/api/declared-loads", {
      items: [{ exerciseId: "bench-press", loadKg: 600, reps: 8 }],
    }),
    u.put("/api/declared-loads", {
      items: [{ exerciseId: "bench-press", loadKg: 40, reps: 11 }],
    }),
    u.put("/api/declared-loads", {
      items: [
        { exerciseId: "bench-press", loadKg: 40, reps: 8 },
        { exerciseId: "bench-press", loadKg: 42, reps: 6 },
      ],
    }),
    u.get("/api/sessions/next?minutes=5"),
    u.get("/api/sessions/next?easy=yes"),
    u.put("/api/plans", { action: { ifText: "", thenText: "đi tập" }, coping: null }),
    u.post("/api/food/parse", { text: "" }),
    u.post("/api/assistant", { messages: [{ role: "user", text: "" }] }),
    u.post("/api/assistant", { messages: [{ role: "assistant", text: "Chào" }] }),
    u.post("/api/push/subscriptions", { endpoint: "x" }),
    u.get("/api/progress/food-month?month=11-2026"),
  ]);
  // With a profile: no program yet, no week to ask about, nothing to undo.
  expect((await u.put("/api/profile", USER_A)).status).toBe(200);
  const later = [
    await u.get("/api/sessions/next"),
    await u.put("/api/intake", { answer: "less" }),
    await u.post("/api/targets/undo", {}),
  ];
  await db.update(users).set({ aiEnabled: false }).where(eq(users.id, u.userId));
  later.push(await u.post("/api/assistant", { messages: [{ role: "user", text: "cân 55" }] }));

  const messages = new Set<string>();
  for (const res of [...early, ...later]) {
    expect(res.status, res.url).toBeGreaterThanOrEqual(400);
    const { message } = (await res.json()) as { message?: string };
    if (message) messages.add(message);
  }
  const missing = [...messages].filter((m) => !(m in EN));
  expect(missing).toEqual([]);
  for (const m of messages) expect(EN[m as keyof typeof EN], m).not.toMatch(VIETNAMESE);
  // Most of the catalog is reached; a line no route sends any more is dead.
  expect(messages.size).toBeGreaterThanOrEqual(25);
});

it("has an English line for every InBody message", () => {
  const en: Record<string, string> = EN;
  for (const m of Object.values(INBODY_MESSAGES)) expect(en[m], m).toBeTruthy();
});
