// Settings queries. The API whitelists the writable keys and applies rbac.mode
// without a restart, so the permissions page can flip enforce/observe live.

import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./client.ts";
import type { SettingMutationResponse, SettingsDto } from "./types.ts";

export const settingsKeys = {
  all: ["settings"] as const,
};

export function settingsQueryOptions() {
  return queryOptions({
    queryKey: settingsKeys.all,
    queryFn: ({ signal }) => api.get<SettingsDto>("/settings", { signal }),
    staleTime: 15_000,
  });
}

export function useSettings() {
  return useQuery(settingsQueryOptions());
}

export function useSetSetting() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { key: string; value: string }) =>
      api.put<SettingMutationResponse>(`/settings/${encodeURIComponent(input.key)}`, {
        value: input.value,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: settingsKeys.all });
      // rbac.mode feeds the dashboard's shadow-mode counters.
      void queryClient.invalidateQueries({ queryKey: ["stats"] });
    },
  });
}
