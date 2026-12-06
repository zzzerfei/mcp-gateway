import { createFileRoute } from "@tanstack/react-router";
import { UpstreamsPage } from "../../pages/upstreams/index.tsx";

export const Route = createFileRoute("/_authenticated/upstreams")({
  component: UpstreamsPage,
});
