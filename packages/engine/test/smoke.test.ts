import { describe, expect, it } from "vitest";
import { ENGINE_VERSION } from "../src/index.ts";

describe("engine package", () => {
  it("exposes a version string", () => {
    expect(ENGINE_VERSION).toBe("0.1.0");
  });
});
