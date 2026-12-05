// Permissions connector: the only fetch point of the page.
//
// Draft rules live here, not in the drawer and not in the URL. That is what
// makes "close the preview without losing edits" true. Drafts are kept per
// role, so switching roles (or closing the drawer) does not silently discard
// work.
//
// Preview uses POST /api/permissions/preview, which runs the same first-match
// function as list/call. Apply uses PUT /roles/:name/rules; the save response
// does not carry the change id, so rollback looks the id up in the change log.

import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRecentAudit } from "../../../api/audit.ts";
import { changesQueryOptions } from "../../../api/changes.ts";
import { ApiRequestError } from "../../../api/client.ts";
import { useKeys } from "../../../api/keys.ts";
import {
  useAllRoleRules,
  usePreviewRules,
  useRoleRules,
  useRoles,
  useRollbackRules,
  useSaveRules,
} from "../../../api/permissions.ts";
import { useSetSetting, useSettings } from "../../../api/settings.ts";
import type { ApiKeyDto, PermissionPreviewDto } from "../../../api/types.ts";
import type { RoleListRole } from "../../../components/business/RoleList/RoleList.tsx";
import { ImpactPreviewDrawer } from "../../../components/business/ImpactPreviewDrawer/ImpactPreviewDrawer.tsx";
import type { ImpactPreviewData } from "../../../components/business/ImpactPreviewDrawer/ImpactPreviewDrawer.tsx";
import { Toast } from "../../../components/composites/Toast/Toast.tsx";
import { useToasts } from "../../../components/composites/Toast/useToasts.ts";
import {
  draftFromRules,
  isDirty,
  markDirtyRows,
  normalizeDraft,
  toRuleInputs,
  visibleMemo,
  type RuleDraft,
  type RuleEffect,
} from "./rules.ts";
import {
  PermissionEditor,
  type PermissionEditorProps,
  type RbacMode,
} from "./PermissionEditor.tsx";

const EMPTY_IMPACT: ImpactPreviewData = {
  beforeVisible: 0,
  afterVisible: 0,
  affectedKeyCount: 0,
  callsLast7d: 0,
  blocked: 0,
  newlyAllowed: 0,
  gained: [],
  lost: [],
  affectedKeys: [],
};

const WEEK_MS = 7 * 86_400_000;

interface PreviewState {
  open: boolean;
  loading: boolean;
  error: string | null;
  data: PermissionPreviewDto | null;
  variant: "dry-run" | "applied";
  appliedAt?: string;
  applying: boolean;
}

const CLOSED_PREVIEW: PreviewState = {
  open: false,
  loading: false,
  error: null,
  data: null,
  variant: "dry-run",
  applying: false,
};

function errorText(error: unknown): string {
  return error instanceof ApiRequestError || error instanceof Error
    ? error.message
    : "请求失败，请稍后重试";
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString("zh-CN", { hour12: false });
}

function affectedKeysFor(
  keys: readonly ApiKeyDto[],
  role: string,
  total: number,
): ImpactPreviewData["affectedKeys"] {
  const shown = keys
    .filter((key) => key.toolRole === role && !key.revoked)
    .map((key) => ({ id: String(key.id), name: key.name, hint: key.keyPrefix }));
  const missing = total - shown.length;
  if (missing > 0) {
    shown.push({
      id: "__others",
      name: `等 ${missing} 个其他 Key`,
      hint: "当前账号仅可见自己的 Key",
    });
  }
  return shown;
}

export function PermissionEditorConnector() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toasts = useToasts();

  const roles = useRoles();
  const allRules = useAllRoleRules();
  const keys = useKeys();
  const settings = useSettings();
  const audit = useRecentAudit(500);
  const setSetting = useSetSetting();

  const [activeRole, setActiveRole] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, RuleDraft[]>>({});
  const [preview, setPreview] = useState<PreviewState>(CLOSED_PREVIEW);
  const [appliedChangeId, setAppliedChangeId] = useState<number | null>(null);

  const idRef = useRef(0);
  const nextId = useCallback(() => `rule-${idRef.current++}`, []);

  const savedRules = useRoleRules(activeRole);
  const previewRules = usePreviewRules();
  const saveRules = useSaveRules(activeRole ?? "");
  const rollbackRules = useRollbackRules(activeRole ?? "");

  useEffect(() => {
    if (!activeRole && roles.data && roles.data.length > 0) setActiveRole(roles.data[0].name);
  }, [activeRole, roles.data]);

  useEffect(() => {
    if (!activeRole || !savedRules.data) return;
    setDrafts((current) => {
      if (current[activeRole]) return current;
      return { ...current, [activeRole]: draftFromRules(savedRules.data, nextId) };
    });
  }, [activeRole, savedRules.data, nextId]);

  const draft = activeRole ? (drafts[activeRole] ?? []) : [];
  const saved = savedRules.data ?? [];
  const dirty = isDirty(saved, draft);

  const ruleRows = useMemo(
    () =>
      markDirtyRows(draft, saved).map((rule) => ({
        id: rule.id,
        effect: rule.effect,
        pattern: rule.pattern,
        memo: visibleMemo(rule.memo),
        dirty: rule.dirty,
      })),
    [draft, saved],
  );

  const roleList: RoleListRole[] = useMemo(
    () =>
      (roles.data ?? []).map((role) => ({
        id: role.name,
        name: role.name,
        ruleCount: allRules.rulesByRole[role.name]?.length ?? 0,
        keyCount: (keys.data ?? []).filter((key) => key.toolRole === role.name && !key.revoked)
          .length,
        builtin: role.isBuiltin,
      })),
    [roles.data, allRules.rulesByRole, keys.data],
  );

  const activeRoleRecord = roles.data?.find((role) => role.name === activeRole);
  const activeDescription =
    activeRoleRecord && activeRoleRecord.description !== activeRoleRecord.name
      ? activeRoleRecord.description
      : undefined;

  const mode: RbacMode = settings.data?.["rbac.mode"] === "observe" ? "observe" : "enforce";

  const roleCalls7d = useMemo(() => {
    if (!activeRole) return 0;
    const since = Date.now() - WEEK_MS;
    return (audit.data ?? []).filter(
      (entry) => entry.role === activeRole && entry.event === "tool_call" && entry.ts >= since,
    ).length;
  }, [activeRole, audit.data]);

  const previewData: ImpactPreviewData = preview.data
    ? {
        beforeVisible: preview.data.currentCount,
        afterVisible: preview.data.nextCount,
        affectedKeyCount: preview.data.affectedKeyCount,
        callsLast7d: roleCalls7d,
        blocked: preview.data.lostCalls7d,
        newlyAllowed: preview.data.gainedCalls7d,
        gained: preview.data.gained.map((pattern) => ({ pattern })),
        lost: preview.data.lost.map((pattern) => ({ pattern })),
        affectedKeys: affectedKeysFor(
          keys.data ?? [],
          activeRole ?? "",
          preview.data.affectedKeyCount,
        ),
      }
    : EMPTY_IMPACT;

  const addRule = (effect: RuleEffect, pattern: string, memo: string): string | null => {
    if (!activeRole) return "请先选择角色";
    setDrafts((current) => {
      const roleDraft = current[activeRole] ?? [];
      return {
        ...current,
        [activeRole]: normalizeDraft([
          ...roleDraft,
          { id: nextId(), effect, pattern, memo, dirty: true },
        ]),
      };
    });
    return null;
  };

  const removeRule = (id: string) => {
    if (!activeRole) return;
    setDrafts((current) => ({
      ...current,
      [activeRole]: (current[activeRole] ?? []).filter((rule) => rule.id !== id),
    }));
  };

  const openPreview = async () => {
    if (!activeRole) return;
    setPreview((current) => ({
      ...current,
      open: true,
      loading: true,
      error: null,
      applying: false,
      variant: "dry-run",
      appliedAt: undefined,
    }));
    try {
      const data = await previewRules.mutateAsync({
        role: activeRole,
        rules: toRuleInputs(draft),
      });
      setPreview((current) => ({ ...current, loading: false, data }));
    } catch (error) {
      setPreview((current) => ({ ...current, loading: false, error: errorText(error) }));
    }
  };

  const applyRules = async () => {
    if (!activeRole) return;
    setPreview((current) => ({ ...current, applying: true, error: null }));
    try {
      const response = await saveRules.mutateAsync({
        rules: toRuleInputs(draft),
        dryRun: false,
      });
      if (!response.ok) {
        setPreview((current) => ({
          ...current,
          applying: false,
          error: response.reason ?? "保存失败",
        }));
        return;
      }

      // The save endpoint records the change but does not return its id; the
      // newest role_rules record for this role is the one just written.
      const records = await queryClient.fetchQuery(changesQueryOptions("role_rules", 50));
      const record = records.find((item) => item.targetId === activeRole);
      setAppliedChangeId(record?.id ?? null);

      setPreview((current) => ({
        ...current,
        applying: false,
        variant: "applied",
        appliedAt: formatTime(Date.now()),
        data: response.preview ?? current.data,
      }));
      toasts.show("success", "规则已应用；变更记录已写入");
    } catch (error) {
      setPreview((current) => ({ ...current, applying: false, error: errorText(error) }));
    }
  };

  const rollback = async () => {
    if (!activeRole || appliedChangeId === null) {
      toasts.show("error", "未找到可回滚的变更记录");
      return;
    }
    setPreview((current) => ({ ...current, applying: true, error: null }));
    try {
      const response = await rollbackRules.mutateAsync(appliedChangeId);
      if (!response.ok) {
        setPreview((current) => ({
          ...current,
          applying: false,
          error: response.reason ?? "回滚失败",
        }));
        return;
      }

      // Drop this role's draft so the restored rules seed a fresh editor; the
      // invalidation in api/permissions.ts refetches the restored snapshot.
      setDrafts((current) => {
        const next = { ...current };
        delete next[activeRole];
        return next;
      });
      setAppliedChangeId(null);
      setPreview(CLOSED_PREVIEW);
      toasts.show("success", "已回滚；回滚本身也写入了一条变更记录");
    } catch (error) {
      setPreview((current) => ({ ...current, applying: false, error: errorText(error) }));
    }
  };

  const changeMode = async (next: RbacMode) => {
    try {
      const response = await setSetting.mutateAsync({ key: "rbac.mode", value: next });
      if (response.ok) {
        toasts.show("success", next === "observe" ? "已切换到影子观察" : "已切换到强制执行");
      } else {
        toasts.show("error", "模式切换失败");
      }
    } catch (error) {
      toasts.show("error", errorText(error));
    }
  };

  const handleDrawerOpenChange = (open: boolean) => {
    if (open) {
      setPreview((current) => ({ ...current, open: true }));
      return;
    }
    // Closing must not touch the draft: that is the whole point of a drawer.
    setPreview((current) => ({
      ...current,
      open: false,
      variant: "dry-run",
      appliedAt: undefined,
      applying: false,
      error: null,
    }));
  };

  const editorProps: PermissionEditorProps = {
    roles: roleList,
    rolesLoading: roles.isPending,
    rolesError: roles.error ? errorText(roles.error) : null,
    onRetryRoles: () => void roles.refetch(),
    activeRole,
    activeDescription,
    onSelectRole: setActiveRole,
    rules: ruleRows,
    rulesLoading: savedRules.isPending,
    rulesError: savedRules.error ? errorText(savedRules.error) : null,
    onRetryRules: () => void savedRules.refetch(),
    dirty,
    mode,
    modeSaving: setSetting.isPending,
    onModeChange: (next) => void changeMode(next),
    onAddRule: addRule,
    onRemoveRule: removeRule,
    onPreview: () => void openPreview(),
    previewLoading: preview.loading,
  };

  return (
    <>
      <PermissionEditor {...editorProps} />
      <ImpactPreviewDrawer
        open={preview.open}
        onOpenChange={handleDrawerOpenChange}
        roleName={activeRole ?? ""}
        impact={previewData}
        variant={preview.variant}
        loading={preview.loading}
        error={preview.error}
        onRetry={() => void openPreview()}
        applying={preview.applying}
        appliedAt={preview.appliedAt}
        onApply={() => void applyRules()}
        onRollback={() => void rollback()}
        onOpenChanges={() => void navigate({ to: "/changes" })}
      />
      <Toast messages={toasts.messages} onDismiss={toasts.dismiss} />
    </>
  );
}
