import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ReportsPage } from "../../pages/reports/index.tsx";
import { DEFAULT_REPORT_RANGE, type ReportRange } from "../../pages/reports/report-grid/map.ts";

const RANGES: ReportRange[] = ["1d", "7d", "30d"];

interface ReportsSearch {
  range?: ReportRange;
}

// The range is URL state so "this week's report" is shareable and survives a
// refresh; an invalid value falls back to the default instead of throwing.
export const Route = createFileRoute("/_authenticated/reports")({
  validateSearch: (search: Record<string, unknown>): ReportsSearch => {
    const range = typeof search.range === "string" ? search.range : undefined;
    return {
      range: RANGES.includes(range as ReportRange) ? (range as ReportRange) : undefined,
    };
  },
  component: ReportsRoute,
});

function ReportsRoute() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const range = search.range ?? DEFAULT_REPORT_RANGE;

  return (
    <ReportsPage
      range={range}
      onRangeChange={(next) =>
        void navigate({
          to: "/reports",
          search: { range: next === DEFAULT_REPORT_RANGE ? undefined : next },
          replace: true,
        })
      }
    />
  );
}
