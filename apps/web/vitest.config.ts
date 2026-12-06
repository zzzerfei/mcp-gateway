import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig } from "vitest/config";

// Two projects, run separately:
//   pnpm test          -> unit      (plain node, pure functions)
//   pnpm test:stories  -> storybook (real browser, every story's play())
//
// The storybook project is what `run-story-tests` drives via the MCP addon; it
// is also what CI runs. Keeping the pure-function tests out of the browser
// project keeps the fast feedback loop fast.
export default defineConfig({
  // `radix-ui` is a barrel of many primitives. Without pre-bundling, Vite
  // discovers it mid-run the first time a story opens a Select/Dialog and
  // reloads the page, which fails every story in the file. Pre-bundle it so
  // the test run is deterministic on a cold cache.
  optimizeDeps: { include: ["radix-ui"] },
  test: {
    projects: [
      {
        plugins: [react(), tailwindcss()],
        test: {
          name: "unit",
          environment: "node",
          include: ["src/**/*.test.ts"],
        },
      },
      {
        plugins: [react(), tailwindcss(), storybookTest({ configDir: ".storybook" })],
        test: {
          name: "storybook",
          browser: {
            enabled: true,
            headless: true,
            // Vitest 4 takes a provider factory, not a string.
            provider: playwright(),
            instances: [{ browser: "chromium" }],
          },
        },
      },
    ],
  },
});
