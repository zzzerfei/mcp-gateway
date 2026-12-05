import type { QueryClient } from "@tanstack/react-query";
import { createRootRouteWithContext, Outlet } from "@tanstack/react-router";

/**
 * The router context is the only shared dependency routes get: the guard needs
 * the query client to read/prime the session before a protected layout renders.
 */
export interface RouterContext {
  queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
});

function RootLayout() {
  // The shell paints its own surface; this wrapper covers the login page and
  // the brief moment before a protected layout mounts.
  return (
    <div className="bg-neutral-bg-layout text-neutral-text-primary min-h-dvh">
      <Outlet />
    </div>
  );
}
