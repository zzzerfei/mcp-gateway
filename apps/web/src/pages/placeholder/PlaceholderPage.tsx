// Scaffolding for routes whose batch has not landed yet. It keeps the shell,
// navigation and route map real — a signed-in user can reach all ten
// destinations and see where each one is going — without pretending the page
// works. B4b/B4c/B5 replace these files with real modules.

import { FiClock } from "react-icons/fi";
import { EmptyState } from "../../components/composites/EmptyState/EmptyState.tsx";
import { PageHeader } from "../../components/composites/PageHeader/PageHeader.tsx";

export interface PlaceholderPageProps {
  title: string;
  breadcrumb: string;
  description: string;
  /** Batch that owns the real implementation, e.g. "B4b". */
  batch: string;
}

export function PlaceholderPage({ title, breadcrumb, description, batch }: PlaceholderPageProps) {
  return (
    <div className="flex flex-col gap-lg">
      <PageHeader title={title} breadcrumb={breadcrumb} description={description} />
      <EmptyState
        icon={<FiClock />}
        title="后续批次交付"
        description={`本页的列表、表单与对接层将在 ${batch} 批次实现；当前可先通过 Dashboard 与审计视角验证治理链。`}
      />
    </div>
  );
}
