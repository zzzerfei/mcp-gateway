// Permissions presentation (wireframe S3① / hifi-A).
//
// Two columns: the role list and the rule editor. The preview drawer is a
// sibling owned by the connector, so it overlays this page instead of replacing
// it — closing it must never discard the unsaved draft.
//
// Rule order is shown the way the server stores it: every deny before every
// allow. The editor mirrors that while drafting so "preview is what you get".

import { useState } from "react";
import { FiPlus, FiTrash2 } from "react-icons/fi";
import { Button } from "../../../components/basics/Button/Button.tsx";
import { IconButton } from "../../../components/basics/IconButton/IconButton.tsx";
import { Select } from "../../../components/basics/Select/Select.tsx";
import { SegmentedControl } from "../../../components/basics/SegmentedControl/SegmentedControl.tsx";
import { TextInput } from "../../../components/basics/TextInput/TextInput.tsx";
import type { RoleListRole } from "../../../components/business/RoleList/RoleList.tsx";
import { RoleList } from "../../../components/business/RoleList/RoleList.tsx";
import { RuleRow } from "../../../components/business/RuleRow/RuleRow.tsx";
import { EmptyState } from "../../../components/composites/EmptyState/EmptyState.tsx";
import { ErrorBanner } from "../../../components/composites/ErrorBanner/ErrorBanner.tsx";
import { Skeleton } from "../../../components/composites/Skeleton/Skeleton.tsx";
import { validatePattern, type RuleEffect } from "./rules.ts";

export interface RuleRowModel {
  id: string;
  effect: RuleEffect;
  pattern: string;
  memo?: string;
  dirty: boolean;
}

export type RbacMode = "enforce" | "observe";

export interface PermissionEditorProps {
  roles: RoleListRole[];
  rolesLoading: boolean;
  rolesError: string | null;
  onRetryRoles: () => void;
  activeRole: string | null;
  activeDescription?: string;
  onSelectRole: (role: string) => void;
  rules: RuleRowModel[];
  rulesLoading: boolean;
  rulesError: string | null;
  onRetryRules: () => void;
  dirty: boolean;
  mode: RbacMode;
  modeSaving: boolean;
  onModeChange: (mode: RbacMode) => void;
  /** `rbac:write` — owner only; admin keeps preview, viewer gets neither. */
  canWrite: boolean;
  canPreview: boolean;
  /** `settings:write` — the enforce/observe switch is a settings write. */
  canWriteSettings: boolean;
  /** Owner-only role CRUD; omitted for admin/viewer removes the affordances. */
  onCreateRole?: () => void;
  onDeleteRole?: (roleId: string) => void;
  /** Returns a validation error, or null after the rule joined the draft. */
  onAddRule: (effect: RuleEffect, pattern: string, memo: string) => string | null;
  onRemoveRule: (id: string) => void;
  onPreview: () => void;
  previewLoading: boolean;
}

export function PermissionEditor({
  roles,
  rolesLoading,
  rolesError,
  onRetryRoles,
  activeRole,
  activeDescription,
  onSelectRole,
  rules,
  rulesLoading,
  rulesError,
  onRetryRules,
  dirty,
  mode,
  modeSaving,
  onModeChange,
  canWrite,
  canPreview,
  canWriteSettings,
  onCreateRole,
  onDeleteRole,
  onAddRule,
  onRemoveRule,
  onPreview,
  previewLoading,
}: PermissionEditorProps) {
  const [effect, setEffect] = useState<RuleEffect>("allow");
  const [pattern, setPattern] = useState("");
  const [memo, setMemo] = useState("");
  const [addError, setAddError] = useState<string | null>(null);

  const addRule = () => {
    const validation = validatePattern(pattern);
    const result = validation ?? onAddRule(effect, pattern.trim(), memo.trim());
    setAddError(result);
    if (!result) {
      setPattern("");
      setMemo("");
    }
  };

  return (
    <div className="grid items-start gap-lg lg:grid-cols-[280px_minmax(0,1fr)]">
      <div className="flex flex-col gap-sm">
        {rolesError ? (
          <ErrorBanner message={rolesError} onRetry={onRetryRoles} />
        ) : rolesLoading ? (
          <Skeleton variant="text" lines={6} label="角色加载中" />
        ) : (
          <RoleList
            roles={roles}
            activeRoleId={activeRole ?? undefined}
            onSelect={onSelectRole}
            onCreate={onCreateRole}
            onDelete={onDeleteRole}
          />
        )}
      </div>

      <section
        aria-label="规则编辑"
        className="border-neutral-border bg-neutral-bg-container flex min-w-0 flex-col rounded-md border"
      >
        <header className="border-neutral-divider flex flex-col gap-sm border-b px-md py-sm sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="text-neutral-text-primary min-w-0 truncate font-mono text-base font-medium">
              {activeRole ?? "选择角色"}
            </h2>
            <p className="text-neutral-text-secondary font-sans text-xs">
              {activeDescription ??
                "规则按 sort 升序匹配，首条命中决定；deny 组始终排在 allow 组之前。"}
            </p>
          </div>

          <div className="flex shrink-0 flex-col items-start gap-1">
            <SegmentedControl
              label="RBAC 模式"
              options={[
                { value: "enforce", label: "强制执行" },
                { value: "observe", label: "影子观察" },
              ]}
              value={mode}
              onValueChange={(value) => onModeChange(value === "observe" ? "observe" : "enforce")}
              variant="compact"
              disabled={modeSaving || !activeRole || !canWriteSettings}
            />
            <p className="text-neutral-text-secondary font-sans text-xs">
              {canWriteSettings
                ? "影子模式放行越权调用，只记 rbac_would_forbid 审计。"
                : "只读：只有所有者可以切换 RBAC 模式。"}
            </p>
          </div>
        </header>

        <div className="flex min-h-[18rem] flex-col gap-sm p-md">
          {rulesError ? (
            <ErrorBanner message={rulesError} onRetry={onRetryRules} />
          ) : rulesLoading ? (
            <Skeleton variant="text" lines={8} label="规则加载中" />
          ) : rules.length === 0 ? (
            <EmptyState
              variant="compact"
              title="该角色还没有规则"
              description="无命中即拒绝。先添加一条 allow 规则，或保持默认拒绝。"
            />
          ) : (
            <ul
              aria-label={`${activeRole ?? "角色"} 规则`}
              className="flex list-none flex-col gap-sm p-0"
            >
              {rules.map((rule) => (
                <RuleRow
                  key={rule.id}
                  effect={rule.effect}
                  pattern={rule.pattern}
                  memo={rule.memo}
                  dirty={rule.dirty}
                  actions={
                    canWrite ? (
                      <IconButton
                        label={`删除规则 ${rule.pattern}`}
                        icon={<FiTrash2 aria-hidden />}
                        size="sm"
                        variant="danger"
                        onClick={() => onRemoveRule(rule.id)}
                      />
                    ) : undefined
                  }
                />
              ))}
            </ul>
          )}
        </div>

        {canWrite ? (
          <div className="border-neutral-divider border-t p-md">
            <div className="grid gap-sm sm:grid-cols-[110px_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
              <Select
                label="效果"
                aria-label="效果"
                size="sm"
                variant="form"
                options={[
                  { value: "allow", label: "allow" },
                  { value: "deny", label: "deny" },
                ]}
                value={effect}
                onValueChange={(value) => setEffect(value === "deny" ? "deny" : "allow")}
              />
              <TextInput
                label="模式"
                size="sm"
                value={pattern}
                placeholder="crm__customer.*"
                onChange={(event) => setPattern(event.target.value)}
              />
              <TextInput
                label="说明（为什么加这条）"
                size="sm"
                value={memo}
                placeholder="例如：客服只读客户列表"
                onChange={(event) => setMemo(event.target.value)}
              />
              <Button size="sm" icon={<FiPlus aria-hidden />} onClick={addRule}>
                添加规则
              </Button>
            </div>
            {addError ? (
              <p role="alert" className="text-status-error-6 mt-1 font-sans text-xs">
                {addError}
              </p>
            ) : (
              <p className="text-neutral-text-secondary mt-1 font-sans text-xs">
                支持 * 通配符；保存时自动把 deny 组前置。
              </p>
            )}
          </div>
        ) : null}

        <footer className="border-neutral-divider flex flex-wrap items-center justify-between gap-sm border-t px-md py-sm">
          <p className="flex items-center gap-1.5 font-sans text-xs">
            {!canWrite ? (
              <span className="text-neutral-text-secondary">
                {canPreview
                  ? "只读 · 管理员可以预览影响，不能保存或回滚。"
                  : "只读 · 查看者不能修改权限规则。"}
              </span>
            ) : dirty ? (
              <>
                <span aria-hidden className="bg-status-warning-6 size-1.5 rounded-full" />
                <span className="text-status-warning-7">有未保存变更 · 匹配顺序：deny 组优先</span>
              </>
            ) : (
              <span className="text-neutral-text-secondary">规则已保存 · 首条命中决定</span>
            )}
          </p>

          {canWrite ? (
            <Button
              size="sm"
              onClick={onPreview}
              loading={previewLoading}
              disabled={!activeRole || rulesLoading || !dirty}
            >
              保存（预览影响）
            </Button>
          ) : canPreview ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={onPreview}
              loading={previewLoading}
              disabled={!activeRole || rulesLoading}
            >
              预览影响
            </Button>
          ) : null}
        </footer>
      </section>
    </div>
  );
}
