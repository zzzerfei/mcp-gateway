// Breaker state board presentation (wireframe S4①).
//
// One card per registered upstream, including healthy ones: "missing" must not
// be silently interpreted as closed. The countdown and probe age arrive as
// pre-formatted values from map.ts, so this file never reads the clock.
//
// The three cards in the wireframe are the three states; the grid deliberately
// keeps the same silhouette while the open card is the only red frame (the
// frozen BreakerStateCard owns that rule).

import { FiRefreshCw } from "react-icons/fi";
import type { BreakerStateResponseDto } from "../../../api/types.ts";
import { IconButton } from "../../../components/basics/IconButton/IconButton.tsx";
import { BreakerStateCard } from "../../../components/business/BreakerStateCard/BreakerStateCard.tsx";
import { EmptyState } from "../../../components/composites/EmptyState/EmptyState.tsx";
import { ErrorBanner } from "../../../components/composites/ErrorBanner/ErrorBanner.tsx";
import { Skeleton } from "../../../components/composites/Skeleton/Skeleton.tsx";
import { toBreakerCard } from "../format.ts";

export interface BreakerStateBoardProps {
  state?: BreakerStateResponseDto;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

const SKELETON_KEYS = ["c1", "c2", "c3"];

export function BreakerStateBoard({ state, loading, error, onRetry }: BreakerStateBoardProps) {
  const items = state?.items ?? [];
  const policy = state
    ? `连续失败 ${state.threshold} 次自动 open；冷却 ${Math.round(state.cooldownMs / 1000)}s 后半开探测。`
    : "连续失败达阈值自动 open；冷却后半开探测，成功即闭合。";

  return (
    <section aria-label="熔断状态" className="flex flex-col gap-md">
      <div className="flex flex-wrap items-start justify-between gap-sm">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="text-neutral-text-primary font-sans text-base font-medium">
            上游熔断状态
          </h2>
          <p className="text-neutral-text-secondary font-sans text-xs">{policy}</p>
        </div>
        <IconButton
          label="刷新熔断状态"
          icon={<FiRefreshCw aria-hidden />}
          size="sm"
          onClick={onRetry}
          disabled={loading}
        />
      </div>

      {error ? <ErrorBanner title="熔断状态加载失败" message={error} onRetry={onRetry} /> : null}

      {loading ? (
        <div className="grid grid-cols-1 gap-md md:grid-cols-2 xl:grid-cols-3" aria-busy="true">
          {SKELETON_KEYS.map((key) => (
            <Skeleton key={key} variant="card" label="熔断状态加载中" />
          ))}
        </div>
      ) : null}

      {!loading && !error && items.length === 0 ? (
        <EmptyState
          title="暂无探测"
          description="注册上游并发生调用后，这里会显示闭合 / 半开 / 熔断状态。"
        />
      ) : null}

      {!loading && !error && items.length > 0 && state ? (
        <div className="grid grid-cols-1 gap-md md:grid-cols-2 xl:grid-cols-3">
          {items.map((entry) => (
            <BreakerStateCard key={entry.upstream} {...toBreakerCard(entry, state.generatedAt)} />
          ))}
        </div>
      ) : null}
    </section>
  );
}
