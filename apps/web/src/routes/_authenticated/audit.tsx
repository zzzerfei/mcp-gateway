import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AuditPage } from "../../pages/audit/index.tsx";
import {
  DEFAULT_AUDIT_FILTER,
  type AuditFilterState,
  type AuditRange,
  type AuditResultFilter,
} from "../../pages/audit/audit-ledger/map.ts";

const RANGES: AuditRange[] = ["1h", "24h", "7d", "all"];
const RESULTS: AuditResultFilter[] = ["success", "forbidden", "busy", "timeout", "observe"];

function stringOrUndefined(value: unknown): string | undefined {
  return typeof value === "string" && value ? value : undefined;
}

interface AuditSearch {
  q?: string;
  user?: string;
  tool?: string;
  event?: "tool_call" | "rbac_would_forbid";
  result?: AuditResultFilter;
  range?: AuditRange;
  page?: number;
}

// Filters live in the query string so a filtered ledger can be shared and
// survives a refresh (frontend-architecture.md). Invalid values fall back to
// "unset" rather than throwing: a stale bookmark should still render the page.
export const Route = createFileRoute("/_authenticated/audit")({
  validateSearch: (search: Record<string, unknown>): AuditSearch => {
    const page = Number(search.page);
    const range = stringOrUndefined(search.range);
    const result = stringOrUndefined(search.result);
    const event = stringOrUndefined(search.event);

    return {
      q: stringOrUndefined(search.q),
      user: stringOrUndefined(search.user),
      tool: stringOrUndefined(search.tool),
      event: event === "tool_call" || event === "rbac_would_forbid" ? event : undefined,
      result: RESULTS.includes(result as AuditResultFilter)
        ? (result as AuditResultFilter)
        : undefined,
      range: RANGES.includes(range as AuditRange) ? (range as AuditRange) : undefined,
      page: Number.isInteger(page) && page > 0 ? page : undefined,
    };
  },
  component: AuditRoute,
});

function AuditRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate();

  const filter: AuditFilterState = {
    q: search.q ?? DEFAULT_AUDIT_FILTER.q,
    user: search.user ?? DEFAULT_AUDIT_FILTER.user,
    tool: search.tool ?? DEFAULT_AUDIT_FILTER.tool,
    event: search.event ?? "",
    result: search.result ?? "",
    range: search.range ?? DEFAULT_AUDIT_FILTER.range,
    page: search.page ?? 1,
  };

  const apply = (next: AuditFilterState) => {
    void navigate({
      to: "/audit",
      search: {
        q: next.q || undefined,
        user: next.user || undefined,
        tool: next.tool || undefined,
        event: next.event || undefined,
        result: next.result || undefined,
        range: next.range === DEFAULT_AUDIT_FILTER.range ? undefined : next.range,
        page: next.page > 1 ? next.page : undefined,
      },
      replace: true,
    });
  };

  return <AuditPage search={filter} onSearchChange={apply} />;
}
