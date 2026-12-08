import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, userEvent, within } from "storybook/test";
import { ToolConsole, type ToolConsoleTool } from "./ToolConsole.tsx";

const TOOLS: ToolConsoleTool[] = [
  {
    name: "mslearn__search",
    description: "Search Microsoft Learn documentation.",
    inputSchema: {
      type: "object",
      properties: { query: { type: "string" } },
      required: ["query"],
    },
    upstream: "mslearn",
  },
  {
    name: "crm__get_customer",
    description: "Read a customer record.",
    inputSchema: { type: "object", properties: { id: { type: "number" } } },
    upstream: "crm",
  },
];

const meta = {
  title: "Pages/ToolConsole",
  component: ToolConsole,
  args: {
    tools: TOOLS,
    selectedName: "mslearn__search",
    onSelectName: fn(),
    argumentText: "",
    onArgumentTextChange: fn(),
    argumentError: null,
    onCall: fn(),
    calling: false,
    result: null,
    callError: null,
    onRetry: fn(),
    canCall: true,
  },
} satisfies Meta<typeof ToolConsole>;

export default meta;
type Story = StoryObj<typeof meta>;

// The page's primary shape: choose a tool, read its schema, write JSON, call.
export const Default: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(canvas.getByRole("heading", { name: "发起调用" })).toBeVisible();
    await expect(canvas.getByText("mslearn__search")).toBeVisible();
    await expect(canvas.getByText("Search Microsoft Learn documentation.")).toBeVisible();
    await expect(canvas.getByText("inputSchema")).toBeVisible();
    await expect(canvas.getByLabelText(/参数 JSON/)).toBeVisible();
    await expect(canvas.getByRole("button", { name: "调用" })).toBeEnabled();
  },
};

export const Success: Story = {
  args: {
    result: {
      content: [{ type: "text", text: "strict ok: hello" }],
      isError: false,
      errorCode: null,
      requestId: "9f6e8f4e-4a1a-4e48-9b3e-0a1b2c3d4e5f",
      durationMs: 124,
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("调用成功")).toBeVisible();
    await expect(canvas.getByText("124ms")).toBeVisible();
    await expect(canvas.getByText(/strict ok: hello/)).toBeVisible();
    await expect(canvas.getByText(/requestId/)).toBeVisible();
  },
};

export const ToolError: Story = {
  args: {
    result: {
      content: [{ type: "text", text: "[RATE_LIMITED] 请 2 秒后重试" }],
      isError: true,
      errorCode: "RATE_LIMITED",
      requestId: "9f6e8f4e-4a1a-4e48-9b3e-0a1b2c3d4e5f",
      durationMs: 8,
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("调用失败")).toBeVisible();
    await expect(canvas.getByText("RATE_LIMITED")).toBeVisible();
    await expect(canvas.getByText(/请 2 秒后重试/)).toBeVisible();
  },
};

export const Calling: Story = {
  args: { calling: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("status")).toHaveTextContent("工具调用中");
    await expect(canvas.getByRole("button", { name: "调用" })).toBeDisabled();
  },
};

export const ArgumentValidation: Story = {
  args: { argumentError: "参数不是合法 JSON" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent("参数不是合法 JSON");
    await expect(canvas.getByLabelText(/参数 JSON/)).toHaveAttribute("aria-invalid", "true");
  },
};

export const NoTools: Story = {
  args: { tools: [], selectedName: "" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("暂无可用工具")).toBeVisible();
  },
};

export const LoadError: Story = {
  args: { tools: [], selectedName: "", loadError: "工具列表加载失败" },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent("工具列表加载失败");
    await userEvent.click(canvas.getByRole("button", { name: "重试" }));
    await expect(args.onRetry).toHaveBeenCalledTimes(1);
  },
};

export const ViewerCannotCall: Story = {
  args: { canCall: false },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "调用" })).toBeDisabled();
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
};
