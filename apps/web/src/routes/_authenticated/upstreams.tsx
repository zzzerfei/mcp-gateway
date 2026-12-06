import { createFileRoute } from "@tanstack/react-router";
import { UpstreamsPage } from "../../pages/upstreams/index.tsx";

export const Route = createFileRoute("/_authenticated/upstreams")({
  component: UpstreamsRoute,
});

function UpstreamsRoute() {
  const { session } = Route.useRouteContext();
  return <UpstreamsPage session={session} />;
}
