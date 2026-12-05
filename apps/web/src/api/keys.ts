// API-key queries. The list never contains a hash (the backend guarantees it),
// so there is nothing to sanitise here.

import { useQuery } from "@tanstack/react-query";
import { api } from "./client.ts";
import type { ApiKeyDto } from "./types.ts";

export const keysKeys = {
  all: ["keys"] as const,
  list: () => [...keysKeys.all, "list"] as const,
};

export function useKeys() {
  return useQuery({
    queryKey: keysKeys.list(),
    queryFn: ({ signal }) => api.get<ApiKeyDto[]>("/keys", { signal }),
    staleTime: 15_000,
  });
}
