// Pure filter logic for the user directory.
//
// Kept out of the component so the combinations (query × role × status) run in
// node in milliseconds; the story only needs to prove that the filtered list
// is what actually renders.

import type { ControlRole, UserKind, UserStatus } from "../../../api/types.ts";

/** owner can write; admin sees the same list read-only; readonly is the fallback. */
export type UserDirectoryVariant = "owner" | "admin" | "readonly";

export interface UserDirectoryUser {
  id: number;
  email: string;
  adminRole: ControlRole;
  toolRole: string;
  kind: UserKind;
  isDemo: boolean;
  status: UserStatus;
  /** Used to remount the detail panel after an edit, resetting its draft. */
  updatedAt?: number;
}

export type UserRoleFilter = ControlRole | "all";
export type UserStatusFilter = UserStatus | "all";

export interface UserDirectoryFilters {
  query: string;
  adminRole: UserRoleFilter;
  status: UserStatusFilter;
}

export const EMPTY_USER_FILTERS: UserDirectoryFilters = {
  query: "",
  adminRole: "all",
  status: "all",
};

export function hasUserFilters(filters: UserDirectoryFilters): boolean {
  return filters.query.trim().length > 0 || filters.adminRole !== "all" || filters.status !== "all";
}

export function filterUsers(
  users: readonly UserDirectoryUser[],
  filters: UserDirectoryFilters,
): UserDirectoryUser[] {
  const query = filters.query.trim().toLowerCase();

  return users.filter((user) => {
    if (query && !user.email.toLowerCase().includes(query)) return false;
    if (filters.adminRole !== "all" && user.adminRole !== filters.adminRole) return false;
    if (filters.status !== "all" && user.status !== filters.status) return false;
    return true;
  });
}
