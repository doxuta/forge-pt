import "@testing-library/jest-dom/vitest";
import { onlineManager } from "@tanstack/react-query";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// jsdom logs "Not implemented" for scrollTo, which the router calls on every navigation.
window.scrollTo = () => {};

// Vitest globals are off, so RTL cannot register its own cleanup.
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  onlineManager.setOnline(true);
});
