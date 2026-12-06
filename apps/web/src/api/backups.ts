// Backup history and the manual trigger.
//
// The list and the summary tiles come from one response so the header cannot
// describe a different snapshot than the table. There is no schedule endpoint:
// the Dec 5 spec puts the automatic backup cron out of scope.

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./client.ts";
import type { BackupDto, BackupPageDto } from "./types.ts";

export const backupsKeys = {
  all: ["backups"] as const,
  page: (page: number, limit: number) => [...backupsKeys.all, "page", page, limit] as const,
};

export function useBackups(page: number, limit: number) {
  return useQuery({
    queryKey: backupsKeys.page(page, limit),
    queryFn: ({ signal }) =>
      api.get<BackupPageDto>(`/backups?page=${page}&limit=${limit}`, { signal }),
    staleTime: 10_000,
    placeholderData: keepPreviousData,
  });
}

/** A manual dump is synchronous on the server; success invalidates history. */
export function useManualBackup() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<BackupDto>("/backups", {}),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: backupsKeys.all });
    },
  });
}
