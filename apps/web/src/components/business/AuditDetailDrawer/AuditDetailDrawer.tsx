// Business layer.
//
// Layer contract (see frontend-architecture.md):
//   - May know gateway audit concepts (request id, redaction, safeMessage).
//   - Must NOT fetch. The selected record arrives as a prop; loading and error
//     are states the page already owns.
//
// Wireframe S2③: the drawer drills down without leaving the ledger. The two
// error channels are deliberately separated — `originalError` is the internal
// trace (RBAC rule, upstream text) and `safeMessage` is the only thing the model
// ever saw. Rendering them under different headings is what stops a future
// "just show the error" shortcut from leaking the internal one to callers.
//
// The args digest is a CodeBlock rather than a KeyValueList value: it is JSON
// run data, it wraps, and it is the one field an operator copies out.

import type { ReactNode } from "react";
import { Tag } from "../../basics/Tag/Tag.tsx";
import type { DrawerSize } from "../../basics/Drawer/Drawer.tsx";
import { CodeBlock } from "../../basics/CodeBlock/CodeBlock.tsx";
import type { KeyValueItem, KeyValueTone } from "../../composites/KeyValueList/KeyValueList.tsx";
import { SidePanelDetail } from "../../composites/SidePanelDetail/SidePanelDetail.tsx";
import { cn } from "../../../lib/cn.ts";
import type { AuditEvent, AuditResult, AuditResultStatus } from "../AuditTable/AuditTable.tsx";

export interface AuditDetail {
  requestId: string;
  event: AuditEvent;
  occurredAt: string;
  user: string;
  /** Caller role at the time of the call, e.g. "intern". */
  role?: string;
  /** Masked key name, e.g. "mgw_7f3a". */
  keyName?: string;
  /** Human label attached to the key, e.g. "客服中台". */
  keyLabel?: string;
  tool?: string;
  upstream?: string;
  durationMs?: number;
  /** Time spent waiting for a concurrency slot. */
  queueMs?: number;
  result: AuditResult;
  sensitive?: boolean;
  sourceIp?: string;
  /** Redacted JSON, shown as the run's argument digest. */
  argsSummary?: string;
  /** Number of PII fields masked before the audit row was written. */
  redactedCount?: number;
  redactedFields?: string[];
  /** Internal-only; never shown to the model. */
  originalError?: string;
  /** The message returned to the caller/model. */
  safeMessage?: string;
}

export interface AuditDetailDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  detail?: AuditDetail | null;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  size?: DrawerSize;
}

const RESULT_LABEL: Record<AuditResultStatus, string> = {
  success: "200",
  forbidden: "FORBIDDEN",
  busy: "UPSTREAM_BUSY",
  timeout: "UPSTREAM_TIMEOUT",
  observe: "observe",
};

const RESULT_TONE: Record<AuditResultStatus, KeyValueTone> = {
  success: "success",
  forbidden: "danger",
  busy: "danger",
  timeout: "danger",
  observe: "default",
};

function redactionLabel(detail: AuditDetail): string {
  if (!detail.redactedCount) {
    return "未命中 PII";
  }

  return `${detail.redactedCount} 处 PII · 已入库前脱敏`;
}

function buildItems(detail: AuditDetail): KeyValueItem[] {
  const items: KeyValueItem[] = [
    { id: "request-id", label: "请求 ID", value: detail.requestId },
    {
      id: "event",
      label: "事件",
      value: (
        <span
          data-event={detail.event}
          className={cn(detail.event === "rbac_would_forbid" ? "text-status-warning-7" : undefined)}
        >
          {detail.event}
        </span>
      ),
    },
    {
      id: "caller",
      label: "使用者",
      value: detail.role ? `${detail.user} / ${detail.role}` : detail.user,
    },
    {
      id: "key",
      label: "Key",
      value:
        detail.keyName === undefined
          ? "—"
          : detail.keyLabel
            ? `${detail.keyName} · ${detail.keyLabel}`
            : detail.keyName,
    },
    { id: "tool", label: "工具", value: detail.tool ?? "—" },
    {
      id: "upstream",
      label: "上游",
      value: detail.upstream ? `${detail.upstream}${detail.sensitive ? " · 敏感" : ""}` : "—",
    },
    {
      id: "result",
      label: "结果",
      tone: RESULT_TONE[detail.result.status],
      value: detail.result.code ?? RESULT_LABEL[detail.result.status],
    },
  ];

  if (detail.durationMs !== undefined) {
    items.splice(6, 0, {
      id: "duration",
      label: "耗时",
      value: `${detail.durationMs}ms${detail.queueMs === undefined ? "" : ` · 队列 ${detail.queueMs}ms`}`,
    });
  }

  items.push({
    id: "redaction",
    label: "脱敏",
    value: redactionLabel(detail),
    tone: detail.redactedCount ? "warning" : "default",
    mono: false,
  });

  if (detail.sourceIp) {
    items.push({ id: "source-ip", label: "来源 IP", value: detail.sourceIp });
  }

  items.push({
    id: "sensitive",
    label: "敏感",
    value: detail.sensitive ? (
      <Tag variant="danger" size="sm">
        敏感数据
      </Tag>
    ) : (
      "无"
    ),
    mono: false,
  });

  if (detail.safeMessage) {
    items.push({
      id: "safe-message",
      label: "返回模型",
      value: detail.safeMessage,
      mono: false,
    });
  }

  return items;
}

export function AuditDetailDrawer({
  open,
  onOpenChange,
  detail,
  loading = false,
  error,
  onRetry,
  size = "lg",
}: AuditDetailDrawerProps) {
  const title = detail ? `审计详情 · ${detail.requestId}` : "审计详情";
  const description = detail ? `${detail.event} · ${detail.occurredAt}` : undefined;
  const items = detail ? buildItems(detail) : [];

  const sections: ReactNode = detail ? (
    <div className="flex flex-col gap-lg">
      {detail.argsSummary ? (
        <CodeBlock
          title="参数摘要"
          code={detail.argsSummary}
          variant="mono"
          size="sm"
          copyable={false}
        />
      ) : null}

      {detail.originalError ? (
        <CodeBlock
          title="错误原文（仅审计可见，不进模型）"
          code={detail.originalError}
          variant="mono"
          size="sm"
          copyable={false}
        />
      ) : null}

      <p className="border-neutral-divider text-neutral-text-secondary border-t pt-sm font-sans text-xs">
        错误原文只进审计；模型只看到 safeMessage。
      </p>
    </div>
  ) : null;

  return (
    <SidePanelDetail
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      items={items}
      listLabel="审计详情字段"
      loading={loading}
      error={error}
      onRetry={onRetry}
      size={size}
      emptyText="暂无审计详情"
    >
      {sections}
    </SidePanelDetail>
  );
}
