import "fake-indexeddb/auto";
import "@testing-library/jest-dom/vitest";
import { onlineManager } from "@tanstack/react-query";
import { cleanup, configure } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import { resetUserDbsForTests } from "../src/data/db.ts";

// Hôm nay renders a dozen cards, each with its own query; under a busy `pnpm -r test` (the API's
// PGlite suites run beside these) a find can need more than the 1 s default.
configure({ asyncUtilTimeout: 3000 });

// jsdom logs "Not implemented" for scrollTo, which the router calls on every navigation.
window.scrollTo = () => {};

// Vitest globals are off, so RTL cannot register its own cleanup.
afterEach(async () => {
  cleanup();
  await resetUserDbsForTests();
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  onlineManager.setOnline(true);
});
