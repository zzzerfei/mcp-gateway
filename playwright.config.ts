import { defineConfig, devices } from "@playwright/test";

// ⑤b main-flow regression against the real local stack. `globalSetup` boots
// wrangler + vite on a throwaway D1 and tears them down after, so
// `pnpm e2e:regression` is one command with no manual prerequisites beyond
// `pnpm install`. (⑤a e2e:bot is not here: an agent runs the spec's BOT cases
// with chrome-devtools against `pnpm e2e:boot` — see project-guide/testing.md.)
//
// Ports come from E2E_SLOT (see tests/e2e/boot.ts), so this config must derive
// the base URL the same way rather than hardcoding one.
const SLOT = Number(process.env.E2E_SLOT ?? 0);
const VITE_PORT = 6173 + SLOT * 10;

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "**/*.spec.ts",
  globalSetup: "./tests/e2e/global-setup.ts",

  // The suite shares one D1, so specs run serially (see the describe.configure
  // in the spec files too). Parallelism here would only create cross-talk.
  workers: 1,
  fullyParallel: false,

  // A stack that fails to boot should fail loudly and once, not retry for
  // minutes. CI gets one retry to absorb genuine flake.
  retries: process.env.CI ? 1 : 0,
  timeout: 30_000,
  expect: { timeout: 10_000 },

  reporter: process.env.CI ? [["github"], ["list"]] : [["list"]],

  use: {
    baseURL: `http://127.0.0.1:${VITE_PORT}`,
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
