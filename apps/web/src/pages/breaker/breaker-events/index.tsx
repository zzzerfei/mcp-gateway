// Breaker events connector — this module's only fetch point.
//
// The range is an interval from "now"; freeze the lower bound per range so
// paging and refetching do not silently move the window between requests (the
// same rule the audit ledger follows).

import { useMemo } from "react";
import { useBreakerEvents, type BreakerEventsListParams } from "../../../api/breaker.ts";
import { ApiRequestError } from "../../../api/client.ts";
import { BreakerEventsTable } from "./BreakerEventsTable.tsx";
import {
  BREAKER_PAGE_SIZE,
  rangeToFrom,
  toEventRow,
  type BreakerFilterState,
  type BreakerRange,
} from "../format.ts";

function errorText(error: unknown): string {
  return error instanceof ApiRequestError || error instanceof Error
    ? error.message
    : "请求失败，请稍后重试";
}

export interface BreakerEventsConnectorProps {
  search: BreakerFilterState;
  onSearchChange: (next: BreakerFilterState) => void;
}

export function BreakerEventsConnector({ search, onSearchChange }: BreakerEventsConnectorProps) {
  const from = useMemo(() => rangeToFrom(search.range), [search.range]);
  const params: BreakerEventsListParams = useMemo(
    () => ({
      page: search.page,
      limit: BREAKER_PAGE_SIZE,
      upstream: search.upstream || undefined,
      state: search.state || undefined,
      from,
    }),
    [search.page, from, search.upstream, search.state],
  );

  const events = useBreakerEvents(params);
  const rows = useMemo(() => (events.data?.items ?? []).map(toEventRow), [events.data]);

  const handleRangeChange = (range: BreakerRange) => onSearchChange({ ...search, range, page: 1 });

  return (
    <BreakerEventsTable
      filter={search}
      onApply={onSearchChange}
      onRangeChange={handleRangeChange}
      onPageChange={(page) => onSearchChange({ ...search, page })}
      onRefresh={() => void events.refetch()}
      rows={rows}
      page={events.data}
      loading={events.isPending}
      error={events.error ? errorText(events.error) : null}
    />
  );
}
