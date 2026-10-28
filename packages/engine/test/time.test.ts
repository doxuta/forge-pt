import { describe, expect, it } from "vitest";
import { hoursBetween, weekStartLocal } from "../src/index.ts";

describe("weekStartLocal", () => {
  it("starts the week on Monday in Vietnam time", () => {
    expect(weekStartLocal(new Date("2026-10-25T17:30:00Z"))).toBe("2026-10-26"); // Mon 00:30 +07
    expect(weekStartLocal(new Date("2026-10-25T16:30:00Z"))).toBe("2026-10-19"); // Sun 23:30 +07
  });

  it("returns the same Monday for every day of the week", () => {
    expect(weekStartLocal(new Date("2026-10-26T05:00:00Z"))).toBe("2026-10-26"); // Mon
    expect(weekStartLocal(new Date("2026-10-28T05:00:00Z"))).toBe("2026-10-26"); // Wed
    expect(weekStartLocal(new Date("2026-11-01T16:59:00Z"))).toBe("2026-10-26"); // Sun 23:59 +07
  });

  it("crosses month and year boundaries", () => {
    expect(weekStartLocal(new Date("2026-01-01T05:00:00Z"))).toBe("2025-12-29"); // Thu
  });
});

describe("hoursBetween", () => {
  it("is signed and fractional", () => {
    expect(hoursBetween(new Date("2026-10-28T00:00:00Z"), new Date("2026-10-28T01:30:00Z"))).toBe(
      1.5,
    );
    expect(hoursBetween(new Date("2026-10-28T01:30:00Z"), new Date("2026-10-28T00:00:00Z"))).toBe(
      -1.5,
    );
  });
});
