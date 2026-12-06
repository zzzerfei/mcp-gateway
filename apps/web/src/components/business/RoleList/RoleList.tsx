// Business layer.
//
// Layer contract (see frontend-architecture.md):
//   - May know gateway domain concepts (RBAC roles, rules, API keys).
//   - Must NOT fetch; roles and the active id arrive as props.
//
// The role column of the permissions matrix (wireframe S3① / S6): one card with
// a header action, a list of roles and a "new role" affordance. Selection is
// expressed with aria-pressed so keyboard and screen-reader users get the same
// state as the tinted row. Built-in roles are marked with text, not a lock icon,
// and only custom roles get a delete control (owner only; the connector passes
// `onDelete` only when `roles:write` is held).

import { FiPlus, FiTrash2 } from "react-icons/fi";
import { Button } from "../../basics/Button/Button.tsx";
import { IconButton } from "../../basics/IconButton/IconButton.tsx";
import { Tag } from "../../basics/Tag/Tag.tsx";
import { cn } from "../../../lib/cn.ts";

export interface RoleListRole {
  id: string;
  name: string;
  ruleCount: number;
  keyCount: number;
  /** Built-in roles cannot be deleted; the tag says so in words. */
  builtin?: boolean;
}

export interface RoleListProps {
  roles: RoleListRole[];
  activeRoleId?: string;
  onSelect?: (roleId: string) => void;
  onCreate?: () => void;
  /** Owner-only. Built-in roles never render this control. */
  onDelete?: (roleId: string) => void;
  /** Accessible name for the section; the heading repeats it visually. */
  label?: string;
  className?: string;
}

export function RoleList({
  roles,
  activeRoleId,
  onSelect,
  onCreate,
  onDelete,
  label = "角色",
  className,
}: RoleListProps) {
  return (
    <section
      aria-label={label}
      className={cn(
        "border-neutral-border bg-neutral-bg-container flex flex-col rounded-md border",
        className,
      )}
    >
      <div className="border-neutral-divider flex items-center justify-between border-b px-md py-sm">
        <h3 className="text-neutral-text-primary font-sans text-sm font-medium">{label}</h3>
        {onCreate ? (
          <IconButton
            label="新建角色"
            icon={<FiPlus aria-hidden />}
            size="sm"
            variant="neutral"
            onClick={onCreate}
          />
        ) : null}
      </div>

      <ul className="flex list-none flex-col gap-1 p-2">
        {roles.map((role) => {
          const active = role.id === activeRoleId;

          return (
            <li key={role.id}>
              <div
                className={cn(
                  "flex items-center gap-1 rounded-sm border pr-1 transition-colors",
                  active
                    ? "border-primary-6/60 bg-primary-1"
                    : "hover:bg-neutral-bg-elevated border-transparent",
                )}
              >
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelect?.(role.id)}
                  className="focus-visible:outline-primary-6 flex min-w-0 flex-1 flex-col gap-0.5 rounded-sm px-sm py-2 text-left focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  <span className="flex min-w-0 items-center justify-between gap-sm">
                    <span className="text-neutral-text-primary min-w-0 truncate font-mono text-sm">
                      {role.name}
                    </span>
                    {role.builtin ? (
                      <Tag variant="outline" size="sm">
                        内置
                      </Tag>
                    ) : null}
                  </span>

                  <span className="text-neutral-text-secondary font-sans text-xs">
                    <span className="font-mono tabular-nums">{role.ruleCount}</span> 规则 ·{" "}
                    <span className="font-mono tabular-nums">{role.keyCount}</span> Key
                  </span>
                </button>

                {!role.builtin && onDelete ? (
                  <IconButton
                    label={`删除角色 ${role.name}`}
                    icon={<FiTrash2 aria-hidden />}
                    size="sm"
                    variant="danger"
                    onClick={() => onDelete(role.id)}
                  />
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>

      {onCreate ? (
        <div className="border-neutral-divider border-t p-2">
          <Button variant="ghost" size="sm" icon={<FiPlus aria-hidden />} onClick={onCreate}>
            新建角色
          </Button>
        </div>
      ) : null}
    </section>
  );
}
