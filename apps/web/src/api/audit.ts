// Audit ledger queries.

import { useQuery } from "@tanstack/react-query";
import { api } from "./client.ts";
import type { AuditEntryDto } from "./types.ts";

export const auditKeys = {
  all: ["audit"] as const,
  recent: (limit: number) => [...auditKeys.all, "recent", limit] as const,
};

export function useRecentAudit(limit = 20) {
  return useQuery({
    queryKey: auditKeys.recent(limit),
    queryFn: ({ signal }) => api.get<AuditEntryDto[]>(`/audit?limit=${limit}`, { signal }),
    staleTime: 10_000,
  });
}
