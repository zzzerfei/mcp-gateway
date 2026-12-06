// Dashboard/report statistics.
//
// Overview and timeseries share a prefix so the shell's refresh can invalidate
// both with one key; they remain separate queries because the chart can load
// independently of the metric cards.

import { useQuery } from "@tanstack/react-query";
import { api } from "./client.ts";
import type { StatsOverview, TimeseriesPoint } from "./types.ts";

export const statsKeys = {
  all: ["stats"] as const,
  overview: (days: number) => [...statsKeys.all, "overview", days] as const,
  timeseries: (days: number, bucket: "hour" | "day") =>
    [...statsKeys.all, "timeseries", days, bucket] as const,
};

export function useStatsOverview(days = 1) {
  return useQuery({
    queryKey: statsKeys.overview(days),
    queryFn: ({ signal }) => api.get<StatsOverview>(`/stats/overview?days=${days}`, { signal }),
    staleTime: 15_000,
  });
}

export function useTimeseries(days = 1, bucket: "hour" | "day" = "hour") {
  return useQuery({
    queryKey: statsKeys.timeseries(days, bucket),
    queryFn: ({ signal }) =>
      api.get<TimeseriesPoint[]>(`/stats/timeseries?days=${days}&bucket=${bucket}`, { signal }),
    staleTime: 15_000,
  });
}
