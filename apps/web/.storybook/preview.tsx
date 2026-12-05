import type { Preview } from "@storybook/tanstack-react";
import { MotionGlobalConfig } from "motion/react";
import { useEffect } from "react";
import "../src/styles.css";
import "./preview-motion.css";

// CSS alone cannot stop Motion, which drives animation in JS. This makes its
// animations resolve instantly so a play() assertion never races one.
MotionGlobalConfig.skipAnimations = true;

// Storybook's counterpart to index.html's blocking script. The app reads a
// stored choice; here the theme is a toolbar global instead, because a story
// should render the theme the reviewer picked, not the one their OS is in.
//
// It writes to documentElement rather than a wrapper div on purpose: the
// `dark` variant is defined as `:where(:root.dark, :root.dark *)`, so the class
// only does anything on <html>. A decorator that put it on its own div would
// silently render every story in light mode.
const applyPreviewTheme = (theme: string) => {
  document.documentElement.classList.toggle("dark", theme === "dark");
};

const preview: Preview = {
  parameters: {
    controls: { matchers: { color: /(background|color)$/i, date: /Date$/i } },
    a11y: {
      // B3a owns the component access contracts, so violations fail the story
      // test instead of being reported as advisory. Axe still reports every
      // violation in one pass; this only changes the exit code.
      test: "error",
    },
  },
  globalTypes: {
    theme: {
      description: "配色主题",
      toolbar: {
        title: "主题",
        icon: "circlehollow",
        items: [
          { value: "light", title: "亮色" },
          { value: "dark", title: "暗色" },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: { theme: "light" },
  // Every story renders on the app's own surface colours, so a component that
  // only looks right against one particular background is caught here rather
  // than in review.
  decorators: [
    (Story, context) => {
      const theme = String(context.globals.theme ?? "light");

      useEffect(() => {
        applyPreviewTheme(theme);
      }, [theme]);

      return (
        <div className="bg-neutral-bg-layout text-neutral-text-primary p-6">
          <Story />
        </div>
      );
    },
  ],
};

export default preview;
