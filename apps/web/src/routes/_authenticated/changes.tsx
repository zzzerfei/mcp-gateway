import { can, isAdminRole } from "@app/shared";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ChangesPage } from "../../pages/changes/index.tsx";
import {
  DEFAULT_CHANGE_FILTER,
  type ChangeActionFilter,
  type ChangeFilterState,
  type ChangeObjectFilter,
  type ChangeRange,
} from "../../pages/changes/change-ledger/map.ts";

const OBJECT_TYPES: ChangeObjectFilter[] = [
  "role_rules",
  "api_key",
  "upstream",
  "tool_override",
  "settings",
];
const ACTIONS: ChangeActionFilter[] = ["create", "update", "revoke", "rollback", "disable"];
const RANGES: ChangeRange[] = ["24h", "7d", "30d", "all"];

function stringOrUndefined(value: unknown): string | undefined {
  return typeof value === "string" && value ? value : undefined;
}

interface ChangesSearch {
  actor?: string;
  objectType?: ChangeObjectFilter;
  action?: ChangeActionFilter;
  range?: ChangeRange;
  page?: number;
}

// Filters live in the query string so a filtered view is shareable and survives
// a refresh. Invalid values fall back to "unset" rather than throwing: a stale
// bookmark should still render the page.
export const Route = createFileRoute("/_authenticated/changes")({
  validateSearch: (search: Record<string, unknown>): ChangesSearch => {
    const objectType = stringOrUndefined(search.objectType);
    const action = stringOrUndefined(search.action);
    const range = stringOrUndefined(search.range);
    const page = Number(search.page);

    return {
      actor: stringOrUndefined(search.actor),
      objectType: OBJECT_TYPES.includes(objectType as ChangeObjectFilter)
        ? (objectType as ChangeObjectFilter)
        : undefined,
      action: ACTIONS.includes(action as ChangeActionFilter)
        ? (action as ChangeActionFilter)
        : undefined,
      range: RANGES.includes(range as ChangeRange) ? (range as ChangeRange) : undefined,
      page: Number.isInteger(page) && page > 0 ? page : undefined,
    };
  },
  component: ChangesRoute,
});

function ChangesRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { session } = Route.useRouteContext();
  const role = isAdminRole(session.adminRole) ? session.adminRole : "viewer";

  const filter: ChangeFilterState = {
    actor: search.actor ?? DEFAULT_CHANGE_FILTER.actor,
    objectType: search.objectType ?? DEFAULT_CHANGE_FILTER.objectType,
    action: search.action ?? DEFAULT_CHANGE_FILTER.action,
    range: search.range ?? DEFAULT_CHANGE_FILTER.range,
    page: search.page ?? 1,
  };

  const apply = (next: ChangeFilterState) => {
    void navigate({
      to: "/changes",
      search: {
        actor: next.actor || undefined,
        objectType: next.objectType || undefined,
        action: next.action || undefined,
        range: next.range === DEFAULT_CHANGE_FILTER.range ? undefined : next.range,
        page: next.page > 1 ? next.page : undefined,
      },
      replace: true,
    });
  };

  return (
    <ChangesPage search={filter} onSearchChange={apply} canRollback={can(role, "rbac:write")} />
  );
}
