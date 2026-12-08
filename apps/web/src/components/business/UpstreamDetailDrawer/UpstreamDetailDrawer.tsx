// Business layer.
//
// Layer contract (see frontend-architecture.md):
//   - May know upstream health, credentials and breaker concepts.
//   - Must NOT fetch. `upstream` arrives as a read model from the page; this
//     component only presents it and forwards the two allowed actions.
//
// The drawer is the one place that answers "why is this upstream unusable".
// It composes the existing SidePanelDetail + KeyValueList instead of inventing
// a second drawer. Destructive actions stay in the row: the drawer only offers
// test + edit, so a diagnosis detour cannot disable an upstream by mistake.

import { type ReactElement, useState } from "react";
import type { BreakerStateDto } from "../../../api/types.ts";
import { Button } from "../../basics/Button/Button.tsx";
import { StatusDot } from "../../basics/StatusDot/StatusDot.tsx";
import { SidePanelDetail } from "../../composites/SidePanelDetail/SidePanelDetail.tsx";
import type { KeyValueItem } from "../../composites/KeyValueList/KeyValueList.tsx";
import { cn } from "../../../lib/cn.ts";
import { CredentialsBadge } from "../CredentialsBadge/CredentialsBadge.tsx";
import type { UpstreamHealthStatus } from "../UpstreamStatusCard/UpstreamStatusCard.tsx";

export interface UpstreamBreakerDetail {
  state: BreakerStateDto;
  consecutiveFailures: number;
  failureThreshold: number;
  /** Oldest → newest; five segments in the V2 signal grid. */
  timeline?: BreakerStateDto[];
}

export interface UpstreamDetail {
  name: string;
  displayName?: string;
  url: string;
  transport: string;
  sensitivity: "normal" | "high";
  status: UpstreamHealthStatus;
  /** Human-formatted relative time, e.g. "12s 前"; null when never probed. */
  lastCheckedText: string | null;
  /** Already redacted by the API (safeMessage); no client formatting. */
  lastError: string | null;
  hasHeaders: boolean;
  breaker: UpstreamBreakerDetail | null;
}

export interface UpstreamDetailDrawerProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  upstream: UpstreamDetail | null;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  /** False for a viewer: read-only means absent, not disabled. */
  canWrite?: boolean;
  onTest?: () => void;
  onEdit?: () => void;
  /** Optional row action that opens the drawer; focus returns here on close. */
  trigger?: ReactElement;
}

const TIMELINE_TONE: Record<BreakerStateDto, string> = {
  closed: "bg-status-success-6",
  "half-open": "bg-status-warning-6",
  open: "bg-status-error-6",
};

function BreakerTimeline({ breaker }: { breaker: UpstreamBreakerDetail }) {
  const timeline = breaker.timeline ?? [];
  if (timeline.length === 0) return null;

  // Segments are positional history, not entities. Key by state + occurrence
  // rather than array index: the same five slots can change state in place,
  // and the key stays meaningful without tripping the index-key lint.
  const occurrences = new Map<BreakerStateDto, number>();
  const segments = timeline.map((state) => {
    const occurrence = (occurrences.get(state) ?? 0) + 1;
    occurrences.set(state, occurrence);
    return (
      <li
        key={`${state}-${occurrence}`}
        data-state={state}
        className={cn("h-1 w-[18px] rounded-full", TIMELINE_TONE[state])}
      />
    );
  });

  return (
    <ul aria-label="熔断时间线" className="m-0 flex list-none items-center gap-1 p-0">
      {segments}
    </ul>
  );
}

export function UpstreamDetailDrawer({
  open,
  onOpenChange,
  upstream,
  loading = false,
  error,
  onRetry,
  canWrite = false,
  onTest,
  onEdit,
  trigger,
}: UpstreamDetailDrawerProps) {
  const [internalOpen, setInternalOpen] = useState(false);
  const controlled = open !== undefined;
  const actualOpen = controlled ? open : internalOpen;

  const setOpen = (next: boolean) => {
    if (!controlled) setInternalOpen(next);
    onOpenChange?.(next);
  };

  const title = upstream ? `上游详情 · ${upstream.name}` : "上游详情";

  const items: KeyValueItem[] =
    upstream === null
      ? []
      : [
          {
            label: "状态",
            value: <StatusDot status={upstream.status} />,
            mono: false,
          },
          {
            label: "URL",
            value: upstream.url,
          },
          {
            label: "传输 / 数据等级",
            value: `${upstream.transport} · ${upstream.sensitivity === "high" ? "高敏" : "普通"}`,
          },
          {
            label: "凭据",
            value: <CredentialsBadge configured={upstream.hasHeaders} />,
            mono: false,
          },
          {
            label: "最近探测",
            value: upstream.lastCheckedText ?? "尚未探测",
          },
          {
            label: "最近错误",
            value: upstream.lastError ?? "无记录",
            tone: upstream.lastError ? "danger" : "default",
            mono: false,
          },
        ];

  const footer =
    upstream && canWrite ? (
      <div className="flex flex-wrap items-center gap-sm">
        <Button variant="secondary" onClick={onTest}>
          测试连接
        </Button>
        <Button onClick={onEdit}>编辑</Button>
      </div>
    ) : undefined;

  return (
    <SidePanelDetail
      open={actualOpen}
      onOpenChange={setOpen}
      title={title}
      description={upstream?.displayName}
      items={items}
      listLabel={title}
      loading={loading}
      error={error}
      onRetry={onRetry}
      footer={footer}
      trigger={trigger}
    >
      {upstream?.breaker ? (
        <section aria-label="熔断状态" className="flex flex-col gap-sm">
          <div className="flex items-baseline justify-between gap-sm">
            <h3 className="text-neutral-text-primary font-sans text-sm font-medium">熔断状态</h3>
            <span className="text-neutral-text-secondary font-mono text-xs">
              {upstream.breaker.consecutiveFailures} / {upstream.breaker.failureThreshold}
            </span>
          </div>
          <p className="text-neutral-text-secondary font-sans text-xs">
            {`breaker ${upstream.breaker.state} · 最近五次状态`}
          </p>
          <BreakerTimeline breaker={upstream.breaker} />
        </section>
      ) : null}
    </SidePanelDetail>
  );
}
