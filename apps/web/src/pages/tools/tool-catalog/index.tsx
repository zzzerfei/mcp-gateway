// Tool-catalog module connector.
//
// Four sources meet here: the tool snapshot, the upstream list (sensitivity and
// filter options), every role's rules (impact badges) and the change ledger
// (which tools carry an override). The audit window supplies the popover's
// last-hour counters. Mutations invalidate through api/tools.ts, which also
// refreshes the shell's tool count and the RBAC matrix columns.

import { useNavigate } from "@tanstack/react-router";
import { useMemo } from "react";
import { useRecentAudit } from "../../../api/audit.ts";
import { ApiRequestError } from "../../../api/client.ts";
import { useChanges } from "../../../api/changes.ts";
import { useAllRoleRules } from "../../../api/permissions.ts";
import { useOverrideTool, useTools } from "../../../api/tools.ts";
import { useUpstreams } from "../../../api/upstreams.ts";
import { Toast } from "../../../components/composites/Toast/Toast.tsx";
import { useToasts } from "../../../components/composites/Toast/useToasts.ts";
import {
  computeToolImpact,
  deriveOverrides,
  filterTools,
  formatRateLimit,
  groupToolsByUpstream,
  isOverridden,
  summarizeToolAudit,
  upstreamOf,
  type ToolFilterState,
} from "./impact.ts";
import { ToolCatalog, type ToolCatalogGroup } from "./ToolCatalog.tsx";

function errorText(error: unknown): string {
  return error instanceof ApiRequestError || error instanceof Error
    ? error.message
    : "请求失败，请稍后重试";
}

export interface ToolCatalogConnectorProps {
  filter: ToolFilterState;
  onFilterChange: (filter: ToolFilterState) => void;
  canWrite: boolean;
}

export function ToolCatalogConnector({
  filter,
  onFilterChange,
  canWrite,
}: ToolCatalogConnectorProps) {
  const navigate = useNavigate();
  const tools = useTools();
  const upstreams = useUpstreams();
  const allRules = useAllRoleRules();
  const changes = useChanges("tool_override", 200);
  const audit = useRecentAudit(500);
  const override = useOverrideTool();
  const toasts = useToasts();

  const overrides = useMemo(() => deriveOverrides(changes.data ?? []), [changes.data]);
  const sensitiveUpstreams = useMemo(
    () =>
      new Set(
        (upstreams.data ?? [])
          .filter((upstream) => upstream.sensitivity === "high")
          .map((upstream) => upstream.name),
      ),
    [upstreams.data],
  );

  const groups: ToolCatalogGroup[] = useMemo(() => {
    const filtered = filterTools(tools.data ?? [], filter, overrides);
    const auditEntries = audit.data ?? [];
    const now = Date.now();
    return groupToolsByUpstream(filtered).map((group) => ({
      id: group.upstream,
      upstream: group.upstream,
      tools: group.tools.map((tool) => {
        const upstream = upstreamOf(tool.name);
        const toolOverride = overrides.get(tool.name);
        return {
          id: tool.name,
          name: tool.name,
          description: tool.description,
          upstream,
          impact: computeToolImpact(tool.name, allRules.rulesByRole),
          audit: summarizeToolAudit(auditEntries, tool.name, now),
          rateLimit: formatRateLimit(toolOverride),
          state: "enabled" as const,
          sensitive: sensitiveUpstreams.has(upstream),
          overridden: isOverridden(toolOverride),
        };
      }),
    }));
  }, [tools.data, filter, overrides, audit.data, allRules.rulesByRole, sensitiveUpstreams]);

  const upstreamOptions = useMemo(
    () =>
      (upstreams.data ?? []).map((upstream) => ({ value: upstream.name, label: upstream.name })),
    [upstreams.data],
  );

  const runOverride = async (
    name: string,
    patch: { description?: string | null; enabled?: boolean; rateQpm?: number | null },
    success: string,
  ): Promise<string | null> => {
    try {
      const result = await override.mutateAsync({ name, patch });
      if (!result.ok) return "工具不存在或已被删除";
      toasts.show("success", success);
      return null;
    } catch (error) {
      return errorText(error);
    }
  };

  const editDescription = (tool: { name: string }, description: string) =>
    runOverride(
      tool.name,
      { description: description ? description : null },
      description ? "描述已覆写" : "已恢复原始描述",
    );

  const setRateLimit = (tool: { name: string }, rateQpm: number | null) =>
    runOverride(tool.name, { rateQpm }, rateQpm ? `已设置 ${rateQpm}/min 限流` : "已恢复默认限流");

  const disable = (tool: { name: string }) =>
    runOverride(
      tool.name,
      { enabled: false },
      `已下线 ${tool.name}，MCP 调用将返回 TOOL_NOT_FOUND`,
    );

  const restore = (name: string) => runOverride(name, { enabled: true }, `已恢复 ${name}`);

  return (
    <>
      <ToolCatalog
        groups={groups}
        upstreamOptions={upstreamOptions}
        filter={filter}
        onFilterChange={onFilterChange}
        loading={tools.isPending}
        error={tools.error ? errorText(tools.error) : null}
        impactError={allRules.error ? "规则影响暂不可用，徽章可能不准确" : null}
        canWrite={canWrite}
        onRetry={() => {
          void tools.refetch();
          void upstreams.refetch();
          void changes.refetch();
          void audit.refetch();
        }}
        onOpenPermissions={() => void navigate({ to: "/permissions" })}
        onEditDescription={editDescription}
        onSetRateLimit={setRateLimit}
        onDisable={disable}
        onRestore={restore}
      />
      <Toast messages={toasts.messages} onDismiss={toasts.dismiss} />
    </>
  );
}
