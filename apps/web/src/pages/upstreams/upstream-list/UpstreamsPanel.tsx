// Upstreams presentation.
//
// Layout follows the Phase 2 wireframe (S1–S6) and the V2 Signal Grid:
// summary strip → table with signal rails + credentials/last-probe → row
// detail drawer → create/edit form. All data and mutations arrive through
// props; this file owns only local UI state (open drawer / form / confirms).

import { useRef, useState } from "react";
import { FiEdit2, FiInfo, FiPlus, FiPower, FiRefreshCw, FiRotateCcw } from "react-icons/fi";
import { Button } from "../../../components/basics/Button/Button.tsx";
import { IconButton } from "../../../components/basics/IconButton/IconButton.tsx";
import { Tag } from "../../../components/basics/Tag/Tag.tsx";
import { CredentialsBadge } from "../../../components/business/CredentialsBadge/CredentialsBadge.tsx";
import type { UpstreamBreakerDetail } from "../../../components/business/UpstreamDetailDrawer/UpstreamDetailDrawer.tsx";
import { UpstreamDetailDrawer } from "../../../components/business/UpstreamDetailDrawer/UpstreamDetailDrawer.tsx";
import type { UpstreamHealthStatus } from "../../../components/business/UpstreamStatusCard/UpstreamStatusCard.tsx";
import { ConfirmDialog } from "../../../components/composites/ConfirmDialog/ConfirmDialog.tsx";
import {
  DataTable,
  type DataTableColumn,
} from "../../../components/composites/DataTable/DataTable.tsx";
import { ErrorBanner } from "../../../components/composites/ErrorBanner/ErrorBanner.tsx";
import { MetricCard } from "../../../components/composites/MetricCard/MetricCard.tsx";
import { UPSTREAM_STATUS_LABEL, type UpstreamSummary } from "./compute.ts";
import {
  UpstreamForm,
  type TestOutcome,
  type UpstreamDraft,
  type UpstreamFormInitial,
} from "./UpstreamForm.tsx";
import { UpstreamMobileCard } from "./UpstreamMobileCard.tsx";

export type { UpstreamDraft } from "./UpstreamForm.tsx";

export interface UpstreamRow {
  id: number;
  name: string;
  displayName: string;
  url: string;
  transport: string;
  enabled: boolean;
  sensitivity: "normal" | "high";
  status: UpstreamHealthStatus;
  toolCount: number;
  hasHeaders: boolean;
  lastError: string;
  lastCheckedAt: number | null;
  lastCheckedText: string;
  breaker: UpstreamBreakerDetail | null;
}

export interface UpstreamsPanelProps {
  rows: UpstreamRow[];
  summary: UpstreamSummary;
  loading: boolean;
  error: string | null;
  /** `upstreams:write`; viewer loses every mutation affordance. */
  canWrite: boolean;
  onRetry: () => void;
  onSave: (input: UpstreamDraft) => Promise<string | null>;
  onTest: (input: {
    name?: string;
    url: string;
    headers?: Record<string, string>;
  }) => Promise<TestOutcome>;
  onRefresh: (row: UpstreamRow) => Promise<string | null>;
  onOffline: (row: UpstreamRow) => Promise<string | null>;
  onRestore: (row: UpstreamRow) => Promise<string | null>;
}

function rowMenu(
  row: UpstreamRow,
  handlers: {
    onDetail: (trigger: HTMLElement) => void;
    onEdit: () => void;
    onRefresh: () => void;
    onOffline: () => void;
    onRestore: () => void;
  },
  canWrite: boolean,
) {
  const detail = (
    <IconButton
      label={`详情 ${row.name}`}
      icon={<FiInfo aria-hidden />}
      size="sm"
      onClick={(event) => handlers.onDetail(event.currentTarget)}
    />
  );

  // AC-23: viewers can read the detail drawer; every write affordance is
  // absent, not disabled. Without this branch the drawer is unreachable for
  // a viewer because the row itself is not clickable.
  if (!canWrite) return <span className="flex items-center gap-1">{detail}</span>;

  return (
    <span className="flex items-center gap-1">
      {detail}
      {row.enabled ? (
        <>
          <IconButton
            label={`刷新工具 ${row.name}`}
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
  onTest,
  onRefresh,
  onOffline,
  onRestore,
}: UpstreamsPanelProps) {
  const [formTarget, setFormTarget] = useState<UpstreamFormInitial | null>(null);
  const [detailName, setDetailName] = useState<string | null>(null);
  const detailTrigger = useRef<HTMLElement | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [offlineTarget, setOfflineTarget] = useState<UpstreamRow | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<UpstreamRow | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const detailRow = rows.find((row) => row.name === detailName) ?? null;

  const openCreate = () => setFormTarget({ mode: "create" });
  const openEdit = (row: UpstreamRow) => setFormTarget({ mode: "edit", row });

  const openDetail = (row: UpstreamRow, trigger: HTMLElement) => {
    detailTrigger.current = trigger;
    setDetailName(row.name);
  };

  const closeDetail = () => {
    setDetailName(null);
    // Radix cannot restore focus for a row button it never rendered as its
    // Trigger; return it ourselves after the drawer unmounts.
    window.setTimeout(() => detailTrigger.current?.focus(), 0);
  };

  const refresh = async (row: UpstreamRow) => {
    setActionError(null);
    const failure = await onRefresh(row);
    if (failure) setActionError(failure);
  };

  const testDetail = async (row: UpstreamRow) => {
    setActionError(null);
    const outcome = await onTest({ name: row.name, url: row.url });
    if (!outcome.ok) setActionError(outcome.error);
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
      width: "w-[25%]",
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
      width: "w-[8%]",
      render: (row) => (
        <Tag variant="outline" size="sm" className="font-mono uppercase">
          {row.transport}
        </Tag>
      ),
    },
    {
      id: "status",
      header: "状态",
      width: "w-[12%]",
      render: (row) => (
        <Tag variant="signal" signal={row.status} size="sm">
          {UPSTREAM_STATUS_LABEL[row.status]}
        </Tag>
      ),
    },
    {
      id: "credentials",
      header: "凭据",
      width: "w-[11%]",
      render: (row) => <CredentialsBadge configured={row.hasHeaders} />,
    },
    {
      id: "tools",
      header: "工具",
      numeric: true,
      width: "w-[6%]",
      render: (row) => <span className="font-mono tabular-nums">{row.toolCount}</span>,
    },
    {
      id: "lastChecked",
      header: "最近探测",
      width: "w-[11%]",
      render: (row) => (
        <span className="text-neutral-text-secondary font-mono text-xs">{row.lastCheckedText}</span>
      ),
    },
    {
      id: "actions",
      header: "操作",
      width: "w-[27%]",
      render: (row) => (
        <span className="flex items-center gap-1">
          {rowMenu(
            row,
            {
              onDetail: (trigger) => openDetail(row, trigger),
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
      <div className="grid grid-cols-2 gap-md md:grid-cols-3 lg:grid-cols-5">
        <MetricCard label="健康" value={summary.healthy} size="sm" />
        <MetricCard label="降级" value={summary.degraded} size="sm" alert={summary.degraded > 0} />
        <MetricCard label="熔断" value={summary.breaker} size="sm" alert={summary.breaker > 0} />
        <MetricCard label="已下线" value={summary.offline} size="sm" hint="软下线，可重新启用" />
        <MetricCard
          label="未探测"
          value={summary.unknown}
          size="sm"
          hint={summary.unknown > 0 ? "等待首次探活" : undefined}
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
        rowProps={(row) => ({ signal: row.status })}
        renderMobileRow={(row) => (
          <UpstreamMobileCard
            row={row}
            actions={rowMenu(
              row,
              {
                onDetail: (trigger) => openDetail(row, trigger),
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

      <UpstreamDetailDrawer
        open={detailRow !== null}
        onOpenChange={(open) => {
          if (!open) closeDetail();
        }}
        upstream={
          detailRow
            ? {
                name: detailRow.name,
                displayName: detailRow.displayName,
                url: detailRow.url,
                transport: detailRow.transport,
                sensitivity: detailRow.sensitivity,
                status: detailRow.status,
                lastCheckedText:
                  detailRow.lastCheckedAt === null ? null : detailRow.lastCheckedText,
                lastError: detailRow.lastError || null,
                hasHeaders: detailRow.hasHeaders,
                breaker: detailRow.breaker,
              }
            : null
        }
        canWrite={canWrite}
        onTest={() => {
          if (detailRow) void testDetail(detailRow);
        }}
        onEdit={() => {
          if (detailRow) openEdit(detailRow);
        }}
      />

      <UpstreamForm
        open={formTarget !== null}
        initial={formTarget}
        onOpenChange={(open) => {
          if (!open) setFormTarget(null);
        }}
        onSave={onSave}
        onTest={onTest}
      />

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
