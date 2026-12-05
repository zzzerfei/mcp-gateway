// Registry tool list. The shell needs its length for the health chip, and the
// catalog page (B4b) will reuse the same cache entry.

import { useQuery } from "@tanstack/react-query";
import { api } from "./client.ts";
import type { ToolDto } from "./types.ts";

export const toolsKeys = {
  all: ["tools"] as const,
  list: () => [...toolsKeys.all, "list"] as const,
};

export function useTools() {
  return useQuery({
    queryKey: toolsKeys.list(),
    queryFn: ({ signal }) => api.get<ToolDto[]>("/tools", { signal }),
    staleTime: 30_000,
  });
}
