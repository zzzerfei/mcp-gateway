// Audit ledger queries.
//
// The list endpoint answers with one page plus aggregates over the filtered
// set, so the toolbar's "N 条 · 失败 N · 敏感 N" is not a count of the visible
// rows. The CSV export goes through the same filter object as the list: an
// export that quietly ignored the filters is a bug the reference project had
// to fix, and this file is where that discipline is enforced on the client.

import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { api } from "./client.ts";
import type { AuditPageDto } from "./types.ts";

export interface AuditListParams {
  page: number;
  limit: number;
  from?: number;
  to?: number;
  user?: string;
  tool?: string;
  event?: string;
  result?: string;
  q?: string;
}

function queryString(params: AuditListParams): string {
  const query = new URLSearchParams();
  query.set("page", String(params.page));
  query.set("limit", String(params.limit));
  if (params.from !== undefined) query.set("from", String(params.from));
  if (params.to !== undefined) query.set("to", String(params.to));
  if (params.user) query.set("user", params.user);
  if (params.tool) query.set("tool", params.tool);
  if (params.event) query.set("event", params.event);
  if (params.result) query.set("result", params.result);
  if (params.q) query.set("q", params.q);
  return query.toString();
}

export const auditKeys = {
  all: ["audit"] as const,
  page: (params: AuditListParams) => [...auditKeys.all, "page", params] as const,
  recent: (limit: number) => [...auditKeys.all, "recent", limit] as const,
};

export function useAuditPage(params: AuditListParams) {
  return useQuery({
    queryKey: auditKeys.page(params),
    queryFn: ({ signal }) => api.get<AuditPageDto>(`/audit?${queryString(params)}`, { signal }),
    staleTime: 10_000,
    // Paging keeps the previous rows visible instead of collapsing to a
    // skeleton, which makes the page feel like a table rather than a reload.
    placeholderData: keepPreviousData,
  });
}

/** The dashboard and the impact popover only need the newest rows. */
export function useRecentAudit(limit = 20) {
  return useQuery({
    queryKey: auditKeys.recent(limit),
    queryFn: async ({ signal }) =>
      (await api.get<AuditPageDto>(`/audit?limit=${limit}`, { signal })).items,
    staleTime: 10_000,
  });
}

/** Export URL mirrors exactly the list filters, minus pagination. */
function exportQueryString(params: Omit<AuditListParams, "page" | "limit">): string {
  const query = new URLSearchParams();
  if (params.from !== undefined) query.set("from", String(params.from));
  if (params.to !== undefined) query.set("to", String(params.to));
  if (params.user) query.set("user", params.user);
  if (params.tool) query.set("tool", params.tool);
  if (params.event) query.set("event", params.event);
  if (params.result) query.set("result", params.result);
  if (params.q) query.set("q", params.q);
  return query.toString();
}

export interface AuditExport {
  csv: string;
  filename: string;
}

export function useExportAudit() {
  return useMutation({
    mutationFn: async (params: Omit<AuditListParams, "page" | "limit">): Promise<AuditExport> =>
      api.text(`/audit/export?${exportQueryString(params)}`).then((csv) => ({
        csv,
        filename: `audit-${Date.now()}.csv`,
      })),
  });
}
