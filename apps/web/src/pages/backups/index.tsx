// Backups page: layout only. One data source, so one module owns the history
// query and the manual-backup mutation. The page never promises a schedule —
// that constraint belongs to the module's copy, not to a route comment.
//
// `backups:write` is owner-only: admin and viewer keep the history and lose the
// trigger button, matching the API's 403 instead of offering an action that
// will fail.

import { can, isAdminRole } from "@app/shared";
import type { SessionUser } from "../../api/types.ts";
import { Tag } from "../../components/basics/Tag/Tag.tsx";
import { PageHeader } from "../../components/composites/PageHeader/PageHeader.tsx";
import { BackupsConnector } from "./backup-board/index.tsx";
import { BACKUP_CRON_NOTE } from "./backup-board/map.ts";

export interface BackupsPageProps {
  session: SessionUser;
  page: number;
  onPageChange: (page: number) => void;
}

export function BackupsPage({ session, page, onPageChange }: BackupsPageProps) {
  const role = isAdminRole(session.adminRole) ? session.adminRole : "viewer";
  const canWrite = can(role, "backups:write");

  return (
    <div className="flex flex-col gap-lg">
      <PageHeader
        title="数据库备份"
        breadcrumb="OPERATIONS / BACKUPS"
        description={`手动备份与历史记录；${BACKUP_CRON_NOTE}`}
        actions={
          canWrite ? undefined : (
            <Tag variant="readonly" size="sm">
              只读
            </Tag>
          )
        }
      />
      <BackupsConnector page={page} onPageChange={onPageChange} canWrite={canWrite} />
    </div>
  );
}
