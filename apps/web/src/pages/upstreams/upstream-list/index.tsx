// Upstream-list module connector — the page's only fetch point.
//
// Three independent read models meet here: the upstream registry (persisted),
// the breaker state (in-process) and the tool snapshot (for counts). The
// composite status is computed from all three in one place, so the table, the
// summary cards and the drawer cannot disagree.

import { useMemo } from "react";
import { useBreakerState } from "../../../api/breaker.ts";
import { ApiRequestError } from "../../../api/client.ts";
import {
  useDisableUpstream,
  useRegisterUpstream,
  useTestUpstream,
  useUpstreams,
} from "../../../api/upstreams.ts";
import { useTools } from "../../../api/tools.ts";
import type { BreakerStateDto, BreakerUpstreamStateDto } from "../../../api/types.ts";
import { Toast } from "../../../components/composites/Toast/Toast.tsx";
import { useToasts } from "../../../components/composites/Toast/useToasts.ts";
import {
  breakerTimelineFor,
  compositeUpstreamStatus,
  formatRelativeTime,
  summarizeUpstreams,
  toolCountsByUpstream,
} from "./compute.ts";
import type { TestOutcome, UpstreamDraft } from "./UpstreamForm.tsx";
import { UpstreamsPanel, type UpstreamRow } from "./UpstreamsPanel.tsx";

function errorText(error: unknown): string {
  return error instanceof ApiRequestError || error instanceof Error
    ? error.message
    : "请求失败，请稍后重试";
}

function breakerDetail(item: BreakerUpstreamStateDto | undefined) {
  if (!item) return null;
  return {
    state: item.state,
    consecutiveFailures: item.consecutiveFailures,
    failureThreshold: item.failureThreshold,
    // The API exposes current state + failure count, not a persisted five-
    // probe history; this is the same visual the drawer documents as a sketch.
    timeline: breakerTimelineFor(item.state, item.consecutiveFailures),
  };
}

export interface UpstreamListConnectorProps {
  canWrite: boolean;
}

export function UpstreamListConnector({ canWrite }: UpstreamListConnectorProps) {
  const upstreams = useUpstreams();
  const breaker = useBreakerState();
  const tools = useTools();
  const register = useRegisterUpstream();
  const testUpstream = useTestUpstream();
  const disable = useDisableUpstream();
  const toasts = useToasts();

  const toolCounts = useMemo(() => toolCountsByUpstream(tools.data ?? []), [tools.data]);
  const breakerByName = useMemo(() => {
    const map = new Map<string, BreakerUpstreamStateDto>();
    for (const item of breaker.data?.items ?? []) map.set(item.upstream, item);
    return map;
  }, [breaker.data]);
  const breakerStateByName = useMemo(() => {
    const map = new Map<string, BreakerStateDto>();
    for (const item of breaker.data?.items ?? []) map.set(item.upstream, item.state);
    return map;
  }, [breaker.data]);

  const rows: UpstreamRow[] = useMemo(
    () =>
      (upstreams.data ?? []).map((upstream) => {
        const breakerItem = breakerByName.get(upstream.name);
        return {
          id: upstream.id,
          name: upstream.name,
          displayName: upstream.displayName,
          url: upstream.url ?? "",
          transport: upstream.transport,
          enabled: upstream.enabled,
          sensitivity: upstream.sensitivity,
          status: compositeUpstreamStatus({
            enabled: upstream.enabled,
            lastStatus: upstream.lastStatus,
            breaker: breakerItem?.state,
          }),
          toolCount: toolCounts.get(upstream.name) ?? 0,
          hasHeaders: upstream.hasHeaders,
          lastError: upstream.lastError,
          lastCheckedAt: upstream.lastCheckedAt,
          lastCheckedText: formatRelativeTime(upstream.lastCheckedAt),
          breaker: breakerDetail(breakerItem),
        };
      }),
    [upstreams.data, breakerByName, toolCounts],
  );

  const summary = useMemo(
    () => summarizeUpstreams(upstreams.data ?? [], breakerStateByName),
    [upstreams.data, breakerStateByName],
  );

  const save = async (input: UpstreamDraft): Promise<string | null> => {
    try {
      const exists = (upstreams.data ?? []).some((upstream) => upstream.name === input.name);
      const result = await register.mutateAsync(input);
      if (result.warning) {
        toasts.show("info", result.warning);
      } else {
        toasts.show(
          "success",
          exists
            ? `已更新 ${result.name} · ${result.tools} 个工具`
            : `已注册 ${result.name} · ${result.tools} 个工具`,
        );
      }
      return null;
    } catch (error) {
      return errorText(error);
    }
  };

  const test = async (input: {
    name?: string;
    url: string;
    headers?: Record<string, string>;
  }): Promise<TestOutcome> => {
    try {
      const result = await testUpstream.mutateAsync(input);
      return { ok: true, tools: result.tools, latencyMs: result.latencyMs };
    } catch (error) {
      return { ok: false, error: errorText(error) };
    }
  };

  const refresh = async (row: UpstreamRow): Promise<string | null> => {
    if (!row.url) return "该上游没有可用的地址";
    try {
      const result = await register.mutateAsync({
        name: row.name,
        url: row.url,
        sensitivity: row.sensitivity,
      });
      toasts.show("success", `连接成功 · 已刷新 ${result.tools} 个工具`);
      return null;
    } catch (error) {
      return errorText(error);
    }
  };

  const offline = async (row: UpstreamRow): Promise<string | null> => {
    try {
      await disable.mutateAsync(row.name);
      toasts.show("success", `已下线 ${row.name}，可随时重新启用`);
      return null;
    } catch (error) {
      return errorText(error);
    }
  };

  const restore = async (row: UpstreamRow): Promise<string | null> => {
    if (!row.url) return "该上游没有可用的地址";
    try {
      const result = await register.mutateAsync({
        name: row.name,
        url: row.url,
        sensitivity: row.sensitivity,
      });
      toasts.show("success", `已重新启用 ${row.name} · ${result.tools} 个工具`);
      return null;
    } catch (error) {
      return errorText(error);
    }
  };

  return (
    <>
      <UpstreamsPanel
        rows={rows}
        summary={summary}
        loading={upstreams.isPending}
        error={upstreams.error ? errorText(upstreams.error) : null}
        canWrite={canWrite}
        onRetry={() => {
          void upstreams.refetch();
          void breaker.refetch();
          void tools.refetch();
        }}
        onSave={save}
        onTest={test}
        onRefresh={refresh}
        onOffline={offline}
        onRestore={restore}
      />
      <Toast messages={toasts.messages} onDismiss={toasts.dismiss} />
    </>
  );
}
