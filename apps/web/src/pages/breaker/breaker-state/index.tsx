// Breaker state connector — this module's only fetch point.
//
// Runtime breaker state cannot come from any story fixture; it is the seam
// between the governance state and the ops page. The presentation gets the
// whole response so the threshold and cooldown it prints are the ones the
// backend actually enforces.

import { useBreakerState } from "../../../api/breaker.ts";
import { ApiRequestError } from "../../../api/client.ts";
import { BreakerStateBoard } from "./BreakerStateBoard.tsx";

function errorText(error: unknown): string {
  return error instanceof ApiRequestError || error instanceof Error
    ? error.message
    : "请求失败，请稍后重试";
}

export function BreakerStateConnector() {
  const state = useBreakerState();

  return (
    <BreakerStateBoard
      state={state.data}
      loading={state.isPending}
      error={state.error ? errorText(state.error) : null}
      onRetry={() => void state.refetch()}
    />
  );
}
