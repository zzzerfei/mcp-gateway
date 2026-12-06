import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { BreakerPage } from "../../pages/breaker/index.tsx";
import {
  DEFAULT_BREAKER_FILTER,
  type BreakerEventStateFilter,
  type BreakerFilterState,
  type BreakerRange,
} from "../../pages/breaker/format.ts";

const RANGES: BreakerRange[] = ["7d", "30d"];
const STATES: Array<Exclude<BreakerEventStateFilter, "">> = ["open", "half-open", "closed"];

function stringOrUndefined(value: unknown): string | undefined {
  return typeof value === "string" && value ? value : undefined;
}

interface BreakerSearch {
  upstream?: string;
  state?: Exclude<BreakerEventStateFilter, "">;
  range?: BreakerRange;
  page?: number;
}

// Filters live in the query string so a filtered view can be shared and
// survives a refresh. Invalid values fall back to "unset" rather than throwing:
// a stale bookmark should still render the page.
export const Route = createFileRoute("/_authenticated/breaker")({
  validateSearch: (search: Record<string, unknown>): BreakerSearch => {
    const range = stringOrUndefined(search.range);
    const state = stringOrUndefined(search.state);
    const page = Number(search.page);

    return {
      upstream: stringOrUndefined(search.upstream),
      state: STATES.includes(state as Exclude<BreakerEventStateFilter, "">)
        ? (state as Exclude<BreakerEventStateFilter, "">)
        : undefined,
      range: RANGES.includes(range as BreakerRange) ? (range as BreakerRange) : undefined,
      page: Number.isInteger(page) && page > 0 ? page : undefined,
    };
  },
  component: BreakerRoute,
});

function BreakerRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate();

  const filter: BreakerFilterState = {
    upstream: search.upstream ?? DEFAULT_BREAKER_FILTER.upstream,
    state: search.state ?? DEFAULT_BREAKER_FILTER.state,
    range: search.range ?? DEFAULT_BREAKER_FILTER.range,
    page: search.page ?? 1,
  };

  const apply = (next: BreakerFilterState) => {
    void navigate({
      to: "/breaker",
      search: {
        upstream: next.upstream || undefined,
        state: next.state || undefined,
        range: next.range === DEFAULT_BREAKER_FILTER.range ? undefined : next.range,
        page: next.page > 1 ? next.page : undefined,
      },
      replace: true,
    });
  };

  return <BreakerPage search={filter} onSearchChange={apply} />;
}
