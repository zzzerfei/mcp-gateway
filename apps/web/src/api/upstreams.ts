// Upstream registry queries.

import { useQuery } from "@tanstack/react-query";
import { api } from "./client.ts";
import type { UpstreamDto } from "./types.ts";

export const upstreamsKeys = {
  all: ["upstreams"] as const,
  list: () => [...upstreamsKeys.all, "list"] as const,
};

export function useUpstreams() {
  return useQuery({
    queryKey: upstreamsKeys.list(),
    queryFn: ({ signal }) => api.get<UpstreamDto[]>("/upstreams", { signal }),
    staleTime: 15_000,
  });
}
