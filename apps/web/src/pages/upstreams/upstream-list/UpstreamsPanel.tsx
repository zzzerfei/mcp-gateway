// Upstreams presentation.
//
// Layout follows wireframe S4③ (summary strip + registry table) and S5② (a
// soft-offline confirm that spells out impact and the recovery path). All data
// and mutations arrive through props; this file owns only dialog state and
// field validation.
//
// Deliberate deviations from the wireframe, documented in the B4b report:
//   - There is no per-upstream "last probe" column: GET /api/upstreams returns
//     lastStatus but not lastCheckedAt, and inventing a timestamp would be a
//     lie. "未探测" is shown instead of pretending an unknown status is green.
//   - There is no "熔断" summary card: breaker state is in-process and not part
//     of the upstream contract yet (B5 owns the breaker page).
//   - The form has name/url/sensitivity only. The schema stores owner/remark/
//     timeout/concurrency and encrypted credentials, but no API accepts them;
//     the page must not render fields that silently do nothing.

import { useState } from "react";
import { FiEdit2, FiPlus, FiPower, FiRefreshCw, FiRotateCcw } from "react-icons/fi";
import { IconButton } from "../../../components/basics/IconButton/IconButton.tsx";
import { Button } from "../../../components/basics/Button/Button.tsx";
import { StatusDot } from "../../../components/basics/StatusDot/StatusDot.tsx";
import { Tag } from "../../../components/basics/Tag/Tag.tsx";
import type { UpstreamHealthStatus } from "../../../components/business/UpstreamStatusCard/UpstreamStatusCard.tsx";
import { ConfirmDialog } from "../../../components/composites/ConfirmDialog/ConfirmDialog.tsx";
import {
  DataTable,
  type DataTableColumn,
} from "../../../components/composites/DataTable/DataTable.tsx";
import { ErrorBanner } from "../../../components/composites/ErrorBanner/ErrorBanner.tsx";
import { FormModal } from "../../../components/composites/FormModal/FormModal.tsx";
import { MetricCard } from "../../../components/composites/MetricCard/MetricCard.tsx";
import type { UpstreamSummary } from "./compute.ts";
import {
  UpstreamFormFields,
  type UpstreamFormState,
  validateUpstreamForm,
} from "./UpstreamFormFields.tsx";
import { UpstreamMobileCard } from "./UpstreamMobileCard.tsx";

export interface UpstreamDraft {
  name: string;
  url: string;
  sensitivity: "normal" | "high";
}

export interface UpstreamRow {
  id: number;
  name: string;
  displayName: string;
  url: string;
  transport: string;
  enabled: boolean;
  sensitivity: "normal" | "high";
  status: UpstreamHealthStatus;
  statusLabel?: string;
  toolCount: number;
}

export interface UpstreamsPanelProps {
  rows: UpstreamRow[];
  summary: UpstreamSummary;
  loading: boolean;
  error: string | null;
  /** `upstreams:write`; viewer loses every mutation affordance. */
  canWrite: boolean;
  onRetry: () => void;
  /** Returns an inline error message, or null after a successful write. */
  onSave: (input: UpstreamDraft) => Promise<string | null>;
  onRefresh: (row: UpstreamRow) => Promise<string | null>;
  onOffline: (row: UpstreamRow) => Promise<string | null>;
  onRestore: (row: UpstreamRow) => Promise<string | null>;
}

function rowMenu(
  row: UpstreamRow,
  handlers: {
    onEdit: () => void;
    onRefresh: () => void;
    onOffline: () => void;
    onRestore: () => void;
  },
  canWrite: boolean,
) {
  if (!canWrite) return null;

  return (
    <span className="flex items-center gap-1">
      {row.enabled ? (
        <>
          <IconButton
            label={`测试并刷新 ${row.name}`}
            icon={<FiRefreshCw aria-hidden />}
            size="sm"
            onClick={handlers.onRefresh}
          />
          <IconButton
            label={`编辑 ${row.name}`}
            icon={<FiEdit2 aria-hidden />}
            size="sm"
            onClick={handlers.onEdit}
          />
          <IconButton
            label={`下线 ${row.name}`}
            icon={<FiPower aria-hidden />}
            size="sm"
            variant="danger"
            onClick={handlers.onOffline}
          />
        </>
      ) : (
        <>
          <IconButton
            label={`重新启用 ${row.name}`}
            icon={<FiRotateCcw aria-hidden />}
            size="sm"
            onClick={handlers.onRestore}
          />
          <IconButton
            label={`编辑 ${row.name}`}
            icon={<FiEdit2 aria-hidden />}
            size="sm"
            onClick={handlers.onEdit}
          />
        </>
      )}
    </span>
  );
}

export function UpstreamsPanel({
  rows,
  summary,
  loading,
  error,
  canWrite,
  onRetry,
  onSave,
  onRefresh,
  onOffline,
  onRestore,
}: UpstreamsPanelProps) {
  const [form, setForm] = useState<UpstreamFormState | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [offlineTarget, setOfflineTarget] = useState<UpstreamRow | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<UpstreamRow | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const openCreate = () => {
    setForm({ mode: "create", name: "", url: "", sensitivity: "normal" });
    setFormError(null);
  };

  const openEdit = (row: UpstreamRow) => {
    setForm({ mode: "edit", name: row.name, url: row.url, sensitivity: row.sensitivity });
    setFormError(null);
  };

  const submitForm = async () => {
    if (!form) return;
    const message = validateUpstreamForm(form);
    setFormError(message);
    if (message) return;

    setSaving(true);
    const failure = await onSave({
      name: form.name,
      url: form.url,
      sensitivity: form.sensitivity,
    });
    setSaving(false);
    if (failure) setFormError(failure);
    else setForm(null);
  };

  const refresh = async (row: UpstreamRow) => {
    setActionError(null);
    const failure = await onRefresh(row);
    if (failure) setActionError(failure);
  };

  const confirmOffline = async () => {
    if (!offlineTarget) return;
    setConfirming(true);
    const failure = await onOffline(offlineTarget);
    setConfirming(false);
    if (failure) setConfirmError(failure);
    else {
      setOfflineTarget(null);
      setConfirmError(null);
    }
  };

  const confirmRestore = async () => {
    if (!restoreTarget) return;
    setConfirming(true);
    const failure = await onRestore(restoreTarget);
    setConfirming(false);
    if (failure) setConfirmError(failure);
    else {
      setRestoreTarget(null);
      setConfirmError(null);
    }
  };

  const columns: DataTableColumn<UpstreamRow>[] = [
    {
      id: "name",
      header: "名称",
      width: "w-[26%]",
      truncate: true,
      title: (row) => row.name,
      render: (row) => (
        <span className="flex min-w-0 flex-col">
          <span className="text-neutral-text-primary truncate font-mono text-sm">{row.name}</span>
          {row.displayName && row.displayName !== row.name ? (
            <span className="text-neutral-text-secondary truncate font-sans text-xs">
              {row.displayName}
            </span>
          ) : null}
        </span>
      ),
    },
    {
      id: "transport",
      header: "传输",
      width: "w-[10%]",
      render: (row) => (
        <Tag variant="outline" size="sm" className="font-mono uppercase">
          {row.transport}
        </Tag>
      ),
    },
    {
      id: "status",
      header: "状态",
      width: "w-[16%]",
      render: (row) => <StatusDot status={row.status} label={row.statusLabel} />,
    },
    {
      id: "tools",
      header: "工具",
      numeric: true,
      width: "w-[10%]",
      render: (row) => <span className="font-mono tabular-nums">{row.toolCount}</span>,
    },
    {
      id: "sensitivity",
      header: "数据等级",
      width: "w-[14%]",
      render: (row) =>
        row.sensitivity === "high" ? (
          <Tag variant="warning" size="sm">
            高敏
          </Tag>
        ) : (
          <span className="text-neutral-text-secondary font-sans text-xs">普通</span>
        ),
    },
    {
      id: "actions",
      header: "操作",
      width: "w-[22%]",
      render: (row) => (
        <span className="flex items-center gap-1">
          {rowMenu(
            row,
            {
              onEdit: () => openEdit(row),
              onRefresh: () => void refresh(row),
              onOffline: () => {
                setConfirmError(null);
                setOfflineTarget(row);
              },
              onRestore: () => {
                setConfirmError(null);
                setRestoreTarget(row);
              },
            },
            canWrite,
          )}
        </span>
      ),
    },
  ];

  const empty = {
    title: "还没有上游",
    description:
      "注册一个 HTTP MCP Server 后，它提供的工具会以 upstream__tool 命名空间出现在工具目录。",
    action: canWrite ? { label: "新增上游", onClick: openCreate } : undefined,
  };

  return (
    <div className="flex flex-col gap-lg">
      <div className="grid grid-cols-2 gap-md lg:grid-cols-4">
        <MetricCard label="健康" value={summary.healthy} size="sm" />
        <MetricCard label="降级" value={summary.degraded} size="sm" alert={summary.degraded > 0} />
        <MetricCard label="已下线" value={summary.offline} size="sm" hint="软下线，可重新启用" />
        <MetricCard
          label="未探测"
          value={summary.unknown}
          size="sm"
          hint={summary.unknown > 0 ? "等待首次连接探测" : undefined}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-sm">
        <p className="text-neutral-text-secondary font-sans text-xs">
          {`${rows.length} 个上游 · ${rows.reduce((sum, row) => sum + row.toolCount, 0)} 个工具`}
        </p>
        <div className="flex items-center gap-sm">
          <Button
            variant="secondary"
            size="sm"
            icon={<FiRefreshCw aria-hidden />}
            onClick={onRetry}
          >
            刷新
          </Button>
          {canWrite ? (
            <Button size="sm" icon={<FiPlus aria-hidden />} onClick={openCreate}>
              新增上游
            </Button>
          ) : null}
        </div>
      </div>

      {actionError ? (
        <ErrorBanner
          message={actionError}
          variant="error"
          action={{ label: "关闭", onClick: () => setActionError(null) }}
        />
      ) : null}

      <DataTable
        label="上游服务"
        columns={columns}
        rows={rows}
        rowKey={(row) => String(row.id)}
        loading={loading}
        error={error}
        onRetry={onRetry}
        empty={empty}
        renderMobileRow={(row) => (
          <UpstreamMobileCard
            row={row}
            actions={rowMenu(
              row,
              {
                onEdit: () => openEdit(row),
                onRefresh: () => void refresh(row),
                onOffline: () => {
                  setConfirmError(null);
                  setOfflineTarget(row);
                },
                onRestore: () => {
                  setConfirmError(null);
                  setRestoreTarget(row);
                },
              },
              canWrite,
            )}
          />
        )}
      />

      <FormModal
        open={form !== null}
        onOpenChange={(open) => {
          if (!open) setForm(null);
        }}
        title={form?.mode === "edit" ? `编辑上游 · ${form.name}` : "新增上游"}
        description={
          form?.mode === "edit"
            ? "保存即重新连接上游并替换工具快照；已存在的工具覆写不会丢失。"
            : "注册后立即拉取 tools/list，工具会以 upstream__tool 命名空间出现在目录中。"
        }
        onSubmit={() => void submitForm()}
        submitLabel={form?.mode === "edit" ? "保存并刷新工具" : "注册并同步工具"}
        saving={saving}
        error={formError}
        size="md"
      >
        {form ? (
          <UpstreamFormFields
            form={form}
            onNameChange={(name) => setForm((current) => current && { ...current, name })}
            onUrlChange={(url) => setForm((current) => current && { ...current, url })}
            onSensitivityChange={(sensitivity) =>
              setForm((current) => current && { ...current, sensitivity })
            }
          />
        ) : null}
      </FormModal>

      <ConfirmDialog
        open={offlineTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setOfflineTarget(null);
            setConfirmError(null);
          }
        }}
        title={`下线上游 · ${offlineTarget?.name ?? ""}`}
        description="软下线：保留配置与凭据，可随时重新启用。"
        tone="danger"
        confirmLabel="确认下线"
        loading={confirming}
        error={confirmError}
        onConfirm={() => void confirmOffline()}
        onCancel={() => {
          setOfflineTarget(null);
          setConfirmError(null);
        }}
      >
        <ul className="text-neutral-text-secondary flex list-none flex-col gap-1 p-0 font-sans text-xs">
          <li>{`${offlineTarget?.toolCount ?? 0} 个工具将从 tools/list 与工具目录消失`}</li>
          <li>在线 MCP 会话会收到 notifications/tools/list_changed</li>
          <li className="text-neutral-text-primary">已下线不算降级；可随时「重新启用」。</li>
        </ul>
      </ConfirmDialog>

      <ConfirmDialog
        open={restoreTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRestoreTarget(null);
            setConfirmError(null);
          }
        }}
        title={`重新启用 · ${restoreTarget?.name ?? ""}`}
        description="会先连接上游并刷新工具快照；连接失败则保持下线状态。"
        confirmLabel="重新启用"
        loading={confirming}
        error={confirmError}
        onConfirm={() => void confirmRestore()}
        onCancel={() => {
          setRestoreTarget(null);
          setConfirmError(null);
        }}
      />
    </div>
  );
}
