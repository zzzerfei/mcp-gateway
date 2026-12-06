// Backups page: layout only. One data source, so one module owns the history
// query and the manual-backup mutation. The page never promises a schedule —
// that constraint belongs to the module's copy, not to a route comment.

import { PageHeader } from "../../components/composites/PageHeader/PageHeader.tsx";
import { BackupsConnector } from "./backup-board/index.tsx";
import { BACKUP_CRON_NOTE } from "./backup-board/map.ts";

export interface BackupsPageProps {
  page: number;
  onPageChange: (page: number) => void;
}

export function BackupsPage({ page, onPageChange }: BackupsPageProps) {
  return (
    <div className="flex flex-col gap-lg">
      <PageHeader
        title="数据库备份"
        breadcrumb="OPERATIONS / BACKUPS"
        description={`手动备份与历史记录；${BACKUP_CRON_NOTE}`}
      />
      <BackupsConnector page={page} onPageChange={onPageChange} />
    </div>
  );
}
