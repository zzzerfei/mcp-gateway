// Business layer.
//
// Layer contract (see frontend-architecture.md):
//   - May know gateway domain concepts (roles, rules, visible tools, API keys).
//   - Must NOT fetch. The draft rules stay in the page; this drawer only shows
//     the impact the page computed from them, and reports intent via callbacks.
//
// Wireframe S3② / hifi-A: a right-side drawer that overlays the permissions
// page (never a route), so the unsaved rule draft survives. It is the
// "look before you leap" step: 412→430 visible tools, the 7d usage band, what
// is gained and lost, which keys are affected, then apply or roll back.
//
// `variant="applied"` reuses the same drawer after the mutation; the rollback
// button is the same visual weight as close (DESIGN.md §3: dangerous actions
// must not be dressed up as the primary CTA).

import { FiCheckCircle } from "react-icons/fi";
import { Button } from "../../basics/Button/Button.tsx";
import { Tag } from "../../basics/Tag/Tag.tsx";
import { Chart, type ChartDatum } from "../../composites/Chart/Chart.tsx";
import { SidePanelDetail } from "../../composites/SidePanelDetail/SidePanelDetail.tsx";
import { cn } from "../../../lib/cn.ts";

export type ImpactPreviewVariant = "dry-run" | "applied";

export interface ImpactPreviewChip {
  /** Stable key; supply it when the same pattern repeats in one list. */
  id?: string;
  /** Tool name or wildcard rule, e.g. `crm__secret.export`. */
  pattern: string;
  callsPerWeek?: number;
  sensitive?: boolean;
}

export interface ImpactPreviewKey {
  id: string;
  name: string;
  /** Masked key hint, e.g. "mgw_7f3a". */
  hint?: string;
}

export interface ImpactPreviewTool {
  name: string;
  ruleCount: number;
}

export interface ImpactPreviewData {
  beforeVisible: number;
  afterVisible: number;
  affectedKeyCount: number;
  /** Calls made by this role in the last 7 days (the impact band). */
  callsLast7d: number;
  blocked: number;
  newlyAllowed: number;
  gained: ImpactPreviewChip[];
  gainedTotal?: number;
  lost: ImpactPreviewChip[];
  lostTotal?: number;
  affectedTools?: ImpactPreviewTool[];
  dailyCalls?: ChartDatum[];
  affectedKeys: ImpactPreviewKey[];
}

export interface ImpactPreviewDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  roleName: string;
  impact: ImpactPreviewData;
  variant?: ImpactPreviewVariant;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  applying?: boolean;
  appliedAt?: string;
  onApply?: () => void;
  onRollback?: () => void;
  onOpenChanges?: () => void;
  /**
   * `rbac:write`. Admin may preview but not apply/roll back, so the drawer's
   * footer loses those actions while keeping the impact data readable.
   */
  canApply?: boolean;
}

const numberFormat = (value: number) => value.toLocaleString("en-US");

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    // flex-col-reverse keeps the visual order value-first (hifi-A) while the
    // DOM stays dt → dd, which is the order a screen reader announces.
    <div className="border-neutral-border bg-neutral-bg-elevated flex flex-col-reverse gap-1 rounded-md border px-md py-sm">
      <dt className="text-neutral-text-secondary font-sans text-xs">{label}</dt>
      <dd className="text-neutral-text-primary font-mono text-2xl font-medium tabular-nums">
        {numberFormat(value)}
      </dd>
    </div>
  );
}

function ChipList({
  title,
  chips,
  total,
  tone,
}: {
  title: string;
  chips: ImpactPreviewChip[];
  total?: number;
  tone: "gained" | "lost";
}) {
  const more = total === undefined ? 0 : Math.max(0, total - chips.length);

  return (
    <section aria-label={title} className="flex flex-col gap-sm">
      <h3 className="text-neutral-text-primary font-sans text-sm font-medium">{title}</h3>

      <ul className="flex list-none flex-wrap gap-1.5 p-0">
        {chips.map((chip) => (
          <li
            key={chip.id ?? chip.pattern}
            className={cn(
              "inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 font-mono text-xs",
              tone === "gained"
                ? "border-status-success-6/40 bg-status-success-1 text-status-success-7"
                : "border-status-error-6/40 bg-status-error-1 text-status-error-6",
            )}
          >
            <span className="break-all">{chip.pattern}</span>
            {chip.callsPerWeek !== undefined ? (
              <span className="text-neutral-text-secondary">{`· ${chip.callsPerWeek} 次/7d`}</span>
            ) : null}
            {chip.sensitive ? (
              <>
                <span aria-hidden="true">⚠</span>
                <span className="sr-only">，敏感</span>
              </>
            ) : null}
          </li>
        ))}

        {more > 0 ? (
          <li className="border-neutral-border text-neutral-text-secondary inline-flex items-center rounded-sm border border-dashed px-1.5 py-0.5 font-mono text-xs">
            {`+${more} 更多`}
          </li>
        ) : null}
      </ul>
    </section>
  );
}

export function ImpactPreviewDrawer({
  open,
  onOpenChange,
  roleName,
  impact,
  variant = "dry-run",
  loading = false,
  error,
  onRetry,
  applying = false,
  appliedAt,
  onApply,
  onRollback,
  onOpenChanges,
  canApply = true,
}: ImpactPreviewDrawerProps) {
  const applied = variant === "applied";
  const close = () => onOpenChange(false);

  const description = applied
    ? appliedAt
      ? `已应用 · ${appliedAt}`
      : "已应用"
    : canApply
      ? "保存前先看：谁可见 / 失去什么 / 近 7d 实际调用"
      : "只读预演：管理员可以查看影响，不能应用或回滚";

  const footer = !canApply ? (
    <Button variant="secondary" onClick={close}>
      关闭
    </Button>
  ) : applied ? (
    <>
      <Button variant="secondary" onClick={close}>
        关闭
      </Button>
      <Button variant="secondary" onClick={onRollback}>
        回滚此变更
      </Button>
    </>
  ) : (
    <>
      <Button variant="secondary" onClick={close}>
        再想想
      </Button>
      <Button onClick={onApply} loading={applying}>
        应用规则
      </Button>
    </>
  );

  return (
    <SidePanelDetail
      open={open}
      onOpenChange={onOpenChange}
      title={`影响面预演 · ${roleName}`}
      description={description}
      size="lg"
      loading={loading}
      error={error}
      onRetry={onRetry}
      footer={footer}
    >
      <div className="flex flex-col gap-lg">
        {applied ? (
          <div
            role="status"
            className="border-status-success-6/40 bg-status-success-1 flex flex-wrap items-center justify-between gap-sm rounded-md border px-md py-sm"
          >
            <p className="text-status-success-7 flex items-center gap-1.5 font-sans text-sm font-medium">
              <FiCheckCircle aria-hidden="true" className="shrink-0" />
              {`规则已应用${appliedAt ? ` · ${appliedAt}` : ""}`}
            </p>
            {onOpenChanges ? (
              <button
                type="button"
                onClick={onOpenChanges}
                className="text-status-info-6 focus-visible:outline-status-info-6 font-sans text-xs hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                查看变更记录 →
              </button>
            ) : null}
          </div>
        ) : null}

        <dl aria-label="影响面统计" className="grid grid-cols-3 gap-sm">
          <StatCard label="变更前可见" value={impact.beforeVisible} />
          <StatCard label="变更后可见" value={impact.afterVisible} />
          <StatCard label="受影响 Key" value={impact.affectedKeyCount} />
        </dl>

        <div className="border-status-error-6/40 bg-status-error-1 text-status-error-6 rounded-md border px-md py-sm">
          <p className="font-sans text-sm font-medium">
            {`近 7d 该角色实际调用 ${numberFormat(impact.callsLast7d)} 次`}
          </p>
          <p className="font-sans text-xs">
            {`将屏蔽 ${impact.blocked} · 新放开 ${impact.newlyAllowed}`}
          </p>
        </div>

        <ChipList
          title={`新增可见（${impact.gainedTotal ?? impact.gained.length}）`}
          chips={impact.gained}
          total={impact.gainedTotal}
          tone="gained"
        />

        <ChipList
          title={`失去可见（${impact.lostTotal ?? impact.lost.length}）`}
          chips={impact.lost}
          total={impact.lostTotal}
          tone="lost"
        />

        {impact.affectedTools && impact.affectedTools.length > 0 ? (
          <section aria-label="受影响工具" className="flex flex-col gap-sm">
            <h3 className="text-neutral-text-primary font-sans text-sm font-medium">受影响工具</h3>
            <ul className="divide-neutral-divider flex list-none flex-col divide-y p-0">
              {impact.affectedTools.map((tool) => (
                <li key={tool.name} className="flex items-center justify-between gap-sm py-2">
                  <span className="text-neutral-text-primary min-w-0 truncate font-mono text-xs">
                    {tool.name}
                  </span>
                  <Tag variant="danger" size="sm">
                    {`${tool.ruleCount} 规则 →`}
                  </Tag>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {impact.dailyCalls && impact.dailyCalls.length > 0 ? (
          <section aria-label="近 7d 调用" className="flex flex-col gap-sm">
            <h3 className="text-neutral-text-primary font-sans text-sm font-medium">近 7d 调用</h3>
            <Chart variant="bar" data={impact.dailyCalls} label="近 7d 调用" height={96} />
          </section>
        ) : null}

        <section aria-label="受影响 Key" className="flex flex-col gap-sm">
          <h3 className="text-neutral-text-primary font-sans text-sm font-medium">受影响 Key</h3>
          <ul className="flex list-none flex-wrap gap-x-md gap-y-1 p-0">
            {impact.affectedKeys.map((key) => (
              <li key={key.id} className="text-neutral-text-primary font-mono text-xs">
                <span>{key.name}</span>
                {key.hint ? (
                  <span className="text-neutral-text-secondary">{` (${key.hint})`}</span>
                ) : null}
              </li>
            ))}
          </ul>
        </section>

        <p className="border-neutral-divider text-neutral-text-secondary border-t pt-sm font-sans text-xs">
          {applied
            ? "回滚会写入一条新的变更记录，不删除历史。"
            : canApply
              ? "预演不落库；应用后写变更记录，可一键回滚。"
              : "预演不落库；当前角色只能查看影响，不能应用或回滚。"}
        </p>
      </div>
    </SidePanelDetail>
  );
}
