import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { MotionConfig } from "motion/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { authKeys } from "./api/auth.ts";
import { ApiRequestError, setForbiddenHandler, setUnauthorizedHandler } from "./api/client.ts";
import { routeTree } from "./routeTree.gen.ts";
import "./styles.css";

// Retry only server-side failures once. A 401/403/412 is a decision, not a
// transient error, and retrying it just delays the UI's explanation.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) =>
        error instanceof ApiRequestError && error.status >= 500 && failureCount < 1,
    },
  },
});

const router = createRouter({
  routeTree,
  context: { queryClient },
  // Wraps every navigation in document.startViewTransition(), so route changes
  // cross-fade instead of snapping. Costs nothing — it is built into the router
  // — and the browser ignores it where the API is unsupported, so there is no
  // feature-detection branch to maintain.
  defaultViewTransition: true,
  defaultPreload: "intent",
});

// One 401 policy for the whole app: drop every cached response (the previous
// user's data must not flash on the login screen) and return to /login with a
// redirect back to where the user was. Auth endpoints opt out in client.ts so
// a wrong password stays a form error.
setUnauthorizedHandler(() => {
  queryClient.clear();
  const { pathname, href } = router.state.location;
  if (pathname === "/login") return;
  void router.navigate({
    to: "/login",
    search: { redirect: href },
    replace: true,
  });
});

// A 403 is how the server says the role changed under the current screen. The
// shell reads this cache entry, so invalidating it swaps every role-gated
// control on the next render instead of waiting for a full reload.
setForbiddenHandler(() => {
  void queryClient.invalidateQueries({ queryKey: authKeys.session() });
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("#root not found in index.html");

createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      {/* Motion's default is reducedMotion: "never" — it does NOT honour the OS
          setting unless told to. "user" disables transform and layout animation
          for users who asked for less motion, while leaving opacity and colour
          changes intact (reduced motion means less movement, not no feedback). */}
      <MotionConfig reducedMotion="user">
        <RouterProvider router={router} />
      </MotionConfig>
    </QueryClientProvider>
  </StrictMode>,
);
