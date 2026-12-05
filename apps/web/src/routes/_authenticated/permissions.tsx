import { createFileRoute } from "@tanstack/react-router";
import { PermissionsPage } from "../../pages/permissions/index.tsx";

export const Route = createFileRoute("/_authenticated/permissions")({
  component: PermissionsPage,
});
