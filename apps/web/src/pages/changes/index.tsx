// Changes page: layout only. The module owns filters, the ledger query, the
// detail drawer and the rollback flow; a failed request leaves the header and
// filter form usable.

import { PageHeader } from "../../components/composites/PageHeader/PageHeader.tsx";
import { ChangesConnector } from "./change-ledger/index.tsx";
import type { ChangeFilterState } from "./change-ledger/map.ts";

export interface ChangesPageProps {
  search: ChangeFilterState;
  onSearchChange: (next: ChangeFilterState) => void;
  canRollback: boolean;
}

export function ChangesPage({ search, onSearchChange, canRollback }: ChangesPageProps) {
  return (
    <div className="flex flex-col gap-lg">
      <PageHeader
        title="变更记录"
        breadcrumb="AUDIT / CHANGES"
        description="所有治理面写操作留痕：上游 / 规则 / Key / 描述 / 设置；before/after 快照可追溯，角色规则可一键回滚。"
      />
      <ChangesConnector search={search} onSearchChange={onSearchChange} canRollback={canRollback} />
    </div>
  );
}
