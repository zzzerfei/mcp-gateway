// Business layer.
//
// Layer contract (see frontend-architecture.md):
//   - May know control-plane roles, account kinds and the user-directory shape.
//   - Must NOT fetch; users, filters and callbacks all arrive as props.
//
// Wireframe S2 / hifi V1: a 390px user list + flexible detail, 64px rows,
// search + role + status filters, and the invite button above the list. Admin
// sees the same screen with write controls absent; viewer never reaches it.
//
// Long emails truncate with a Tooltip on hover and expose the full address to
// screen readers through the row button's text. Loading keeps the page shape
// (skeleton rows), empty distinguishes "no users yet" from "no matches", and an
// error banner keeps the list card rather than replacing the screen.

import { FiPlus, FiUsers } from "react-icons/fi";
import { Button } from "../../basics/Button/Button.tsx";
import { Select } from "../../basics/Select/Select.tsx";
import { Tooltip } from "../../basics/Tooltip/Tooltip.tsx";
import { EmptyState } from "../../composites/EmptyState/EmptyState.tsx";
import { ErrorBanner } from "../../composites/ErrorBanner/ErrorBanner.tsx";
import { SearchInput } from "../../composites/SearchInput/SearchInput.tsx";
import { Skeleton } from "../../composites/Skeleton/Skeleton.tsx";
import { cn } from "../../../lib/cn.ts";
import type { UserKind, UserStatus } from "../../../api/types.ts";
import { RoleBadge } from "../RoleBadge/RoleBadge.tsx";
import {
  EMPTY_USER_FILTERS,
  filterUsers,
  hasUserFilters,
  type UserDirectoryFilters,
  type UserDirectoryUser,
  type UserDirectoryVariant,
} from "./filter.ts";
import { UserDetailPanel, type UserPatch } from "./UserDetailPanel.tsx";

const ROLE_FILTER_OPTIONS = [
  { value: "all", label: "全部角色" },
  { value: "owner", label: "所有者" },
  { value: "admin", label: "管理员" },
  { value: "viewer", label: "查看者" },
];

const STATUS_FILTER_OPTIONS = [
  { value: "all", label: "全部状态" },
  { value: "active", label: "启用" },
  { value: "disabled", label: "已停用" },
];

const KIND_LABEL: Record<UserKind, string> = {
  human: "人员",
  service: "服务账号",
};

const STATUS_LABEL: Record<UserStatus, string> = {
  active: "启用",
  disabled: "已停用",
};

export interface UserDirectoryProps {
  users: readonly UserDirectoryUser[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  selectedUserId: number | null;
  onSelectUser: (id: number) => void;
  filters: UserDirectoryFilters;
  onFiltersChange: (filters: UserDirectoryFilters) => void;
  variant: UserDirectoryVariant;
  /** Data-plane roles for the edit select and the invite drawer. */
  roleOptions: Array<{ value: string; label: string }>;
  onInvite?: () => void;
  onSave?: (id: number, patch: UserPatch) => Promise<string | null>;
}

function Avatar({ email }: { email: string }) {
  return (
    <span
      aria-hidden
      className="bg-neutral-bg-elevated border-neutral-border text-neutral-text-secondary inline-flex size-8 shrink-0 items-center justify-center rounded-full border font-mono text-xs"
    >
      {email.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

function UserRow({
  user,
  selected,
  onSelect,
}: {
  user: UserDirectoryUser;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        "flex h-16 w-full items-center gap-sm border-l-2 px-md text-left transition-colors",
        "focus-visible:outline-primary-6 focus-visible:outline-2 focus-visible:-outline-offset-2",
        selected
          ? "border-l-primary-6 bg-neutral-bg-elevated"
          : "hover:bg-neutral-bg-elevated border-l-transparent",
      )}
    >
      <Avatar email={user.email} />

      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex min-w-0 items-center gap-1.5">
          <Tooltip content={user.email}>
            <span className="text-neutral-text-primary min-w-0 truncate font-mono text-sm">
              {user.email}
            </span>
          </Tooltip>
        </span>

        <span className="flex flex-wrap items-center gap-1.5">
          <RoleBadge roleName={user.adminRole} size="sm" />
          <span className="text-neutral-text-secondary font-sans text-xs">
            {KIND_LABEL[user.kind]}
          </span>
          <span aria-hidden className="text-neutral-text-disabled text-xs">
            ·
          </span>
          <span className="text-neutral-text-secondary font-sans text-xs">
            {STATUS_LABEL[user.status]}
          </span>
        </span>
      </span>

      <span
        className={cn(
          "size-2 shrink-0 rounded-full",
          user.status === "active" ? "bg-status-success-6" : "bg-neutral-text-disabled",
        )}
      >
        <span className="sr-only">{STATUS_LABEL[user.status]}</span>
      </span>
    </button>
  );
}

export function UserDirectory({
  users,
  loading,
  error,
  onRetry,
  selectedUserId,
  onSelectUser,
  filters,
  onFiltersChange,
  variant,
  roleOptions,
  onInvite,
  onSave,
}: UserDirectoryProps) {
  const filtered = filterUsers(users, filters);
  const selectedUser = users.find((user) => user.id === selectedUserId) ?? null;
  const canInvite = variant === "owner" && Boolean(onInvite);
  const clearFilters = () => onFiltersChange(EMPTY_USER_FILTERS);

  return (
    <div className="flex flex-col gap-md">
      <div className="flex flex-col gap-sm lg:flex-row lg:items-end lg:justify-between">
        <div className="flex flex-col gap-sm sm:flex-row sm:items-end">
          <SearchInput
            label="搜索邮箱"
            labelHidden
            placeholder="搜索邮箱…"
            value={filters.query}
            onChange={(query) => onFiltersChange({ ...filters, query })}
            className="sm:w-[390px]"
          />
          <Select
            aria-label="控制面角色"
            label="控制面角色"
            labelHidden
            variant="filter"
            size="sm"
            options={ROLE_FILTER_OPTIONS}
            value={filters.adminRole}
            onValueChange={(value) =>
              onFiltersChange({ ...filters, adminRole: value as UserDirectoryFilters["adminRole"] })
            }
            className="sm:w-40"
          />
          <Select
            aria-label="用户状态"
            label="用户状态"
            labelHidden
            variant="filter"
            size="sm"
            options={STATUS_FILTER_OPTIONS}
            value={filters.status}
            onValueChange={(value) =>
              onFiltersChange({ ...filters, status: value as UserDirectoryFilters["status"] })
            }
            className="sm:w-36"
          />
        </div>

        {canInvite ? (
          <Button size="sm" icon={<FiPlus aria-hidden />} onClick={onInvite}>
            邀请用户
          </Button>
        ) : null}
      </div>

      <div className="grid items-start gap-md lg:grid-cols-[390px_minmax(0,1fr)]">
        <section
          aria-label="用户列表"
          className="border-neutral-border bg-neutral-bg-container flex min-w-0 flex-col overflow-hidden rounded-md border"
        >
          <header className="border-neutral-divider flex items-center justify-between border-b px-md py-sm">
            <h2 className="text-neutral-text-primary font-sans text-sm font-medium">用户</h2>
            <span className="text-neutral-text-secondary font-mono text-xs tabular-nums">
              {filtered.length}
            </span>
          </header>

          {loading ? (
            <div className="p-md">
              <Skeleton variant="text" lines={6} label="用户列表加载中" />
            </div>
          ) : error ? (
            <div className="p-md">
              <ErrorBanner message={error} onRetry={onRetry} />
            </div>
          ) : users.length === 0 ? (
            <div className="p-md">
              <EmptyState
                variant="compact"
                icon={<FiUsers />}
                title="还没有用户"
                description="邀请第一位同事，或者创建一个服务账号来持有共享 Key。"
                action={
                  canInvite && onInvite ? { label: "邀请用户", onClick: onInvite } : undefined
                }
              />
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-md">
              <EmptyState
                variant="compact"
                title="没有匹配的用户"
                description="清除搜索或筛选条件后再试。"
                action={
                  hasUserFilters(filters) ? { label: "清除筛选", onClick: clearFilters } : undefined
                }
              />
            </div>
          ) : (
            <ul className="flex list-none flex-col p-0">
              {filtered.map((user) => (
                <li key={user.id} className="border-neutral-divider border-b last:border-b-0">
                  <UserRow
                    user={user}
                    selected={user.id === selectedUserId}
                    onSelect={() => onSelectUser(user.id)}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>

        {selectedUser ? (
          <UserDetailPanel
            key={`${selectedUser.id}-${selectedUser.updatedAt ?? 0}-${selectedUser.adminRole}-${selectedUser.status}`}
            user={selectedUser}
            variant={variant}
            roleOptions={roleOptions}
            onSave={onSave}
          />
        ) : (
          <div className="border-neutral-border bg-neutral-bg-container flex min-h-[18rem] items-center justify-center rounded-md border p-lg">
            {loading ? (
              <Skeleton variant="text" lines={5} label="用户详情加载中" />
            ) : (
              <EmptyState
                variant="compact"
                title={error ? "无法加载用户详情" : "从左侧选择一个用户"}
                description={
                  error ? "列表加载失败；重试后再选择用户。" : "选中后在这里查看角色并编辑状态。"
                }
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
