// Registry tool list and per-tool admin overrides.
//
// GET /api/tools returns enabled tools with their effective description; it
// does not expose overrides. The catalog derives "已覆写" + the tool-level rate
// limit from the change ledger (api/changes.ts), which records every override
// patch, and invalidates that ledger after each write.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./client.ts";
import type { CallToolResponse, ToolDto } from "./types.ts";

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

export interface ToolOverrideInput {
  description?: string | null;
  enabled?: boolean;
  rateQpm?: number | null;
}

export interface CallToolInput {
  name: string;
  arguments: Record<string, unknown>;
}

export function useCallTool() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CallToolInput) =>
      api.post<CallToolResponse>(`/tools/${encodeURIComponent(input.name)}/call`, {
        arguments: input.arguments,
      }),
    onSuccess: () => {
      // A call writes audit + metrics and can move the breaker, but it never
      // changes the tool snapshot. Refresh the read models that do move.
      void queryClient.invalidateQueries({ queryKey: ["audit"] });
      void queryClient.invalidateQueries({ queryKey: ["stats"] });
      void queryClient.invalidateQueries({ queryKey: ["breaker"] });
    },
  });
}

export function useOverrideTool() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; patch: ToolOverrideInput }) =>
      api.post<{ ok: boolean }>(`/tools/${encodeURIComponent(input.name)}/override`, input.patch),
    onSuccess: () => {
      // Enabling/disabling changes the catalog, the shell's tool count, the
      // RBAC matrix columns and the audit trail of overrides.
      void queryClient.invalidateQueries({ queryKey: toolsKeys.all });
      void queryClient.invalidateQueries({ queryKey: ["health"] });
      void queryClient.invalidateQueries({ queryKey: ["permissions"] });
      void queryClient.invalidateQueries({ queryKey: ["changes"] });
    },
  });
}
