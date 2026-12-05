import { createFileRoute } from "@tanstack/react-router";
import { KeysPage } from "../../pages/keys/index.tsx";

export const Route = createFileRoute("/_authenticated/keys")({
  component: KeysRoute,
});

function KeysRoute() {
  // The auth boundary already resolved the session; re-reading it from /me
  // would be a second source of truth for the owner column.
  const { session } = Route.useRouteContext();
  return <KeysPage session={session} />;
}
