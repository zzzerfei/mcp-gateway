// Tool-console module — presentation only.
//
// It knows the tool domain (names, schemas, MCP call results) but never fetches:
// the connector owns useTools/useCallTool and passes every state in. That split
// is what lets Storybook render a successful call, a redacted error, a missing
// tool and the loading shape without a gateway.

import type { ReactNode } from "react";
import { FiPlay, FiTerminal } from "react-icons/fi";
import { Button } from "../../../components/basics/Button/Button.tsx";
import { CodeBlock } from "../../../components/basics/CodeBlock/CodeBlock.tsx";
import { FormField } from "../../../components/basics/FormField/FormField.tsx";
import { Select } from "../../../components/basics/Select/Select.tsx";
import { Tag } from "../../../components/basics/Tag/Tag.tsx";
import { EmptyState } from "../../../components/composites/EmptyState/EmptyState.tsx";
import { ErrorBanner } from "../../../components/composites/ErrorBanner/ErrorBanner.tsx";
import { Skeleton } from "../../../components/composites/Skeleton/Skeleton.tsx";
import { formatJson } from "./arguments.ts";

export interface ToolConsoleTool {
  name: string;
  description: string;
  inputSchema: unknown;
  upstream: string;
}

export interface ToolCallResultView {
  content: unknown;
  isError: boolean;
  errorCode: string | null;
  requestId: string;
  durationMs: number;
}

export interface ToolConsoleProps {
  tools: ToolConsoleTool[];
  selectedName: string;
  onSelectName: (name: string) => void;
  argumentText: string;
  onArgumentTextChange: (value: string) => void;
  argumentError: string | null;
  onCall: () => void;
  calling: boolean;
  result: ToolCallResultView | null;
  callError: string | null;
  loading?: boolean;
  loadError?: string | null;
  onRetry?: () => void;
  canCall?: boolean;
}

function Panel({ title, step, children }: { title: string; step: string; children: ReactNode }) {
  return (
    <section className="border-neutral-border bg-neutral-bg-container flex min-w-0 flex-col gap-md rounded-md border p-lg">
      <div className="flex items-baseline justify-between gap-sm">
        <h2 className="text-neutral-text-primary font-sans text-base font-medium">{title}</h2>
        <span className="text-neutral-text-secondary font-mono text-xs">{step}</span>
      </div>
      {children}
    </section>
  );
}

function CallResult({
  result,
  callError,
  calling,
  onRetry,
}: {
  result: ToolCallResultView | null;
  callError: string | null;
  calling: boolean;
  onRetry: () => void;
}) {
  if (calling) {
    return <Skeleton variant="card" label="工具调用中" className="h-56" />;
  }

  if (callError) {
    return <ErrorBanner title="调用失败" message={callError} onRetry={onRetry} />;
  }

  if (!result) {
    return (
      <EmptyState
        variant="compact"
        icon={<FiTerminal />}
        title="还没有调用结果"
        description="选择左侧的工具、填写 JSON 参数，然后点「调用」。"
      />
    );
  }

  return (
    <div aria-live="polite" className="flex min-w-0 flex-col gap-sm">
      <div className="flex flex-wrap items-center gap-sm">
        <Tag variant={result.isError ? "danger" : "success"} size="sm">
          {result.isError ? "调用失败" : "调用成功"}
        </Tag>
        {result.errorCode ? (
          <Tag variant="danger" size="sm">
            {result.errorCode}
          </Tag>
        ) : null}
        <span className="text-neutral-text-secondary font-mono text-xs">{result.durationMs}ms</span>
      </div>

      <p
        className="text-neutral-text-secondary truncate font-mono text-xs"
        title={result.requestId}
      >
        requestId · {result.requestId}
      </p>

      {result.isError ? (
        <ErrorBanner
          title="上游返回了错误"
          message={result.errorCode ? `工具以 ${result.errorCode} 结束` : "工具以 isError 结束"}
        />
      ) : null}

      <CodeBlock code={formatJson(result.content)} language="json" title="content" size="sm" />
    </div>
  );
}

/**
 * The page's two-column console. The left column is the request, the right
 * column is the result; at narrow widths they stack in the same order.
 */
export function ToolConsole({
  tools,
  selectedName,
  onSelectName,
  argumentText,
  onArgumentTextChange,
  argumentError,
  onCall,
  calling,
  result,
  callError,
  loading = false,
  loadError,
  onRetry,
  canCall = true,
}: ToolConsoleProps) {
  if (loading) {
    return (
      <div className="grid gap-lg xl:grid-cols-2">
        <Skeleton variant="card" label="工具列表加载中" className="h-72" />
        <Skeleton variant="card" label="调用结果加载中" className="h-72" />
      </div>
    );
  }

  if (loadError) {
    return <ErrorBanner title="工具列表加载失败" message={loadError} onRetry={onRetry} />;
  }

  if (tools.length === 0) {
    return (
      <EmptyState
        icon={<FiTerminal />}
        title="暂无可用工具"
        description="先到「上游服务」注册一个 HTTP 上游；它提供的工具会以 upstream__tool 出现在这里。"
      />
    );
  }

  const selected = tools.find((tool) => tool.name === selectedName);

  return (
    <div className="grid min-w-0 gap-lg xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <Panel title="发起调用" step="01 / REQUEST">
        <Select
          label="工具"
          options={tools.map((tool) => ({
            value: tool.name,
            label: `${tool.name} · ${tool.upstream}`,
          }))}
          value={selectedName || undefined}
          onValueChange={onSelectName}
          placeholder="选择一个工具"
        />

        {selected ? (
          <div className="border-neutral-border bg-neutral-bg-elevated flex min-w-0 flex-col gap-sm rounded-sm border p-md">
            <div className="flex flex-wrap items-center gap-sm">
              <span className="text-neutral-text-primary font-mono text-sm">{selected.name}</span>
              <Tag variant="outline" size="sm">
                {selected.upstream}
              </Tag>
            </div>
            <p className="text-neutral-text-secondary font-sans text-sm">
              {selected.description || "上游没有提供描述。"}
            </p>
            <CodeBlock
              code={formatJson(selected.inputSchema)}
              language="json"
              title="inputSchema"
              size="sm"
            />
          </div>
        ) : (
          <EmptyState
            variant="compact"
            icon={<FiTerminal />}
            title="先选择一个工具"
            description="工具来自已注册上游的 tools/list 快照。"
          />
        )}

        <FormField
          label="参数 JSON"
          hint="必须是 JSON 对象；留空等同于 {}。调用仍按当前账号的 toolRole 放行。"
          error={argumentError}
        >
          {(control) => (
            <textarea
              {...control}
              rows={9}
              value={argumentText}
              onChange={(event) => onArgumentTextChange(event.target.value)}
              spellCheck={false}
              placeholder={'{\n  "text": "hello"\n}'}
              className="border-neutral-border bg-neutral-bg-container text-neutral-text-primary placeholder:text-neutral-text-secondary focus-visible:border-primary-6 focus-visible:outline-primary-6 min-h-40 w-full resize-y rounded-sm border p-3 font-mono text-xs outline-none focus-visible:outline-2 focus-visible:outline-offset-0"
            />
          )}
        </FormField>

        <div className="flex flex-wrap items-center gap-sm">
          <Button
            onClick={onCall}
            loading={calling}
            disabled={!selected || !canCall}
            icon={<FiPlay aria-hidden />}
          >
            调用
          </Button>
          <span className="text-neutral-text-secondary font-sans text-xs">
            会写入审计；不会刷新工具快照。
          </span>
        </div>
      </Panel>

      <Panel title="调用结果" step="02 / RESULT">
        <CallResult result={result} callError={callError} calling={calling} onRetry={onCall} />
      </Panel>
    </div>
  );
}
