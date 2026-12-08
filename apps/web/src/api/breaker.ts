// Circuit-breaker queries.
//
// State and history are separate resources: the cards care about "right now"
// and refresh independently from the paged event table. Both are read-only —
// the breaker opens from the data plane's failure path, never from the console.

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api } from "./client.ts";
import type { BreakerEventPageDto, BreakerStateDto, BreakerStateResponseDto } from "./types.ts";

export const breakerKeys = {
  all: ["breaker"] as const,
  state: () => [...breakerKeys.all, "state"] as const,
  events: (params: BreakerEventsListParams) => [...breakerKeys.all, "events", params] as const,
};

export interface BreakerEventsListParams {
  page: number;
  limit: number;
  upstream?: string;
  state?: BreakerStateDto;
  from?: number;
}

function eventsQueryString(params: BreakerEventsListParams): string {
  const query = new URLSearchParams();
  query.set("page", String(params.page));
  query.set("limit", String(params.limit));
  if (params.upstream) query.set("upstream", params.upstream);
  if (params.state) query.set("state", params.state);
  if (params.from !== undefined) query.set("from", String(params.from));
  return query.toString();
}

export function useBreakerState() {
  return useQuery({
    queryKey: breakerKeys.state(),
    queryFn: ({ signal }) => api.get<BreakerStateResponseDto>("/breaker-state", { signal }),
    staleTime: 10_000,
    // The upstream page merges this into the composite status; keep it in step
    // with useUpstreams' 30s poll.
    refetchInterval: 30_000,
  });
}

/** One filtered page; keeps prior rows visible while paging. */
export function useBreakerEvents(params: BreakerEventsListParams) {
  return useQuery({
    queryKey: breakerKeys.events(params),
    queryFn: ({ signal }) =>
      api.get<BreakerEventPageDto>(`/breaker-events?${eventsQueryString(params)}`, { signal }),
    staleTime: 10_000,
    placeholderData: keepPreviousData,
  });
}
