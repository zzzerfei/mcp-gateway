// Changes connector — the page's only fetch point.
//
// Applied filters live in the URL (the route owns them); this file translates
// that state into query params, maps rows into the frozen table contract, and
// runs the two read/detail flows:
//
//   - detail is read from the row already in memory (GET /api/changes returns
//     before/after snapshots), so a second request would buy nothing.
//   - rollback reuses the same permission endpoints as the Permissions page:
//     preview the target snapshot with POST /api/permissions/preview, then
//     replay it by change id with POST /roles/:name/rules/rollback. The change
//     id is known here (unlike after a save, where the Permissions page has to
//     look it up in the ledger).
//
// A successful rollback invalidates ["changes"] inside api/permissions.ts, so
// this page refetches and the new rollback record appears at the top.

import { useMemo, useState } from "react";
import { ApiRequestError } from "../../../api/client.ts";
import { useChangesPage } from "../../../api/changes.ts";
import { usePreviewRules, useRoleRules, useRollbackRules } from "../../../api/permissions.ts";
import type { ChangeDto, PermissionPreviewDto } from "../../../api/types.ts";
import type { ChangeRecord } from "../../../components/business/ChangeTable/ChangeTable.tsx";
import { Toast } from "../../../components/composites/Toast/Toast.tsx";
import { useToasts } from "../../../components/composites/Toast/useToasts.ts";
import { ChangesLedger } from "./ChangesLedger.tsx";
import {
  CHANGE_PAGE_SIZE,
  isRollbackable,
  rangeToFrom,
  rulesFromSnapshot,
  toChangeRecord,
  type ChangeFilterState,
} from "./map.ts";

export interface ChangesConnectorProps {
  search: ChangeFilterState;
  onSearchChange: (next: ChangeFilterState) => void;
  /** `rbac:write`; admin and viewer can read the ledger but not roll back. */
  canRollback: boolean;
}

function errorText(error: unknown): string {
  return error instanceof ApiRequestError || error instanceof Error
    ? error.message
    : "请求失败，请稍后重试";
}

export function ChangesConnector({ search, onSearchChange, canRollback }: ChangesConnectorProps) {
  const toasts = useToasts();

  // Freeze the lower bound per range so paging and refetching do not silently
  // move the window between requests.
  const from = useMemo(() => rangeToFrom(search.range), [search.range]);
  const params = useMemo(
    () => ({
      page: search.page,
      limit: CHANGE_PAGE_SIZE,
      actor: search.actor || undefined,
      targetType: search.objectType || undefined,
      action: search.action || undefined,
      from,
    }),
    [search.page, search.actor, search.objectType, search.action, from],
  );

  const changes = useChangesPage(params);
  const records = useMemo(() => (changes.data?.items ?? []).map(toChangeRecord), [changes.data]);

  const [detail, setDetail] = useState<ChangeDto | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [rollbackTarget, setRollbackTarget] = useState<ChangeDto | null>(null);
  const [rollbackPreview, setRollbackPreview] = useState<PermissionPreviewDto | null>(null);
  const [rollbackLoading, setRollbackLoading] = useState(false);
  const [rollbackSubmitting, setRollbackSubmitting] = useState(false);
  const [rollbackError, setRollbackError] = useState<string | null>(null);

  const rollbackRole = rollbackTarget?.targetId ?? null;
  const currentRules = useRoleRules(rollbackRole);
  const previewRules = usePreviewRules();
  const rollbackRules = useRollbackRules(rollbackRole ?? "");

  const findChange = (record: ChangeRecord): ChangeDto | undefined =>
    changes.data?.items.find((item) => String(item.id) === record.id);

  const openDetail = (record: ChangeRecord) => {
    const change = findChange(record);
    if (!change) return;
    setDetail(change);
    setDetailOpen(true);
  };

  const openRollback = async (change: ChangeDto) => {
    if (!canRollback || !isRollbackable(change)) return;
    setDetailOpen(false);
    setRollbackTarget(change);
    setRollbackPreview(null);
    setRollbackError(null);
    setRollbackLoading(true);
    try {
      const preview = await previewRules.mutateAsync({
        role: change.targetId,
        rules: rulesFromSnapshot(change.before),
      });
      setRollbackPreview(preview);
    } catch (error) {
      setRollbackError(errorText(error));
    } finally {
      setRollbackLoading(false);
    }
  };

  const confirmRollback = async () => {
    if (!canRollback || !rollbackTarget) return;
    setRollbackSubmitting(true);
    setRollbackError(null);
    try {
      const result = await rollbackRules.mutateAsync(rollbackTarget.id);
      if (!result.ok) {
        setRollbackError(result.reason ?? "回滚失败");
        return;
      }
      toasts.show(
        "success",
        `角色 ${rollbackTarget.targetId} 已回滚；本次回滚也写入了一条变更记录`,
      );
      setRollbackTarget(null);
      setRollbackPreview(null);
    } catch (error) {
      setRollbackError(errorText(error));
    } finally {
      setRollbackSubmitting(false);
    }
  };

  const handleRollbackOpenChange = (open: boolean) => {
    if (open) return;
    setRollbackTarget(null);
    setRollbackPreview(null);
    setRollbackError(null);
  };

  return (
    <>
      <ChangesLedger
        filter={search}
        onApply={onSearchChange}
        onPageChange={(page) => onSearchChange({ ...search, page })}
        onRefresh={() => void changes.refetch()}
        records={records}
        page={changes.data}
        loading={changes.isPending}
        error={changes.error ? errorText(changes.error) : null}
        onRollback={
          canRollback
            ? (record) => {
                const change = findChange(record);
                if (change) void openRollback(change);
              }
            : undefined
        }
        onRowDetail={openDetail}
        detail={detail}
        detailOpen={detailOpen}
        onDetailOpenChange={setDetailOpen}
        onDetailRollback={canRollback ? (change) => void openRollback(change) : undefined}
        rollbackOpen={rollbackTarget !== null}
        onRollbackOpenChange={handleRollbackOpenChange}
        rollbackTarget={rollbackTarget}
        rollbackPreview={rollbackPreview}
        rollbackCurrentRuleCount={currentRules.data?.length ?? 0}
        rollbackTargetRuleCount={
          rollbackTarget ? rulesFromSnapshot(rollbackTarget.before).length : 0
        }
        rollbackLoading={rollbackLoading}
        rollbackSubmitting={rollbackSubmitting}
        rollbackError={rollbackError}
        onRollbackConfirm={() => void confirmRollback()}
      />
      <Toast messages={toasts.messages} onDismiss={toasts.dismiss} />
    </>
  );
}
