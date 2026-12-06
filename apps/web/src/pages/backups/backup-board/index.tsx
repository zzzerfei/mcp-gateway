// Backups connector — the page's only fetch point.
//
// The history query and the manual trigger share the ["backups"] cache prefix,
// so a successful dump refreshes both the table and the summary tiles in one
// invalidation. Pagination is URL state owned by the route.

import { useBackups, useManualBackup } from "../../../api/backups.ts";
import { ApiRequestError } from "../../../api/client.ts";
import { Toast } from "../../../components/composites/Toast/Toast.tsx";
import { useToasts } from "../../../components/composites/Toast/useToasts.ts";
import { BackupsBoard } from "./BackupsBoard.tsx";
import { BACKUP_PAGE_SIZE, formatSize } from "./map.ts";

function errorText(error: unknown): string {
  return error instanceof ApiRequestError || error instanceof Error
    ? error.message
    : "请求失败，请稍后重试";
}

export interface BackupsConnectorProps {
  page: number;
  onPageChange: (page: number) => void;
  /** Owner-only `backups:write`; admin and viewer keep the history read-only. */
  canWrite: boolean;
}

export function BackupsConnector({ page, onPageChange, canWrite }: BackupsConnectorProps) {
  const toasts = useToasts();
  const backups = useBackups(page, BACKUP_PAGE_SIZE);
  const manual = useManualBackup();

  const create = () => {
    manual.mutate(undefined, {
      onSuccess: (backup) => {
        toasts.show("success", `备份完成：${backup.filename}（${formatSize(backup.sizeBytes)}）`);
      },
      onError: (error) => {
        toasts.show("error", `备份失败：${errorText(error)}`);
      },
    });
  };

  return (
    <>
      <BackupsBoard
        data={backups.data}
        loading={backups.isPending}
        error={backups.error ? errorText(backups.error) : null}
        creating={manual.isPending}
        onRetry={() => void backups.refetch()}
        onPageChange={onPageChange}
        onCreate={create}
        canWrite={canWrite}
      />
      <Toast messages={toasts.messages} onDismiss={toasts.dismiss} />
    </>
  );
}
