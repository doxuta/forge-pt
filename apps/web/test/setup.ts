import "fake-indexeddb/auto";
import "@testing-library/jest-dom/vitest";
import { onlineManager } from "@tanstack/react-query";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";
import { resetUserDbsForTests } from "../src/data/db.ts";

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
