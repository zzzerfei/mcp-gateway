import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { BackupsPage } from "../../pages/backups/index.tsx";

interface BackupsSearch {
  page?: number;
}

// Pagination is URL state so a specific history page is shareable and survives
// a refresh. An invalid value falls back to page 1 instead of throwing.
export const Route = createFileRoute("/_authenticated/backups")({
  validateSearch: (search: Record<string, unknown>): BackupsSearch => {
    const page = Number(search.page);
    return { page: Number.isInteger(page) && page > 0 ? page : undefined };
  },
  component: BackupsRoute,
});

function BackupsRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { session } = Route.useRouteContext();

  return (
    <BackupsPage
      session={session}
      page={search.page ?? 1}
      onPageChange={(page) =>
        void navigate({
          to: "/backups",
          search: { page: page > 1 ? page : undefined },
          replace: true,
        })
      }
    />
  );
}
