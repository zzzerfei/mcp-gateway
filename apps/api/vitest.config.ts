import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

// Every test runs in node: pure functions, Nest TestingModule services and
// Supertest routes alike. The disposable Postgres cluster is started in
// globalSetup, so `vitest run` needs no external service or dev database.
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "test/**/*.test.ts"],
    globalSetup: [resolve(import.meta.dirname, "test/global-setup.ts")],
    hookTimeout: 120_000,
    testTimeout: 30_000,
    pool: "forks",
  },
});
