// Upstream registry queries and mutations.
//
// Registering and "refreshing tools" are the same endpoint: POST /api/upstreams
// performs the SSRF check, fetches tools/list and replaces the snapshot. An
// edit is therefore an upsert, and a soft-offline upstream is brought back by
// posting it again with its stored url/sensitivity.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./client.ts";
import type { RegisterUpstreamResponse, UpstreamDto } from "./types.ts";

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

export interface UpstreamInput {
  name: string;
  url: string;
  sensitivity: "normal" | "high";
}

/**
 * A registry write touches every view that derives from it: the upstream list,
 * the catalog snapshot and its counts, the shell's health chip, the RBAC matrix
 * (its columns are tool names), the change ledger and the report aggregates.
 */
function invalidateAfterUpstreamWrite(queryClient: ReturnType<typeof useQueryClient>): void {
  void queryClient.invalidateQueries({ queryKey: upstreamsKeys.all });
  void queryClient.invalidateQueries({ queryKey: ["tools"] });
  void queryClient.invalidateQueries({ queryKey: ["health"] });
  void queryClient.invalidateQueries({ queryKey: ["permissions"] });
  void queryClient.invalidateQueries({ queryKey: ["changes"] });
  void queryClient.invalidateQueries({ queryKey: ["stats"] });
}

export function useRegisterUpstream() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpstreamInput) => api.post<RegisterUpstreamResponse>("/upstreams", input),
    onSuccess: () => invalidateAfterUpstreamWrite(queryClient),
  });
}

export function useDisableUpstream() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => api.del(`/upstreams/${encodeURIComponent(name)}`),
    onSuccess: () => invalidateAfterUpstreamWrite(queryClient),
  });
}
