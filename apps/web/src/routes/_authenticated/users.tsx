import { createFileRoute } from "@tanstack/react-router";
import { UsersPage } from "../../pages/users/index.tsx";

export const Route = createFileRoute("/_authenticated/users")({
  component: UsersRoute,
});

function UsersRoute() {
  const { session } = Route.useRouteContext();
  return <UsersPage session={session} />;
}
