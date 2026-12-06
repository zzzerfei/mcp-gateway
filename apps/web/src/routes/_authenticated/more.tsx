import { createFileRoute } from "@tanstack/react-router";
import { MorePageConnector } from "../../pages/more/index.tsx";

export const Route = createFileRoute("/_authenticated/more")({
  component: MorePageConnector,
});
