import { createFileRoute } from "@tanstack/react-router";

// A route's job is URL <-> state, then delegate to a connector. For now the
// gateway has no backend endpoints of its own yet — they land with the first
// feature slice — so this is a static landing page. The shape (no data here,
// no markup in the connector) is kept intact for when they do.
export const Route = createFileRoute("/")({
  component: HomeRoute,
});

function HomeRoute() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-16">
      <h1 className="text-3xl font-semibold">MCP 工具治理网关</h1>
      <p className="text-neutral-text-secondary mt-4 leading-relaxed">
        Agent 工具调用的治理中间层：统一入口、鉴权、审计、限流。
        后端接口与管理界面随需求切片逐步落地。
      </p>
      <p className="text-neutral-text-tertiary mt-8 text-sm">
        查看 <code className="rounded bg-neutral-bg-muted px-1">/docs</code> 了解 API 契约。
      </p>
    </main>
  );
}
