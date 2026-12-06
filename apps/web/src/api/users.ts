// User-management queries and mutations (owner writes, admin reads).
//
// Every user change is also a change-log row, and disabling a user invalidates
// that user's API keys, so both prefixes are refreshed together. Missing one
// would leave the Keys page silently showing credentials that no longer work.

import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./client.ts";
import type { ControlRole, UserDto, UserKind, UserStatus } from "./types.ts";

export const usersKeys = {
  all: ["users"] as const,
  list: () => [...usersKeys.all, "list"] as const,
};

export function usersQueryOptions() {
  return queryOptions({
    queryKey: usersKeys.list(),
    queryFn: ({ signal }) => api.get<UserDto[]>("/users", { signal }),
    staleTime: 15_000,
  });
}

/**
 * `enabled` lets the Keys page fetch the user picker only for owner/admin;
 * a viewer's GET /users is a 403 by design and must not fire.
 */
export function useUsers(enabled = true) {
  return useQuery({ ...usersQueryOptions(), enabled });
}

export interface CreateUserInput {
  email: string;
  adminRole: ControlRole;
  toolRole: string;
  kind: UserKind;
}

export interface UpdateUserInput {
  adminRole?: ControlRole;
  toolRole?: string;
  status?: UserStatus;
}

function invalidateAfterUserWrite(queryClient: ReturnType<typeof useQueryClient>): void {
  void queryClient.invalidateQueries({ queryKey: usersKeys.all });
  void queryClient.invalidateQueries({ queryKey: ["changes"] });
  // Deactivation invalidates the target's keys server-side; the list's
  // canManage/userEmail view must catch up too.
  void queryClient.invalidateQueries({ queryKey: ["keys"] });
}

export function useInviteUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateUserInput) => api.post<UserDto>("/users", input),
    onSuccess: () => invalidateAfterUserWrite(queryClient),
  });
}

export function useUpdateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: number; patch: UpdateUserInput }) =>
      api.patch<UserDto>(`/users/${input.id}`, input.patch),
    onSuccess: () => invalidateAfterUserWrite(queryClient),
  });
}
