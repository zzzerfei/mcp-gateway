// The auth boundary. Everything under this pathless layout requires a live
// session; the check happens before the shell renders, so protected pages never
// flash with an empty user or fire their data queries unauthenticated.
//
// The session lives in the query cache (auth.ts), which is why the guard works
// both after a full reload (GET /auth/me) and right after login (the login page
// primes the same cache entry).

import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { sessionQueryOptions } from "../api/auth.ts";
import { ApiRequestError } from "../api/client.ts";
import type { SessionUser } from "../api/types.ts";
import { AppLayout } from "../pages/app-shell/index.tsx";

export const Route = createFileRoute("/_authenticated")({
  beforeLoad: async ({ context, location }) => {
    let session: SessionUser;

    try {
      session = await context.queryClient.ensureQueryData(sessionQueryOptions());
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) {
        throw redirect({
          to: "/login",
          search: { redirect: location.href },
          replace: true,
        });
      }
      throw error;
    }

    // The bootstrap owner must set a real password first. /auth/me is allowed
    // while the flag is set, so the login page can still read the email.
    if (session.mustChangePassword) {
      throw redirect({
        to: "/login",
        search: { redirect: location.href, changePassword: true },
        replace: true,
      });
    }

    return { session };
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { session } = Route.useRouteContext();
  return (
    <AppLayout session={session}>
      <Outlet />
    </AppLayout>
  );
}
