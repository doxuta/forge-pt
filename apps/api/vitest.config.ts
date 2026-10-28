import { defineConfig } from "vitest/config";

// The first test of each file builds and migrates an in-memory Postgres (PGlite). When this Mac is
// busy (other sessions, Docker) that alone passed the 5 s default and failed healthy tests; 20 s
// still catches a real hang.
export default defineConfig({ test: { testTimeout: 20_000, hookTimeout: 20_000 } });
