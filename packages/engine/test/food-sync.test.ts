import { describe, expect, it } from "vitest";
import { syncOpSchema } from "../src/index.ts";

describe("food sync ops", () => {
  const AT = "2026-11-02T12:00:00.000Z"; // 19:00 on 2 Nov in Vietnam
  const log = (patch: Record<string, unknown> = {}) => ({
    op: "food.log",
    id: "6f1c2a0e-5b7d-4c1e-9a3b-2d4e6f8a0b1c",
    loggedAt: AT,
    day: "2026-11-02",
    foodId: "pho-bo",
    name: "Phở bò",
    size: "M",
    quantity: 1,
    kcal: 450,
    proteinG: 25,
    fatG: 10,
    carbG: 65,
    ...patch,
  });
  const custom = (patch: Record<string, unknown> = {}) =>
    log({ foodId: null, size: null, name: "Bánh bò nhà làm", kcal: 250, proteinG: 4, ...patch });
  const ok = (op: unknown) => syncOpSchema.safeParse(op).success;

  it("accepts a dish from the store and a custom entry", () => {
    expect(ok(log())).toBe(true);
    expect(ok(custom())).toBe(true);
    expect(ok(custom({ fatG: undefined, carbG: undefined }))).toBe(true);
  });

  it("requires day to be the Vietnam day of loggedAt", () => {
    // 18:00Z on 1 Nov is 01:00 on 2 Nov in Vietnam
    expect(ok(log({ loggedAt: "2026-11-01T18:00:00.000Z", day: "2026-11-02" }))).toBe(true);
    expect(ok(log({ loggedAt: "2026-11-01T18:00:00.000Z", day: "2026-11-01" }))).toBe(false);
    expect(ok(log({ day: "2026-11-03" }))).toBe(false);
  });

  it("takes quantities from 0.5 to 10 in steps of 0.5", () => {
    expect([0.5, 1.5, 10].map((quantity) => ok(log({ quantity })))).toEqual([true, true, true]);
    expect([0, 0.3, 1.2, 10.5].map((quantity) => ok(log({ quantity })))).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });

  it("needs a size for a store dish and none for a custom entry", () => {
    expect(ok(log({ size: null }))).toBe(false);
    expect(ok(log({ size: "XL" }))).toBe(false);
    expect(ok(custom({ size: "M" }))).toBe(false);
  });

  it("trims a custom name to 1-60 characters", () => {
    const parsed = syncOpSchema.parse(custom({ name: "  Bánh bò  " }));
    expect(parsed.op === "food.log" && parsed.name).toBe("Bánh bò");
    expect(ok(custom({ name: "   " }))).toBe(false);
    expect(ok(custom({ name: "x".repeat(60) }))).toBe(true);
    expect(ok(custom({ name: "x".repeat(61) }))).toBe(false);
  });

  it("bounds a custom entry to 0-3000 kcal and 0-300 g, a store line only to the table", () => {
    expect(ok(custom({ kcal: 3000, proteinG: 300 }))).toBe(true);
    expect(ok(custom({ kcal: 3001 }))).toBe(false);
    expect(ok(custom({ kcal: 250.5 }))).toBe(false);
    expect(ok(custom({ proteinG: 300.1 }))).toBe(false);
    expect(ok(custom({ fatG: 301 }))).toBe(false);
    expect(ok(custom({ kcal: -1 }))).toBe(false);
    // 1,400 kcal × L 1.4 × 10 is a real (if unlikely) store line
    expect(ok(log({ size: "L", quantity: 10, kcal: 19600, proteinG: 1400 }))).toBe(true);
    expect(ok(log({ kcal: 20001 }))).toBe(false);
  });

  it("deletes by id", () => {
    const del = { op: "food.delete", id: "6f1c2a0e-5b7d-4c1e-9a3b-2d4e6f8a0b1c", at: AT };
    expect(ok(del)).toBe(true);
    expect(ok({ ...del, id: "nope" })).toBe(false);
  });
});
