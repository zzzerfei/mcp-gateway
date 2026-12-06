// Upstream-list module connector — the page's only fetch point.
//
// Mutations go through the shared query hooks so their cache invalidation stays
// in api/upstreams.ts (upstreams, tools, health, permissions, changes, stats).
// The callbacks return an error string instead of throwing: the dialog/form
// renders it inline, which is more useful than a toast that disappears.

import { useMemo } from "react";
import { ApiRequestError } from "../../../api/client.ts";
import { useDisableUpstream, useRegisterUpstream, useUpstreams } from "../../../api/upstreams.ts";
import { useTools } from "../../../api/tools.ts";
import { Toast } from "../../../components/composites/Toast/Toast.tsx";
import { useToasts } from "../../../components/composites/Toast/useToasts.ts";
import { summarizeUpstreams, toolCountsByUpstream, upstreamStatusView } from "./compute.ts";
import { UpstreamsPanel, type UpstreamDraft, type UpstreamRow } from "./UpstreamsPanel.tsx";

function errorText(error: unknown): string {
  return error instanceof ApiRequestError || error instanceof Error
    ? error.message
    : "请求失败，请稍后重试";
}

export interface UpstreamListConnectorProps {
  canWrite: boolean;
}

export function UpstreamListConnector({ canWrite }: UpstreamListConnectorProps) {
  const upstreams = useUpstreams();
  const tools = useTools();
  const register = useRegisterUpstream();
  const disable = useDisableUpstream();
  const toasts = useToasts();

  const toolCounts = useMemo(() => toolCountsByUpstream(tools.data ?? []), [tools.data]);

  const rows: UpstreamRow[] = useMemo(
    () =>
      (upstreams.data ?? []).map((upstream) => {
        const status = upstreamStatusView(upstream);
        return {
          id: upstream.id,
          name: upstream.name,
          displayName: upstream.displayName,
          url: upstream.url ?? "",
          transport: upstream.transport,
          enabled: upstream.enabled,
          sensitivity: upstream.sensitivity,
          status: status.status,
          statusLabel: status.label,
          toolCount: toolCounts.get(upstream.name) ?? 0,
        };
      }),
    [upstreams.data, toolCounts],
  );

  const summary = useMemo(() => summarizeUpstreams(upstreams.data ?? []), [upstreams.data]);

  const save = async (input: UpstreamDraft): Promise<string | null> => {
    try {
      const exists = (upstreams.data ?? []).some((upstream) => upstream.name === input.name);
      const result = await register.mutateAsync(input);
      toasts.show(
        "success",
        exists
          ? `已刷新 ${result.name} · ${result.tools} 个工具`
          : `已注册 ${result.name} · ${result.tools} 个工具`,
      );
      return null;
    } catch (error) {
      return errorText(error);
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
          void tools.refetch();
        }}
        onSave={save}
        onRefresh={refresh}
        onOffline={offline}
        onRestore={restore}
      />
      <Toast messages={toasts.messages} onDismiss={toasts.dismiss} />
    </>
  );
}
