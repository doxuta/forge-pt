import { describe, expect, it } from "vitest";
import { nextSlotKey } from "../src/index.ts";

const football = new Date("2026-10-27T13:00:00Z"); // 20:00 +07
const base = { templateKey: "ul4", lastHeavySportEndedAt: null, now: football } as const;

describe("nextSlotKey", () => {
  it("rotates through ul4 and starts at upper_a", () => {
    expect(nextSlotKey({ ...base, cycleSlotKey: null }).slotKey).toBe("upper_a");
    expect(nextSlotKey({ ...base, cycleSlotKey: "upper_a" }).slotKey).toBe("lower_a");
    expect(nextSlotKey({ ...base, cycleSlotKey: "lower_b" }).slotKey).toBe("upper_a"); // wraps
    expect(nextSlotKey({ ...base, cycleSlotKey: "lower_a" }).reasons).toEqual([]);
  });

  it("rotates through ulppl5 and wraps", () => {
    const t = { ...base, templateKey: "ulppl5" } as const;
    expect(nextSlotKey({ ...t, cycleSlotKey: null }).slotKey).toBe("upper");
    expect(nextSlotKey({ ...t, cycleSlotKey: "pull" }).slotKey).toBe("legs");
    expect(nextSlotKey({ ...t, cycleSlotKey: "legs" }).slotKey).toBe("upper");
  });

  it("starts over when the cycle slot belongs to another template", () => {
    expect(nextSlotKey({ ...base, cycleSlotKey: "legs" }).slotKey).toBe("upper_a");
  });

  it("skips lower days within 24h after a match, in Vietnam time", () => {
    const morning = new Date("2026-10-27T23:00:00Z"); // 06:00 +07 next day, 10h later
    const r = nextSlotKey({
      ...base,
      cycleSlotKey: "upper_a",
      lastHeavySportEndedAt: football,
      now: morning,
    });
    expect(r.slotKey).toBe("upper_b");
    expect(r.reasons[0].ruleId).toBe("sport.no_heavy_lower");
    expect(
      nextSlotKey({
        ...base,
        cycleSlotKey: "upper_a",
        lastHeavySportEndedAt: football,
        now: new Date("2026-10-28T14:00:00Z"),
      }).slotKey,
    ).toBe("lower_a");
  });

  it("allows the lower day at exactly 24h and blocks it one minute earlier", () => {
    const at = (iso: string) =>
      nextSlotKey({
        ...base,
        cycleSlotKey: "upper_a",
        lastHeavySportEndedAt: football,
        now: new Date(iso),
      });
    expect(at("2026-10-28T13:00:00Z").slotKey).toBe("lower_a");
    expect(at("2026-10-28T12:59:00Z").slotKey).toBe("upper_b");
  });

  it("counts the 24h window across midnight UTC (+07 evening match, +07 morning session)", () => {
    // 23:30 +07 match ends 16:30Z; 06:00 +07 next day is 23:00Z the same UTC date, 6.5h later.
    const lateMatch = new Date("2026-10-27T16:30:00Z");
    const early = nextSlotKey({
      ...base,
      cycleSlotKey: "upper_a",
      lastHeavySportEndedAt: lateMatch,
      now: new Date("2026-10-27T23:00:00Z"),
    });
    expect(early.slotKey).toBe("upper_b");
    // 23:30 +07 on the 28th is exactly 24h later and already the next UTC date.
    const free = nextSlotKey({
      ...base,
      cycleSlotKey: "upper_a",
      lastHeavySportEndedAt: lateMatch,
      now: new Date("2026-10-28T16:30:00Z"),
    });
    expect(free.slotKey).toBe("lower_a");
  });

  it("picks the nearest non-lower slot ahead in the cycle", () => {
    const soon = {
      ...base,
      lastHeavySportEndedAt: football,
      now: new Date("2026-10-27T15:00:00Z"),
    };
    // ul4 after upper_b: lower_b is next, so the nearest non-lower ahead wraps to upper_a.
    expect(nextSlotKey({ ...soon, cycleSlotKey: "upper_b" }).slotKey).toBe("upper_a");
    // ulppl5 after upper: lower is next, nearest non-lower is push.
    expect(nextSlotKey({ ...soon, templateKey: "ulppl5", cycleSlotKey: "upper" }).slotKey).toBe(
      "push",
    );
    // ulppl5 after pull: legs is next, wrap to upper.
    expect(nextSlotKey({ ...soon, templateKey: "ulppl5", cycleSlotKey: "pull" }).slotKey).toBe(
      "upper",
    );
  });

  it("does not touch an upper day after a match and adds no reason", () => {
    const r = nextSlotKey({
      ...base,
      cycleSlotKey: "lower_a",
      lastHeavySportEndedAt: football,
      now: new Date("2026-10-27T15:00:00Z"),
    });
    expect(r).toEqual({ slotKey: "upper_b", reasons: [] });
  });

  it("ignores a match that ended long ago or never happened", () => {
    const old = new Date("2026-10-20T13:00:00Z");
    expect(
      nextSlotKey({ ...base, cycleSlotKey: "upper_a", lastHeavySportEndedAt: old }).slotKey,
    ).toBe("lower_a");
    expect(
      nextSlotKey({ ...base, cycleSlotKey: "upper_a", lastHeavySportEndedAt: null }).slotKey,
    ).toBe("lower_a");
  });

  it("reports the skipped slot and hours since the match in the reason", () => {
    const r = nextSlotKey({
      ...base,
      cycleSlotKey: "upper_a",
      lastHeavySportEndedAt: football,
      now: new Date("2026-10-27T23:00:00Z"),
    });
    expect(r.reasons).toEqual([
      { ruleId: "sport.no_heavy_lower", params: { skipped: "lower_a", hours: 10 } },
    ]);
  });
});
