import { createFileRoute } from "@tanstack/react-router";
import { PermissionsPage } from "../../pages/permissions/index.tsx";

export const Route = createFileRoute("/_authenticated/permissions")({
  component: PermissionsRoute,
});

function PermissionsRoute() {
  const { session } = Route.useRouteContext();
  return <PermissionsPage session={session} />;
}
