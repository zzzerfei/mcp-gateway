import type { StorybookConfig } from "@storybook/tanstack-react";

const config: StorybookConfig = {
  // Story order in the sidebar follows the dependency direction of the layers:
  // Basics -> Composites -> Business -> Pages. See docs/frontend-architecture.md.
  stories: [
    "../src/components/basics/**/*.stories.@(ts|tsx)",
    "../src/components/composites/**/*.stories.@(ts|tsx)",
    "../src/components/business/**/*.stories.@(ts|tsx)",
    // Covers both a page's own story and its modules' stories, at any depth.
    "../src/pages/**/*.stories.@(ts|tsx)",
  ],
  addons: [
    "@storybook/addon-docs",
    // a11y violations surface in run-story-tests results, which is how the
    // agent-driven loop catches contrast/label regressions without a human.
    "@storybook/addon-a11y",
    "@storybook/addon-vitest",
    // Preview-status addon (0.7.x, off the 10.x line). It exposes the story
    // index, docs and a test trigger to an MCP client at /mcp. It does NOT
    // puppeteer components — interaction lives in each story's play().
    "@storybook/addon-mcp",
  ],
  framework: {
    name: "@storybook/tanstack-react",
    options: {},
  },
};

export default config;
