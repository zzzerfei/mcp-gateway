// Tools page: layout + URL filter state. The module owns the queries.

import { PageHeader } from "../../components/composites/PageHeader/PageHeader.tsx";
import type { ToolFilterState } from "./tool-catalog/impact.ts";
import { ToolCatalogConnector } from "./tool-catalog/index.tsx";

export interface ToolsPageProps {
  search: ToolFilterState;
  onSearchChange: (filter: ToolFilterState) => void;
  canWrite: boolean;
}

export function ToolsPage({ search, onSearchChange, canWrite }: ToolsPageProps) {
  return (
    <div className="flex flex-col gap-lg">
      <PageHeader
        title="工具目录"
        breadcrumb="REGISTRY / TOOLS"
        description="网关聚合的全部工具（命名空间 upstream__tool）；徽章显示受几条规则影响，悬停可看命中链。只有 HTTP 上游，没有 stdio。"
      />
      <ToolCatalogConnector filter={search} onFilterChange={onSearchChange} canWrite={canWrite} />
    </div>
  );
}
