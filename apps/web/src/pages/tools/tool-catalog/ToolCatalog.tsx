// Tool-catalog presentation (wireframe S2④ / S3③ / S3④).
//
// The table, grouping and mobile-card swap come from the frozen ToolTable; this
// file supplies the hover popover (via renderImpact), the row actions, and the
// filter bar. All data arrives through props — the connector is the only fetch.
//
// The popover is read-only by design: it explains why a tool is blocked and its
// only action is the exit to the permissions page. Two editors for the same
// rules would drift.

import { useState } from "react";
import { FiEdit2, FiPower, FiRefreshCw, FiRotateCcw, FiSliders } from "react-icons/fi";
import { Button } from "../../../components/basics/Button/Button.tsx";
import { Checkbox } from "../../../components/basics/Checkbox/Checkbox.tsx";
import { FormField } from "../../../components/basics/FormField/FormField.tsx";
import { IconButton } from "../../../components/basics/IconButton/IconButton.tsx";
import { Select } from "../../../components/basics/Select/Select.tsx";
import { TextInput } from "../../../components/basics/TextInput/TextInput.tsx";
import {
  ToolTable,
  type ToolTableGroup,
  type ToolTableItem,
} from "../../../components/business/ToolTable/ToolTable.tsx";
import { ImpactPopover } from "../../../components/business/ImpactPopover/ImpactPopover.tsx";
import { ConfirmDialog } from "../../../components/composites/ConfirmDialog/ConfirmDialog.tsx";
import { ErrorBanner } from "../../../components/composites/ErrorBanner/ErrorBanner.tsx";
import { FilterBar } from "../../../components/composites/FilterBar/FilterBar.tsx";
import { FormModal } from "../../../components/composites/FormModal/FormModal.tsx";
import type { ToolImpactDetail, ToolAuditSummary } from "./impact.ts";

export interface ToolCatalogItem extends ToolTableItem {
  upstream: string;
  impact: ToolImpactDetail;
  audit: ToolAuditSummary;
}

export interface ToolCatalogGroup {
  id: string;
  upstream: string;
  tools: ToolCatalogItem[];
}

export interface ToolCatalogProps {
  groups: ToolCatalogGroup[];
  upstreamOptions: Array<{ value: string; label: string }>;
  filter: { q: string; upstream: string; overridden: boolean };
  onFilterChange: (filter: { q: string; upstream: string; overridden: boolean }) => void;
  loading: boolean;
  error: string | null;
  impactError?: string | null;
  /** `tools:write`; viewer loses override/disable/restore affordances. */
  canWrite: boolean;
  onRetry: () => void;
  onOpenPermissions: () => void;
  onEditDescription: (tool: ToolCatalogItem, description: string) => Promise<string | null>;
  onSetRateLimit: (tool: ToolCatalogItem, rateQpm: number | null) => Promise<string | null>;
  onDisable: (tool: ToolCatalogItem) => Promise<string | null>;
  onRestore: (name: string) => Promise<string | null>;
}

const EMPTY_FILTER = { q: "", upstream: "", overridden: false };

function popoverData(tool: ToolCatalogItem) {
  const sensitive = tool.sensitive ? " · 敏感" : "";
  return {
    toolName: tool.name,
    ruleCount: tool.impact.ruleCount,
    decision: tool.impact.decision,
    summary: `受 ${tool.impact.ruleCount} 条规则影响${sensitive}`,
    hits: tool.impact.hits.map((hit) => ({
      id: hit.id,
      effect: hit.effect,
      pattern: hit.pattern,
      role: hit.role,
    })),
    blockedLastHour: tool.audit.blockedLastHour,
    callsLastHour: tool.audit.callsLastHour,
    failuresLastHour: tool.audit.failuresLastHour,
  };
}

export function ToolCatalog({
  groups,
  upstreamOptions,
  filter,
  onFilterChange,
  loading,
  error,
  impactError,
  canWrite,
  onRetry,
  onOpenPermissions,
  onEditDescription,
  onSetRateLimit,
  onDisable,
  onRestore,
}: ToolCatalogProps) {
  const [descriptionTool, setDescriptionTool] = useState<ToolCatalogItem | null>(null);
  const [description, setDescription] = useState("");
  const [rateTool, setRateTool] = useState<ToolCatalogItem | null>(null);
  const [rateValue, setRateValue] = useState("");
  const [disableTool, setDisableTool] = useState<ToolCatalogItem | null>(null);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [restoreName, setRestoreName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const openDescription = (tool: ToolCatalogItem) => {
    setDescriptionTool(tool);
    setDescription(tool.description);
    setFormError(null);
  };

  const submitDescription = async () => {
    if (!descriptionTool) return;
    setSaving(true);
    const failure = await onEditDescription(
      descriptionTool,
      description.trim() ? description.trim() : "",
    );
    setSaving(false);
    if (failure) setFormError(failure);
    else setDescriptionTool(null);
  };

  const openRate = (tool: ToolCatalogItem) => {
    setRateTool(tool);
    setRateValue(tool.rateLimit ? tool.rateLimit.replace("/min", "") : "");
    setFormError(null);
  };

  const submitRate = async () => {
    if (!rateTool) return;
    const trimmed = rateValue.trim();
    if (trimmed && (!/^\d+$/.test(trimmed) || Number(trimmed) <= 0)) {
      setFormError("请输入正整数，或留空恢复默认");
      return;
    }
    setSaving(true);
    const failure = await onSetRateLimit(rateTool, trimmed ? Number(trimmed) : null);
    setSaving(false);
    if (failure) setFormError(failure);
    else setRateTool(null);
  };

  const confirmDisable = async () => {
    if (!disableTool) return;
    setConfirming(true);
    const failure = await onDisable(disableTool);
    setConfirming(false);
    if (failure) setConfirmError(failure);
    else {
      setDisableTool(null);
      setConfirmError(null);
    }
  };

  const submitRestore = async () => {
    const name = restoreName.trim();
    if (!name) {
      setFormError("请输入完整工具名（如 crm__delete_record）");
      return;
    }
    setSaving(true);
    const failure = await onRestore(name);
    setSaving(false);
    if (failure) setFormError(failure);
    else {
      setRestoreOpen(false);
      setRestoreName("");
    }
  };

  const tableGroups: ToolTableGroup[] = groups.map((group) => ({
    id: group.id,
    upstream: group.upstream,
    tools: group.tools,
  }));

  const renderActions = (tool: ToolTableItem) => {
    if (!canWrite) return null;
    const item = tool as ToolCatalogItem;
    return (
      <>
        <IconButton
          label={`编辑 ${tool.name} 的描述`}
          icon={<FiEdit2 aria-hidden />}
          size="sm"
          onClick={() => openDescription(item)}
        />
        <IconButton
          label={`设置 ${tool.name} 的限流`}
          icon={<FiSliders aria-hidden />}
          size="sm"
          onClick={() => openRate(item)}
        />
        <IconButton
          label={`下线 ${tool.name}`}
          icon={<FiPower aria-hidden />}
          size="sm"
          variant="danger"
          onClick={() => {
            setConfirmError(null);
            setDisableTool(item);
          }}
        />
      </>
    );
  };

  return (
    <div className="flex flex-col gap-lg">
      <FilterBar
        label="工具筛选"
        search={{
          value: filter.q,
          onChange: (value) => onFilterChange({ ...filter, q: value }),
          placeholder: "搜索工具名或描述…",
          label: "搜索工具",
        }}
        onSubmit={() => onFilterChange(filter)}
        onReset={() => onFilterChange(EMPTY_FILTER)}
        actions={
          <span className="flex items-center gap-sm">
            <Button
              variant="secondary"
              size="sm"
              icon={<FiRefreshCw aria-hidden />}
              onClick={onRetry}
            >
              刷新
            </Button>
            {canWrite ? (
              <Button
                variant="secondary"
                size="sm"
                icon={<FiRotateCcw aria-hidden />}
                onClick={() => {
                  setFormError(null);
                  setRestoreName("");
                  setRestoreOpen(true);
                }}
              >
                恢复工具
              </Button>
            ) : null}
          </span>
        }
      >
        <Select
          label="上游"
          labelHidden
          // Radix reserves "" for "no selection", so "全部上游" needs a real
          // sentinel value; passing "" would render the placeholder instead.
          options={[{ value: "all", label: "全部上游" }, ...upstreamOptions]}
          value={filter.upstream || "all"}
          onValueChange={(value) =>
            onFilterChange({ ...filter, upstream: value === "all" ? "" : value })
          }
          variant="filter"
          size="sm"
          className="sm:w-44"
        />
        <Checkbox
          label="仅看已覆写"
          checked={filter.overridden}
          onCheckedChange={(checked) => onFilterChange({ ...filter, overridden: checked })}
          className="sm:pb-2"
        />
      </FilterBar>

      {impactError ? <ErrorBanner message={impactError} variant="warning" /> : null}

      <ToolTable
        label="工具目录"
        groups={tableGroups}
        loading={loading}
        error={error}
        onRetry={onRetry}
        emptyTitle={
          filter.q || filter.upstream || filter.overridden ? "没有匹配的工具" : "暂无工具"
        }
        emptyDescription={
          filter.q || filter.upstream || filter.overridden
            ? "换一个关键词或清空筛选条件再试。"
            : "注册上游后，它提供的工具会以 upstream__tool 命名空间出现在这里。"
        }
        renderImpact={(tool) => {
          const item = tool as ToolCatalogItem;
          return <ImpactPopover data={popoverData(item)} onOpenPermissions={onOpenPermissions} />;
        }}
        renderActions={canWrite ? renderActions : undefined}
      />

      <FormModal
        open={descriptionTool !== null}
        onOpenChange={(open) => {
          if (!open) setDescriptionTool(null);
        }}
        title={`覆写描述 · ${descriptionTool?.name ?? ""}`}
        description="覆写只影响目录与 tools/list 的描述，不改变上游实现；留空恢复原始描述。"
        submitLabel="保存描述"
        saving={saving}
        error={formError}
        onSubmit={() => void submitDescription()}
      >
        <FormField label="描述">
          {(control) => (
            <TextInput
              {...control}
              value={description}
              placeholder="描述这个工具做什么、何时使用"
              onChange={(event) => setDescription(event.target.value)}
            />
          )}
        </FormField>
      </FormModal>

      <FormModal
        open={rateTool !== null}
        onOpenChange={(open) => {
          if (!open) setRateTool(null);
        }}
        title={`工具级限流 · ${rateTool?.name ?? ""}`}
        description="工具级令牌桶优先于默认限流；留空恢复默认。"
        submitLabel="保存限流"
        saving={saving}
        error={formError}
        onSubmit={() => void submitRate()}
      >
        <FormField label="每分钟调用上限" hint="单位：次/分钟（QPM）。">
          {(control) => (
            <TextInput
              {...control}
              type="number"
              min={1}
              step={1}
              value={rateValue}
              placeholder="例如 60"
              onChange={(event) => setRateValue(event.target.value)}
            />
          )}
        </FormField>
      </FormModal>

      <ConfirmDialog
        open={disableTool !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDisableTool(null);
            setConfirmError(null);
          }
        }}
        title={`下线工具 · ${disableTool?.name ?? ""}`}
        description="下线后该工具的 MCP 调用立即返回 TOOL_NOT_FOUND，并从工具目录消失。"
        tone="danger"
        confirmLabel="确认下线"
        loading={confirming}
        error={confirmError}
        onConfirm={() => void confirmDisable()}
        onCancel={() => {
          setDisableTool(null);
          setConfirmError(null);
        }}
      >
        <p className="text-neutral-text-secondary font-sans text-xs">
          可通过「恢复工具」输入完整名称重新启用；每次覆写都会写入变更记录。
        </p>
      </ConfirmDialog>

      <FormModal
        open={restoreOpen}
        onOpenChange={setRestoreOpen}
        title="恢复已下线工具"
        description="已下线的工具不会出现在目录里，需要输入完整命名空间名。"
        submitLabel="恢复"
        saving={saving}
        error={formError}
        onSubmit={() => void submitRestore()}
      >
        <FormField label="工具名" required hint="例如 crm__delete_record。">
          {(control) => (
            <TextInput
              {...control}
              value={restoreName}
              placeholder="upstream__tool"
              onChange={(event) => setRestoreName(event.target.value)}
            />
          )}
        </FormField>
      </FormModal>
    </div>
  );
}
