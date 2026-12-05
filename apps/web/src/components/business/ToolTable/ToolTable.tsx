// Business layer.
//
// Layer contract (see frontend-architecture.md):
//   - May know gateway domain concepts (upstream, tool, RBAC impact, rate limit).
//   - Must NOT fetch; groups, states and action callbacks arrive as props.
//
// Wireframe S2④: the catalog groups tools by upstream, and each row carries the
// impact badge. Composites/DataTable already switches to a card renderer below
// 28rem of its own container, so the mobile shape is one implementation, not a
// second table.
//
// The default impact cell is a read-only badge. `renderImpact` exists so the
// Tools page can swap in the hover popover (wireframe S3④) without this
// component importing the permissions page or fetching hit-chain data.

import type { ReactNode } from "react";
import { FiServer } from "react-icons/fi";
import { Tag } from "../../basics/Tag/Tag.tsx";
import {
  DataTable,
  type DataTableColumn,
  type DataTableEmptyState,
} from "../../composites/DataTable/DataTable.tsx";
import { cn } from "../../../lib/cn.ts";
import { ImpactBadge } from "../ImpactBadge/ImpactBadge.tsx";

export type ToolState = "enabled" | "offline";

export interface ToolTableImpact {
  ruleCount: number;
  /** A deny rule hits this tool; the badge turns red. */
  hasDeny: boolean;
}

export interface ToolTableItem {
  id: string;
  name: string;
  description: string;
  impact: ToolTableImpact;
  /** e.g. "60/min"; omitted renders the default "默认". */
  rateLimit?: string;
  state: ToolState;
  /** Touches sensitive data; surfaced as a text tag, not just a colour. */
  sensitive?: boolean;
  /** Description/quota overridden in the admin console. */
  overridden?: boolean;
}

export interface ToolTableGroup {
  id: string;
  upstream: string;
  tools: ToolTableItem[];
}

export interface ToolTableProps {
  groups: ToolTableGroup[];
  /** Accessible name for the loading/empty table. */
  label?: string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  /** Replaces the read-only ImpactBadge, e.g. with an ImpactPopover. */
  renderImpact?: (tool: ToolTableItem) => ReactNode;
  /** Row actions supplied by the page (edit / disable / probe). */
  renderActions?: (tool: ToolTableItem) => ReactNode;
  className?: string;
}

function StateTags({ tool }: { tool: ToolTableItem }) {
  return (
    <span className="flex flex-wrap items-center gap-1">
      <Tag variant={tool.state === "enabled" ? "success" : "neutral"} size="sm">
        {tool.state === "enabled" ? "在线" : "下线"}
      </Tag>
      {tool.sensitive ? (
        <Tag variant="warning" size="sm">
          敏感
        </Tag>
      ) : null}
      {tool.overridden ? (
        <Tag variant="outline" size="sm">
          已覆写
        </Tag>
      ) : null}
    </span>
  );
}

function RateLimit({ tool }: { tool: ToolTableItem }) {
  return tool.rateLimit ? (
    <span className="text-neutral-text-primary font-mono text-xs tabular-nums">
      {tool.rateLimit}
    </span>
  ) : (
    <span className="text-neutral-text-secondary font-sans text-xs">默认</span>
  );
}

export function ToolTable({
  groups,
  label = "工具目录",
  loading = false,
  error,
  onRetry,
  emptyTitle,
  emptyDescription,
  renderImpact,
  renderActions,
  className,
}: ToolTableProps) {
  const columns: DataTableColumn<ToolTableItem>[] = [
    {
      id: "tool",
      header: "工具",
      width: "w-[24%]",
      truncate: true,
      title: (tool) => tool.name,
      render: (tool) => (
        <span className="font-mono text-xs md:text-sm" data-state={tool.state}>
          {tool.name}
        </span>
      ),
    },
    {
      id: "description",
      header: "描述",
      width: "w-[30%]",
      truncate: true,
      title: (tool) => tool.description,
      render: (tool) => <span className="font-sans text-xs md:text-sm">{tool.description}</span>,
    },
    {
      id: "impact",
      header: "影响",
      width: "w-[14%]",
      render: (tool) =>
        renderImpact ? (
          renderImpact(tool)
        ) : (
          <ImpactBadge
            rules={tool.impact.ruleCount}
            variant={tool.impact.hasDeny ? "warn" : "neutral"}
          />
        ),
    },
    {
      id: "rate-limit",
      header: "限流",
      width: "w-[10%]",
      render: (tool) => <RateLimit tool={tool} />,
    },
    {
      id: "state",
      header: "状态",
      width: "w-[14%]",
      render: (tool) => <StateTags tool={tool} />,
    },
  ];

  if (renderActions) {
    columns.push({
      id: "actions",
      header: "操作",
      width: "w-[8%]",
      render: (tool) => <span className="flex items-center gap-1">{renderActions(tool)}</span>,
    });
  }

  const empty: DataTableEmptyState = {
    title: emptyTitle ?? "暂无工具",
    description: emptyDescription,
    icon: <FiServer />,
  };

  const renderMobileRow = (tool: ToolTableItem) => (
    <div className="border-neutral-border bg-neutral-bg-container flex flex-col gap-2 rounded-md border p-md">
      <div className="flex items-start justify-between gap-sm">
        <p className="text-neutral-text-primary min-w-0 truncate font-mono text-sm">{tool.name}</p>
        {renderImpact ? (
          renderImpact(tool)
        ) : (
          <ImpactBadge
            rules={tool.impact.ruleCount}
            variant={tool.impact.hasDeny ? "warn" : "neutral"}
          />
        )}
      </div>

      <p className="text-neutral-text-secondary line-clamp-2 font-sans text-xs">
        {tool.description}
      </p>

      <div className="flex flex-wrap items-center justify-between gap-sm">
        <StateTags tool={tool} />
        <RateLimit tool={tool} />
      </div>

      {renderActions ? (
        <div className="flex flex-wrap items-center gap-2 pt-1">{renderActions(tool)}</div>
      ) : null}
    </div>
  );

  // Loading / error / completely empty: one structure, same columns, so the
  // catalog never collapses into a blank page (DESIGN.md §4).
  if (loading || error || groups.length === 0) {
    return (
      <DataTable
        label={label}
        columns={columns}
        rows={[]}
        rowKey={(tool) => tool.id}
        loading={loading}
        error={error}
        onRetry={onRetry}
        empty={empty}
        className={className}
      />
    );
  }

  return (
    <div className={cn("flex flex-col gap-lg", className)}>
      {groups.map((group) => (
        <section
          key={group.id}
          aria-label={`${group.upstream} 工具分组`}
          className="flex flex-col gap-sm"
        >
          <h3 className="text-neutral-text-secondary flex items-center gap-1.5 font-sans text-xs">
            <FiServer aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="text-neutral-text-primary font-mono text-sm">{group.upstream}</span>
            <span>{group.tools.length} 个工具</span>
          </h3>

          <DataTable
            label={`${group.upstream} 工具`}
            columns={columns}
            rows={group.tools}
            rowKey={(tool) => tool.id}
            empty={empty}
            renderMobileRow={renderMobileRow}
          />
        </section>
      ))}
    </div>
  );
}
