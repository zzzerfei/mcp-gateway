import { can, isAdminRole } from "@app/shared";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ToolsPage } from "../../pages/tools/index.tsx";

// Filters live in the query string so a filtered catalog can be shared and
// survives a refresh (frontend-architecture.md: 筛选状态放 query string).
export const Route = createFileRoute("/_authenticated/tools")({
  validateSearch: (search: Record<string, unknown>) => ({
    q: typeof search.q === "string" && search.q ? search.q : undefined,
    upstream: typeof search.upstream === "string" && search.upstream ? search.upstream : undefined,
    overridden: search.overridden === true || search.overridden === "true" ? true : undefined,
  }),
  component: ToolsRoute,
});

function ToolsRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { session } = Route.useRouteContext();
  const role = isAdminRole(session.adminRole) ? session.adminRole : "viewer";

  return (
    <ToolsPage
      canWrite={can(role, "tools:write")}
      search={{
        q: search.q ?? "",
        upstream: search.upstream ?? "",
        overridden: search.overridden === true,
      }}
      onSearchChange={(next) => {
        void navigate({
          to: "/tools",
          search: {
            q: next.q || undefined,
            upstream: next.upstream || undefined,
            overridden: next.overridden || undefined,
          },
          replace: true,
        });
      }}
    />
  );
}
