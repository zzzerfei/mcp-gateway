// Gateway health for the topbar chip.
//
// Polling is deliberate: the chip answers "is it up right now", and a stale
// answer would be worse than no chip. The request is unguarded on the API, but
// the shell only renders it for a signed-in user.

import { useQuery } from "@tanstack/react-query";
import { api } from "./client.ts";
import type { HealthDto } from "./types.ts";

export const healthKeys = {
  all: ["health"] as const,
};

export function useHealth() {
  return useQuery({
    queryKey: healthKeys.all,
    queryFn: ({ signal }) => api.get<HealthDto>("/health", { signal }),
    refetchInterval: 30_000,
    retry: false,
    staleTime: 10_000,
  });
}
