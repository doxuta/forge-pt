import { describe, expect, it } from "vitest";
import { editableOn, setsEditableOn, showsToday, syncOpSchema } from "../src/index.ts";

const ID = "6f1c1d1e-8f7a-4c1b-9d55-0c7f0e9d2a11";
const SET = "1b2c3d4e-5f60-4a1b-8c2d-3e4f5a6b7c8d";
const AT = "2026-10-28T12:00:00.000Z";

describe("set.edit / set.delete / session.reopen ops", () => {
  it("parses an edit of a logged set's numbers", () => {
    const op = { op: "set.edit", id: ID, setId: SET, loadKg: 62.5, reps: 8, rir: 2, at: AT };
    expect(syncOpSchema.parse(op)).toEqual(op);
    expect(syncOpSchema.safeParse({ ...op, loadKg: null, rir: null }).success).toBe(true);
  });

  it("bounds an edit like a set log", () => {
    const op = { op: "set.edit", id: ID, setId: SET, loadKg: 60, reps: 8, rir: 2, at: AT };
    for (const bad of [
      { loadKg: 0 },
      { loadKg: 0.004 },
      { loadKg: 501 },
      { reps: 101 },
      { rir: 11 },
      { setId: "x" },
    ])
      expect(syncOpSchema.safeParse({ ...op, ...bad }).success, JSON.stringify(bad)).toBe(false);
  });

  it("parses a delete and a reopen", () => {
    expect(syncOpSchema.safeParse({ op: "set.delete", id: ID, setId: SET, at: AT }).success).toBe(
      true,
    );
    expect(syncOpSchema.safeParse({ op: "session.reopen", id: ID, at: AT }).success).toBe(true);
    expect(syncOpSchema.safeParse({ op: "session.reopen", id: ID }).success).toBe(false);
  });
});

describe("editableOn", () => {
  // 2026-10-28 in Vietnam runs from 2026-10-27T17:00Z to 2026-10-28T17:00Z.
  const startedAt = new Date("2026-10-28T11:00:00Z"); // 18:00 +07

  it("allows changes on the session's own local day", () => {
    expect(editableOn({ startedAt }, new Date("2026-10-28T16:59:00Z"))).toBe(true); // 23:59 +07
  });

  it("refuses them from the next local day on, and before the session", () => {
    expect(editableOn({ startedAt }, new Date("2026-10-28T17:00:00Z"))).toBe(false); // 00:00 +07
    expect(editableOn({ startedAt }, new Date("2026-10-27T16:59:00Z"))).toBe(false);
  });

  it("reads Vietnam days, not UTC days", () => {
    // 06:00 +07 on the 29th is still the 28th in UTC.
    const morning = new Date("2026-10-28T23:00:00Z");
    expect(editableOn({ startedAt: morning }, new Date("2026-10-29T10:00:00Z"))).toBe(true);
    expect(editableOn({ startedAt: new Date("2026-10-28T12:00:00Z") }, morning)).toBe(false);
  });

  it("keeps the finishing day of a session that ran past midnight", () => {
    const late = { startedAt: new Date("2026-10-28T16:30:00Z"), finishedAt: null };
    const after = new Date("2026-10-28T17:40:00Z"); // 00:40 +07 on the 29th
    expect(editableOn(late, after)).toBe(false);
    expect(editableOn({ ...late, finishedAt: new Date("2026-10-28T17:30:00Z") }, after)).toBe(true);
  });
});

describe("setsEditableOn", () => {
  const session = {
    startedAt: new Date("2026-10-28T11:00:00Z"), // 18:00 +07 on Wednesday the 28th
    finishedAt: new Date("2026-10-28T12:00:00Z"),
  };
  // `day` at `hhmm` in Vietnam.
  const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+07:00`);

  it("keeps a finished session's sets open from its own day to 6 days after", () => {
    expect(setsEditableOn(session, at("2026-10-28", "19:00"))).toBe(true);
    // The next morning: the typo noticed over breakfast.
    expect(setsEditableOn(session, at("2026-10-29", "07:50"))).toBe(true);
    expect(setsEditableOn(session, at("2026-11-03", "23:59"))).toBe(true);
    expect(editableOn(session, at("2026-10-29", "07:50"))).toBe(false);
  });

  it("closes them on the 7th day after, and before the session", () => {
    expect(setsEditableOn(session, at("2026-11-04", "00:00"))).toBe(false);
    expect(setsEditableOn(session, at("2026-10-27", "23:59"))).toBe(false);
  });

  it("counts the week from the finishing day of a session that ran past midnight", () => {
    const late = {
      startedAt: at("2026-10-28", "23:30"),
      finishedAt: at("2026-10-29", "00:45"),
    };
    expect(setsEditableOn(late, at("2026-11-04", "12:00"))).toBe(true);
    expect(setsEditableOn({ ...late, finishedAt: null }, at("2026-11-04", "12:00"))).toBe(false);
  });
});

describe("showsToday", () => {
  const at = (day: string, hhmm: string) => new Date(`${day}T${hhmm}:00+07:00`);

  it("keeps a session started today all day", () => {
    const s = { startedAt: at("2026-10-28", "06:00"), finishedAt: at("2026-10-28", "07:00") };
    expect(showsToday(s, at("2026-10-28", "23:59"))).toBe(true);
    expect(showsToday(s, at("2026-10-29", "00:10"))).toBe(false);
  });

  it("keeps one that ran past midnight for 6 hours after it ended", () => {
    const s = { startedAt: at("2026-10-28", "23:30"), finishedAt: at("2026-10-29", "00:45") };
    expect(showsToday(s, at("2026-10-29", "00:50"))).toBe(true);
    expect(showsToday(s, at("2026-10-29", "06:45"))).toBe(true);
    expect(showsToday(s, at("2026-10-29", "07:00"))).toBe(false);
  });

  it("never keeps one left open overnight and ended today: today's session comes first", () => {
    // Kết thúc forgotten at 19:00, tapped the next day just before training again.
    const s = { startedAt: at("2026-10-28", "18:00"), finishedAt: at("2026-10-29", "17:00") };
    expect(showsToday(s, at("2026-10-29", "17:05"))).toBe(false);
    expect(showsToday(s, at("2026-10-29", "22:59"))).toBe(false);
    // Up to 6 hours is one sitting.
    const long = { startedAt: at("2026-10-28", "22:00"), finishedAt: at("2026-10-29", "04:00") };
    expect(showsToday(long, at("2026-10-29", "04:10"))).toBe(true);
  });

  it("never keeps one started before yesterday (a stale one ended today)", () => {
    const s = { startedAt: at("2026-10-27", "20:00"), finishedAt: at("2026-10-29", "00:45") };
    expect(showsToday(s, at("2026-10-29", "00:50"))).toBe(false);
  });

  it("never keeps one that ended yesterday, however close to midnight", () => {
    const s = { startedAt: at("2026-10-28", "22:00"), finishedAt: at("2026-10-28", "23:50") };
    expect(showsToday(s, at("2026-10-29", "00:20"))).toBe(false);
    expect(showsToday({ ...s, finishedAt: null }, at("2026-10-29", "00:20"))).toBe(false);
  });
});

describe("set.log pain kind", () => {
  const log = {
    op: "set.log",
    id: ID,
    sessionId: SET,
    exerciseId: "barbell-bench-press",
    setIndex: 0,
    loadKg: null,
    reps: 0,
    rir: null,
    pain: 6,
    isWarmup: true,
    completedAt: AT,
    swappedFrom: null,
  };
  it("PAIN: accepts acute, long-standing or no answer, so ops queued by an older client still sync", () => {
    expect(syncOpSchema.safeParse(log).success).toBe(true);
    for (const painKind of ["acute", "chronic", null])
      expect(syncOpSchema.parse({ ...log, painKind })).toMatchObject({ painKind });
    expect(syncOpSchema.safeParse({ ...log, painKind: "sharp" }).success).toBe(false);
  });
});
