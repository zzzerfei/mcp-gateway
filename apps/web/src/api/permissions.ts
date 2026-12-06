// Permission (RBAC) queries and mutations.
//
// Two API behaviours shape this file:
//   - A rule save returns `{ ok, preview }` but not the change id. Callers that
//     need rollback look the id up in the change log after the save, which is
//     why a save invalidates `changes`.
//   - Preview is computed by the same first-match function as list/call, so
//     the page can show "preview is what you get" without a second filter.

import {
  queryOptions,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { api } from "./client.ts";
import type { PermissionPreviewDto, RoleDto, RoleRuleDto, RulesMutationResponse } from "./types.ts";

export const permissionsKeys = {
  all: ["permissions"] as const,
  roles: () => [...permissionsKeys.all, "roles"] as const,
  rules: (role: string) => [...permissionsKeys.all, "rules", role] as const,
};

export function rolesQueryOptions() {
  return queryOptions({
    queryKey: permissionsKeys.roles(),
    queryFn: ({ signal }) => api.get<RoleDto[]>("/roles", { signal }),
    staleTime: 30_000,
  });
}

export function useRoles() {
  return useQuery(rolesQueryOptions());
}

export function roleRulesQueryOptions(role: string) {
  return queryOptions({
    queryKey: permissionsKeys.rules(role),
    queryFn: ({ signal }) =>
      api.get<RoleRuleDto[]>(`/roles/${encodeURIComponent(role)}/rules`, { signal }),
    staleTime: 15_000,
  });
}

export function useRoleRules(role: string | null) {
  return useQuery({ ...roleRulesQueryOptions(role ?? ""), enabled: Boolean(role) });
}

/**
 * Every role's rules, for the catalog's impact badges. Roles are few (built-in
 * plus what an operator adds), so fetching each rule list in parallel is
 * cheaper than inventing a new aggregate endpoint.
 */
export function useAllRoleRules(): {
  rulesByRole: Record<string, RoleRuleDto[]>;
  loading: boolean;
  error: unknown;
} {
  const roles = useRoles();
  const results = useQueries({
    queries: (roles.data ?? []).map((role) => roleRulesQueryOptions(role.name)),
  });

  const rulesByRole: Record<string, RoleRuleDto[]> = {};
  for (const [index, role] of (roles.data ?? []).entries()) {
    rulesByRole[role.name] = results[index]?.data ?? [];
  }

  return {
    rulesByRole,
    loading: roles.isPending || results.some((result) => result.isPending),
    error: roles.error ?? results.find((result) => result.error)?.error ?? null,
  };
}

export interface RuleInput {
  effect: "allow" | "deny";
  pattern: string;
  memo?: string;
}

function invalidateAfterRoleWrite(queryClient: ReturnType<typeof useQueryClient>): void {
  void queryClient.invalidateQueries({ queryKey: permissionsKeys.all });
  // Role CRUD writes a change-log row too.
  void queryClient.invalidateQueries({ queryKey: ["changes"] });
}

/** Owner-only custom-role creation; built-in and duplicate names 409/400. */
export function useCreateRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; description?: string }) =>
      api.post<RoleDto>("/roles", input),
    onSuccess: () => invalidateAfterRoleWrite(queryClient),
  });
}

/** Owner-only; the backend refuses built-ins and roles still used by keys. */
export function useDeleteRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => api.del(`/roles/${encodeURIComponent(name)}`),
    onSuccess: () => invalidateAfterRoleWrite(queryClient),
  });
}

export function usePreviewRules() {
  return useMutation({
    mutationFn: (input: { role: string; rules: RuleInput[] }) =>
      api.post<PermissionPreviewDto>("/permissions/preview", input),
  });
}

/**
 * A rules write moves three other caches: the catalog badges (derived from
 * rules), the change log (this write is a new row), and the stats overview
 * (rbac mode / shadow counts). Listing them here keeps every caller honest.
 */
function invalidateAfterRulesWrite(queryClient: ReturnType<typeof useQueryClient>): void {
  void queryClient.invalidateQueries({ queryKey: permissionsKeys.all });
  void queryClient.invalidateQueries({ queryKey: ["tools"] });
  void queryClient.invalidateQueries({ queryKey: ["changes"] });
  void queryClient.invalidateQueries({ queryKey: ["stats"] });
}

/** The save endpoint is shared by dry-run and apply; callers choose with dryRun. */
export function useSaveRules(role: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { rules: RuleInput[]; dryRun: boolean }) =>
      api.put<RulesMutationResponse>(`/roles/${encodeURIComponent(role)}/rules`, input),
    onSuccess: (response) => {
      // A dry run never writes, so invalidating on it would be a lie that
      // happens to be harmless — keep it out.
      if (response.ok && !response.dryRun) invalidateAfterRulesWrite(queryClient);
    },
  });
}

export function useRollbackRules(role: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (changeId: number) =>
      api.post<RulesMutationResponse>(`/roles/${encodeURIComponent(role)}/rules/rollback`, {
        changeId,
      }),
    onSuccess: (response) => {
      if (response.ok) invalidateAfterRulesWrite(queryClient);
    },
  });
}
