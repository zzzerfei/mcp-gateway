// Tool-console connector — the page's only fetch point.
//
// The page gate (tools:call) is enforced server-side; this connector only
// mirrors it in the UI and never trusts a hidden input. Arguments stay as text
// until submit so a typo never reaches the API as a half-valid object.

import { useEffect, useState } from "react";
import { ApiRequestError } from "../../../api/client.ts";
import { useCallTool, useTools } from "../../../api/tools.ts";
import type { CallToolResponse } from "../../../api/types.ts";
import {
  ToolConsole,
  type ToolCallResultView,
  type ToolConsoleProps,
  type ToolConsoleTool,
} from "./ToolConsole.tsx";
import { parseArguments } from "./arguments.ts";

function errorText(error: unknown): string {
  return error instanceof ApiRequestError || error instanceof Error
    ? error.message
    : "请求失败，请稍后重试";
}

function upstreamOf(toolName: string): string {
  return toolName.includes("__") ? toolName.slice(0, toolName.indexOf("__")) : toolName;
}

export interface ToolConsoleConnectorProps {
  canCall: boolean;
}

export function ToolConsoleConnector({ canCall }: ToolConsoleConnectorProps) {
  const tools = useTools();
  const call = useCallTool();

  const [selectedName, setSelectedName] = useState("");
  const [argumentText, setArgumentText] = useState("");
  const [argumentError, setArgumentError] = useState<string | null>(null);
  const [result, setResult] = useState<ToolCallResultView | null>(null);
  const [callError, setCallError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedName && tools.data?.length) setSelectedName(tools.data[0].name);
  }, [selectedName, tools.data]);

  const toolList: ToolConsoleTool[] = (tools.data ?? []).map((tool) => ({
    name: tool.name,
    description: tool.description,
    inputSchema: tool.inputSchema,
    upstream: upstreamOf(tool.name),
  }));

  const selectTool = (name: string) => {
    setSelectedName(name);
    setArgumentError(null);
    setResult(null);
    setCallError(null);
  };

  const changeArguments = (value: string) => {
    setArgumentText(value);
    if (argumentError) setArgumentError(null);
  };

  const invoke = async () => {
    if (!selectedName) return;

    const parsed = parseArguments(argumentText);
    if (!parsed.ok) {
      setArgumentError(parsed.error);
      // Do not leave the previous call's success on screen next to a newly
      // rejected argument — the two would describe different requests.
      setResult(null);
      setCallError(null);
      return;
    }

    setArgumentError(null);
    setCallError(null);
    setResult(null);
    try {
      const response: CallToolResponse = await call.mutateAsync({
        name: selectedName,
        arguments: parsed.arguments,
      });
      setResult(response);
    } catch (error) {
      setCallError(errorText(error));
    }
  };

  const props: ToolConsoleProps = {
    tools: toolList,
    selectedName,
    onSelectName: selectTool,
    argumentText,
    onArgumentTextChange: changeArguments,
    argumentError,
    onCall: () => void invoke(),
    calling: call.isPending,
    result,
    callError,
    loading: tools.isLoading,
    loadError: tools.error ? errorText(tools.error) : null,
    onRetry: () => void tools.refetch(),
    canCall,
  };

  return <ToolConsole {...props} />;
}
