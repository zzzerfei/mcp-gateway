// The control-plane authorization matrix. ONE definition, imported by both the
// API guard and the web navigation/action gating.
//
// Pure data and functions: no runtime dependency, no React, no node builtins.
// The server is the enforcement point; the web copy exists so a missing button
// and a 403 can never disagree about who is allowed to do what.

export type AdminRole = "owner" | "admin" | "viewer";

/** Every capability a control-plane route can require. */
export type AdminAction =
  | "users:read"
  | "users:write"
  | "roles:read"
  | "roles:write"
  | "rbac:read"
  | "rbac:write"
  | "settings:read"
  | "settings:write"
  | "backups:read"
  | "backups:write"
  | "upstreams:read"
  | "upstreams:write"
  | "tools:read"
  | "tools:write"
  | "tools:call"
  | "keys:read"
  | "keys:issue"
  | "keys:revoke"
  | "keys:rotate"
  | "audit:read"
  | "stats:read"
  | "changes:read"
  | "breaker:read";

/** Exhaustive list, for tests and for building navigation filters. */
export const ADMIN_ACTIONS: readonly AdminAction[] = [
  "users:read",
  "users:write",
  "roles:read",
  "roles:write",
  "rbac:read",
  "rbac:write",
  "settings:read",
  "settings:write",
  "backups:read",
  "backups:write",
  "upstreams:read",
  "upstreams:write",
  "tools:read",
  "tools:write",
  "tools:call",
  "keys:read",
  "keys:issue",
  "keys:revoke",
  "keys:rotate",
  "audit:read",
  "stats:read",
  "changes:read",
  "breaker:read",
];

const READ_ACTIONS: readonly AdminAction[] = [
  "roles:read",
  "rbac:read",
  "settings:read",
  "backups:read",
  "upstreams:read",
  "tools:read",
  "keys:read",
  "audit:read",
  "stats:read",
  "changes:read",
  "breaker:read",
];

// Admin-only reads. The user list is not part of the viewer's read-only console.
const ADMIN_READS: readonly AdminAction[] = ["users:read"];

// Day-to-day operation of the gateway: upstreams, tools and keys.
const RUNTIME_WRITES: readonly AdminAction[] = [
  "upstreams:write",
  "tools:write",
  "tools:call",
  "keys:issue",
  "keys:revoke",
  "keys:rotate",
];

const GRANTS: Record<AdminRole, ReadonlySet<AdminAction>> = {
  owner: new Set(ADMIN_ACTIONS),
  admin: new Set([...READ_ACTIONS, ...ADMIN_READS, ...RUNTIME_WRITES]),
  // A viewer may revoke its OWN key (the service checks ownership); issuing and
  // rotating stay closed because those mint or extend credentials.
  viewer: new Set([...READ_ACTIONS, "keys:revoke"]),
};

export function can(role: AdminRole, action: AdminAction): boolean {
  // The runtime lookup also covers values that slipped past the type system
  // (a stale DB row, a hand-edited token): an unknown role gets nothing.
  return GRANTS[role]?.has(action) ?? false;
}

/**
 * Whether an actor may hand out a key bound to `targetToolRole`.
 * Owner can grant any data-plane role; admin cannot grant the fully privileged
 * `admin` tool role; viewer cannot issue keys at all.
 */
export function canGrantToolRole(actorRole: AdminRole, targetToolRole: string): boolean {
  if (!targetToolRole) return false;
  if (actorRole === "owner") return true;
  if (actorRole === "admin") return targetToolRole !== "admin";
  return false;
}

export function isAdminRole(value: string): value is AdminRole {
  return value === "owner" || value === "admin" || value === "viewer";
}
