// Change-log queries.
//
// The change ledger is the trust floor for every admin write: before/after
// snapshots are what make rollback possible. The permissions page reads it to
// find the id of the change it just applied (the save endpoint reports the
// preview but not the change id), and the tools page reads it to know which
// tools currently carry an override — GET /api/tools does not expose overrides.
//
// The endpoint now pages and filters. `changesQueryOptions` keeps the old
// "newest N records" shape for those two callers by selecting `items`, while
// the ops page uses `useChangesPage` for the full envelope.

import { keepPreviousData, queryOptions, useQuery } from "@tanstack/react-query";
import { api } from "./client.ts";
import type { ChangeDto, ChangePageDto } from "./types.ts";

export interface ChangesListParams {
  page: number;
  limit: number;
  actor?: string;
  targetType?: string;
  action?: string;
  from?: number;
  to?: number;
}

function queryString(params: ChangesListParams): string {
  const query = new URLSearchParams();
  query.set("page", String(params.page));
  query.set("limit", String(params.limit));
  if (params.actor) query.set("actor", params.actor);
  if (params.targetType) query.set("targetType", params.targetType);
  if (params.action) query.set("action", params.action);
  if (params.from !== undefined) query.set("from", String(params.from));
  if (params.to !== undefined) query.set("to", String(params.to));
  return query.toString();
}

export const changesKeys = {
  all: ["changes"] as const,
  list: (targetType: string | undefined, limit: number) =>
    [...changesKeys.all, "list", targetType ?? "all", limit] as const,
  page: (params: ChangesListParams) => [...changesKeys.all, "page", params] as const,
};

/** Newest records, the shape permissions/tools already consume. */
export function changesQueryOptions(targetType?: string, limit = 50) {
  const params = new URLSearchParams();
  if (targetType) params.set("targetType", targetType);
  params.set("limit", String(limit));
  return queryOptions({
    queryKey: changesKeys.list(targetType, limit),
    queryFn: async ({ signal }): Promise<ChangeDto[]> => {
      const page = await api.get<ChangePageDto>(`/changes?${params.toString()}`, { signal });
      return page.items;
    },
    staleTime: 10_000,
  });
}

export function useChanges(targetType?: string, limit = 50) {
  return useQuery(changesQueryOptions(targetType, limit));
}

/** One filtered page plus the total; keeps prior rows visible while paging. */
export function useChangesPage(params: ChangesListParams) {
  return useQuery({
    queryKey: changesKeys.page(params),
    queryFn: ({ signal }) => api.get<ChangePageDto>(`/changes?${queryString(params)}`, { signal }),
    staleTime: 10_000,
    placeholderData: keepPreviousData,
  });
}
