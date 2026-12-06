// Business layer.
//
// Layer contract (see frontend-architecture.md):
//   - May know gateway change concepts (visible tools, rule counts, affected keys).
//   - Must NOT fetch. Counts are computed by the page from the change snapshot.
//
// Wireframe S3⑤: rollback is framed as "current vs after" with the blast radius
// spelled out, because a rule snapshot is only meaningful next to the numbers it
// changes. ConfirmDialog's danger tone gives cancel and confirm the same visual
// weight (DESIGN.md §3) — the operator must read the diff, not reflexively press
// the bright button.
//
// The component never formats a clock or counts calls itself: `snapshotAt` and
// `affectedCallsLast7d` are already what the page wants to show.

import { ConfirmDialog } from "../../composites/ConfirmDialog/ConfirmDialog.tsx";
import { DiffSummary, type DiffEntry } from "../../composites/DiffSummary/DiffSummary.tsx";

export interface RollbackCounts {
  visible: number;
  ruleCount: number;
}

export interface RollbackDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** e.g. "回滚角色规则 · intern". */
  title: string;
  /** The change timestamp the snapshot restores to, pre-formatted. */
  snapshotAt?: string;
  current: RollbackCounts;
  target: RollbackCounts;
  /** Calls this role made in the last 7 days; the blast-radius band. */
  affectedCallsLast7d?: number;
  affectedKeys?: number;
  loading?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel?: () => void;
}

const numberFormat = (value: number) => value.toLocaleString("en-US");

export function RollbackDialog({
  open,
  onOpenChange,
  title,
  snapshotAt,
  current,
  target,
  affectedCallsLast7d,
  affectedKeys,
  loading = false,
  error,
  onConfirm,
  onCancel,
}: RollbackDialogProps) {
  const entries: DiffEntry[] = [
    {
      label: "可见工具",
      before: numberFormat(current.visible),
      after: numberFormat(target.visible),
      changed: current.visible !== target.visible,
    },
    {
      label: "规则数",
      before: numberFormat(current.ruleCount),
      after: numberFormat(target.ruleCount),
      changed: current.ruleCount !== target.ruleCount,
    },
  ];

  const hasImpact = affectedCallsLast7d !== undefined || affectedKeys !== undefined;
  const impactParts = [
    affectedCallsLast7d === undefined
      ? null
      : `受影响调用（近 7d）${numberFormat(affectedCallsLast7d)} 次`,
    affectedKeys === undefined ? null : `受影响 Key ${numberFormat(affectedKeys)} 个`,
  ].filter((part): part is string => part !== null);

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={snapshotAt ? `将恢复到 ${snapshotAt} 变更之前的快照` : undefined}
      confirmLabel="确认回滚"
      cancelLabel="取消"
      tone="danger"
      size="md"
      loading={loading}
      error={error}
      onConfirm={onConfirm}
      onCancel={() => {
        if (onCancel) onCancel();
        else onOpenChange(false);
      }}
    >
      <div className="flex flex-col gap-md">
        <DiffSummary beforeLabel="当前" afterLabel="回滚后" entries={entries} missingLabel="—" />

        {hasImpact ? (
          <p className="text-status-error-6 font-sans text-sm font-medium">
            {impactParts.join(" · ")}
          </p>
        ) : null}

        <p className="text-neutral-text-secondary font-sans text-xs">
          回滚本身会写入一条新的变更记录，不删除原记录。
        </p>
      </div>
    </ConfirmDialog>
  );
}
