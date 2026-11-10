import { describe, expect, it } from "vitest";
import { finishTime, sessionMinutes } from "../src/index.ts";

const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+07:00`);

describe("finishTime", () => {
  const s = { startedAt: at("2026-11-02", "18:00") };

  it("keeps a tap soon after the last set", () => {
    const t = finishTime(s, at("2026-11-02", "19:00"), at("2026-11-02", "19:10"));
    expect(t).toEqual(at("2026-11-02", "19:10"));
  });

  it("ends a session left open overnight with its last set (was 900 minutes)", () => {
    const t = finishTime(s, at("2026-11-02", "19:00"), at("2026-11-03", "09:00"));
    expect(t).toEqual(at("2026-11-02", "19:05"));
    expect(sessionMinutes(s, t)).toBe(65);
  });

  it("caps one with nothing logged at 6 hours, and never ends one before it started", () => {
    expect(finishTime(s, null, at("2026-11-03", "09:00"))).toEqual(at("2026-11-03", "00:00"));
    expect(finishTime(s, null, at("2020-01-01", "00:00"))).toEqual(s.startedAt);
  });

  it("keeps the tap of a reopened session", () => {
    const reopened = { ...s, pausedMs: 11 * 3_600_000 };
    const t = finishTime(reopened, at("2026-11-02", "19:00"), at("2026-11-03", "06:05"));
    expect(t).toEqual(at("2026-11-03", "06:05"));
  });

  it("ends one picked up after a long stop and left open again with its last set", () => {
    // Sets until 19:00, "Tập tiếp" at 07:00 the next day (the stop is paused time), a set at 07:30.
    const resumed = { ...s, pausedMs: 11 * 3_600_000 + 55 * 60_000 };
    const t = finishTime(resumed, at("2026-11-03", "07:30"), at("2026-11-03", "15:00"));
    expect(t).toEqual(at("2026-11-03", "07:35"));
    expect(sessionMinutes(resumed, t)).toBe(100);
    // Picked up and ended at once: the tap stands, the stop still does not count.
    const now = finishTime(resumed, at("2026-11-02", "19:00"), at("2026-11-03", "07:01"));
    expect(sessionMinutes(resumed, now)).toBe(66);
  });
});

describe("sessionMinutes", () => {
  it("leaves out the time a reopened session sat finished (07:00–08:00, reopened 20:00 to 20:05)", () => {
    const s = { startedAt: at("2026-11-02", "07:00"), pausedMs: 12 * 3_600_000 };
    expect(sessionMinutes(s, at("2026-11-02", "20:05"))).toBe(65);
  });

  it("never reads over one sitting, whatever `end` says (was 1560 and 1500)", () => {
    const s = { startedAt: at("2026-11-02", "18:00") };
    expect(sessionMinutes(s, at("2026-11-03", "20:00"))).toBe(360);
    const reopened = { startedAt: at("2026-11-02", "07:00"), pausedMs: 12 * 3_600_000 };
    expect(sessionMinutes(reopened, at("2026-11-03", "20:00"))).toBe(360);
    expect(sessionMinutes(s, at("2026-11-03", "00:00"))).toBe(360);
    expect(sessionMinutes(s, at("2026-11-02", "23:59"))).toBe(359);
  });

  it("is never negative", () => {
    expect(
      sessionMinutes({ startedAt: at("2026-11-02", "18:00") }, at("2026-11-02", "17:00")),
    ).toBe(0);
  });
});
