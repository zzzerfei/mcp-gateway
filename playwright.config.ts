import { mkdirSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { BASE_URL, SLOT } from "./tests/e2e/ports.ts";

// Playwright clears its outputDir before every run. This checkout's safe-delete
// guard refuses to recursively delete a directory with many files, so point the
// run at a fresh empty directory instead of reusing (and deleting) the previous
// run's artifacts. Leftover run dirs are tiny and gitignored.
mkdirSync(".e2e-artifacts", { recursive: true });
const RUN_OUTPUT_DIR = mkdtempSync(join(".e2e-artifacts", `run-${SLOT}-`));

// ⑤b main-flow regression against the real local stack. `globalSetup` boots
// Postgres + API + Vite on throwaway state and tears them down after, so
// `pnpm e2e:regression` is one command with no manual prerequisites beyond
// `pnpm install`. (⑤a e2e:bot is not here: an agent runs the spec's BOT cases
// with chrome-devtools against `pnpm e2e:boot` — see project-guide/testing.md.)
//
// Ports come from ports.ts, so this config and the booter cannot drift.
export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "**/*.spec.ts",
  globalSetup: "./tests/e2e/global-setup.ts",

  // A fresh empty dir per run (see RUN_OUTPUT_DIR above), so the guard never
  // sees Playwright bulk-deleting the previous run's files.
  outputDir: RUN_OUTPUT_DIR,

  // The suite shares one database, so specs run serially (see the
  // describe.configure in the spec files too). Parallelism here would only
  // create cross-talk.
  workers: 1,
  fullyParallel: false,

  // A stack that fails to boot should fail loudly and once, not retry for
  // minutes. CI gets one retry to absorb genuine flake.
  retries: process.env.CI ? 1 : 0,
  timeout: 30_000,
  expect: { timeout: 10_000 },

  reporter: process.env.CI ? [["github"], ["list"]] : [["list"]],

  use: {
    baseURL: BASE_URL,
    // Animations are the top source of E2E flake: an assertion can land on a
    // node that is still fading out. This flips prefers-reduced-motion, which
    // styles.css already honours — so the same rule that serves accessibility
    // also makes the suite deterministic.
    //
    // It lives under contextOptions, not at the top of `use`: reducedMotion is a
    // browser-context option, and putting it directly in `use` fails to typecheck.
    contextOptions: { reducedMotion: "reduce" },
    // Traces only for a failure that survived a retry — they are large, and
    // collecting them always slows every run for no benefit.
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },

  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
