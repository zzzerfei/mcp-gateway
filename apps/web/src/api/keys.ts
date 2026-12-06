// API-key queries and mutations. The list never contains a hash (the backend
// guarantees it), so there is nothing to sanitise here.
//
// Every key write also writes a change-log row, so the mutations invalidate
// `changes` too. Skipping it would leave the changes page silently behind —
// the same failure mode the upstream/tool writes already avoid.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./client.ts";
import type { ApiKeyDto, IssuedKeyResponse } from "./types.ts";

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

function invalidateAfterKeyWrite(queryClient: ReturnType<typeof useQueryClient>): void {
  void queryClient.invalidateQueries({ queryKey: keysKeys.all });
  void queryClient.invalidateQueries({ queryKey: ["changes"] });
}

export interface IssueKeyInput {
  name: string;
  toolRole: string;
  /** Omitted = issue for the caller; owner/admin may bind another user. */
  userId?: number;
  expiresInDays?: number | null;
}

export function useIssueKey() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: IssueKeyInput) => api.post<IssuedKeyResponse>("/keys", input),
    onSuccess: () => invalidateAfterKeyWrite(queryClient),
  });
}

export function useRotateKey() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: number; graceMs: number }) =>
      api.post<IssuedKeyResponse | null>(`/keys/${input.id}/rotate`, { graceMs: input.graceMs }),
    onSuccess: () => invalidateAfterKeyWrite(queryClient),
  });
}

export type RevokeReason = "leave" | "leak" | "rotate" | "other";

export function useRevokeKey() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: number; reason: RevokeReason }) =>
      api.post<{ ok: boolean }>(`/keys/${input.id}/revoke`, { reason: input.reason }),
    onSuccess: () => invalidateAfterKeyWrite(queryClient),
  });
}
