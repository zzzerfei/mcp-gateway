// Change-log queries.
//
// The change ledger is the trust floor for every admin write: before/after
// snapshots are what make rollback possible. The permissions page reads it to
// find the id of the change it just applied (the save endpoint reports the
// preview but not the change id), and the tools page reads it to know which
// tools currently carry an override — GET /api/tools does not expose overrides.

import { queryOptions, useQuery } from "@tanstack/react-query";
import { api } from "./client.ts";
import type { ChangeDto } from "./types.ts";

export const changesKeys = {
  all: ["changes"] as const,
  list: (targetType: string | undefined, limit: number) =>
    [...changesKeys.all, "list", targetType ?? "all", limit] as const,
};

export function changesQueryOptions(targetType?: string, limit = 50) {
  const params = new URLSearchParams();
  if (targetType) params.set("targetType", targetType);
  params.set("limit", String(limit));
  return queryOptions({
    queryKey: changesKeys.list(targetType, limit),
    queryFn: ({ signal }) => api.get<ChangeDto[]>(`/changes?${params.toString()}`, { signal }),
    staleTime: 10_000,
  });
}

export function useChanges(targetType?: string, limit = 50) {
  return useQuery(changesQueryOptions(targetType, limit));
}
