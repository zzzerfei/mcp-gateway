import { createFileRoute } from "@tanstack/react-router";
import { ToolConsolePage } from "../../pages/tool-console/index.tsx";

export const Route = createFileRoute("/_authenticated/tool-console")({
  component: ToolConsoleRoute,
});

function ToolConsoleRoute() {
  const { session } = Route.useRouteContext();
  return <ToolConsolePage session={session} />;
}
