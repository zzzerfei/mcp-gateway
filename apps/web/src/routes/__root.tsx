import { createRootRoute, Link, Outlet } from "@tanstack/react-router";
import { ThemeSwitch } from "../components/basics/ThemeSwitch/ThemeSwitch.tsx";
import { useTheme } from "../components/basics/ThemeSwitch/theme.ts";

// The app shell. Providers live in main.tsx rather than here so this file stays
// about layout, and so Storybook can mount routes without the provider tree.
export const Route = createRootRoute({
  component: RootLayout,
});

function RootLayout() {
  // The shell owns the theme state because the persistence and matchMedia side
  // effects must exist once per app, not once per component that shows a
  // switch. ThemeSwitch itself stays controlled and side-effect free.
  const { choice, setChoice } = useTheme();

  return (
    <div className="bg-neutral-bg-layout text-neutral-text-primary min-h-dvh">
      <nav className="border-neutral-border flex items-center gap-4 border-b px-6 py-3">
        <Link to="/" className="text-primary-6 text-sm font-medium hover:underline">
          MCP 工具治理网关
        </Link>

        <div className="ml-auto">
          <ThemeSwitch value={choice} onChange={setChoice} />
        </div>
      </nav>

      <Outlet />
    </div>
  );
}
