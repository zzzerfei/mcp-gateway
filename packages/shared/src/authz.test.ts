import { describe, expect, it } from "vitest";
import {
  ADMIN_ACTIONS,
  type AdminAction,
  type AdminRole,
  can,
  canGrantToolRole,
  isAdminRole,
} from "./authz.ts";

// Expected sets are written out independently of the implementation so this
// file fails when the matrix drifts, not when the implementation is refactored.
const READ_ACTIONS: AdminAction[] = [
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

// Admin-only reads: the viewer's read-only console does not include the user list.
const ADMIN_READS: AdminAction[] = ["users:read"];

const RUNTIME_WRITES: AdminAction[] = [
  "upstreams:write",
  "tools:write",
  "tools:call",
  "keys:issue",
  "keys:revoke",
  "keys:rotate",
];

// User, role, RBAC, settings and backup changes are owner-only.
const OWNER_ONLY_WRITES: AdminAction[] = [
  "users:write",
  "roles:write",
  "rbac:write",
  "settings:write",
  "backups:write",
];

const ALL = [...READ_ACTIONS, ...ADMIN_READS, ...RUNTIME_WRITES, ...OWNER_ONLY_WRITES];
const ROLES: AdminRole[] = ["owner", "admin", "viewer"];

function expectExactly(role: AdminRole, allowed: AdminAction[]): void {
  for (const action of ALL) {
    expect(can(role, action), `${role} × ${action}`).toBe(allowed.includes(action));
  }
}

describe("控制面授权矩阵 · can(role, action)", () => {
  it("动作清单覆盖全部路由能力，且没有重复", () => {
    expect([...ADMIN_ACTIONS].sort()).toEqual([...ALL].sort());
    expect(new Set(ADMIN_ACTIONS).size).toBe(ADMIN_ACTIONS.length);
  });

  it("owner 拥有全部动作", () => {
    expectExactly("owner", ALL);
  });

  it("admin 拥有全部读 + 运行类写，不能改用户/角色/RBAC/设置/备份", () => {
    expectExactly("admin", [...READ_ACTIONS, ...ADMIN_READS, ...RUNTIME_WRITES]);
  });

  it("viewer 只读；唯一例外是撤销自己的 Key（所有权由服务层校验）", () => {
    expectExactly("viewer", [...READ_ACTIONS, "keys:revoke"]);
  });

  it("用户列表是 admin-only 读取：viewer 不能看", () => {
    expect(can("admin", "users:read")).toBe(true);
    expect(can("viewer", "users:read")).toBe(false);
  });

  it("未知角色一律拒绝", () => {
    expect(can("nobody" as AdminRole, "tools:read")).toBe(false);
    expect(can("nobody" as AdminRole, "keys:revoke")).toBe(false);
  });
});

describe("数据面 Key 的 toolRole 授予规则 · canGrantToolRole", () => {
  it("owner 可以授予任意 toolRole", () => {
    for (const role of ["admin", "support", "intern", "restricted", "custom-role"]) {
      expect(canGrantToolRole("owner", role), role).toBe(true);
    }
  });

  it("admin 可以授予除 admin 外的任意 toolRole", () => {
    expect(canGrantToolRole("admin", "admin")).toBe(false);
    for (const role of ["support", "intern", "restricted", "custom-role"]) {
      expect(canGrantToolRole("admin", role), role).toBe(true);
    }
  });

  it("viewer 不能授予任何 toolRole", () => {
    for (const role of ["admin", "support", "intern", "restricted", "custom-role"]) {
      expect(canGrantToolRole("viewer", role), role).toBe(false);
    }
  });

  it("空 toolRole 不是可授予的角色", () => {
    expect(canGrantToolRole("owner", "")).toBe(false);
    expect(canGrantToolRole("admin", "")).toBe(false);
  });
});

describe("角色字符串的类型守卫", () => {
  it("isAdminRole 只接受三个控制面角色", () => {
    expect(isAdminRole("owner")).toBe(true);
    expect(isAdminRole("admin")).toBe(true);
    expect(isAdminRole("viewer")).toBe(true);
    expect(isAdminRole("superuser")).toBe(false);
    expect(isAdminRole("")).toBe(false);
  });

  it("ROLES 常量与守卫一致", () => {
    expect(ROLES.every(isAdminRole)).toBe(true);
  });
});
