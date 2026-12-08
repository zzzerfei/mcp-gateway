import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { useState } from "react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import {
  HeadersEditor,
  type HeadersEditorProps,
  type HeadersMode,
  type HeadersTestState,
} from "./HeadersEditor.tsx";
import type { HeaderRow } from "./headers.ts";

type DemoProps = Omit<HeadersEditorProps, "rows" | "onChange" | "mode" | "onModeChange"> & {
  initialRows?: HeaderRow[];
  initialMode?: HeadersMode;
};

// Controlled wrapper: the editor itself owns no header data, which is what
// keeps it reusable inside the page form and testable with fixed rows.
function Demo({ initialRows = [], initialMode = "replace", ...args }: DemoProps) {
  const [rows, setRows] = useState<HeaderRow[]>(initialRows);
  const [mode, setMode] = useState<HeadersMode>(initialMode);

  return (
    <HeadersEditor {...args} rows={rows} onChange={setRows} mode={mode} onModeChange={setMode} />
  );
}

function row(id: string, name: string, value = ""): HeaderRow {
  return { id, name, value };
}

const meta = {
  title: "Business/HeadersEditor",
  component: Demo,
  args: {
    initialRows: [],
    variant: "compact",
  },
} satisfies Meta<typeof Demo>;

export default meta;
type Story = StoryObj<typeof meta>;

// AC-5: empty state explains what the control is for; adding is one click.
export const EmptyState: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByText("尚未配置认证头。添加 Authorization 等 header 后，值会加密保存且不会回显。"),
    ).toBeVisible();
    await expect(canvas.getByRole("button", { name: "添加 header" })).toBeVisible();
  },
};

// AC-5: add two rows, delete one; focus lands on the neighbouring row, and on
// the add button when no rows remain. Keyboard users must not lose their place.
export const AddAndDeleteRows: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const add = canvas.getByRole("button", { name: "添加 header" });

    await userEvent.click(add);
    await userEvent.type(canvas.getByLabelText("header 1 名称"), "Authorization");
    await userEvent.type(canvas.getByLabelText("header 1 值"), "Bearer abc");

    await userEvent.click(canvas.getByRole("button", { name: "添加 header" }));
    await userEvent.type(canvas.getByLabelText("header 2 名称"), "X-Client-Id");
    await expect(canvas.getByLabelText("header 2 名称")).toHaveValue("X-Client-Id");

    await userEvent.click(canvas.getByRole("button", { name: "删除 header 1" }));
    await waitFor(async () => {
      await expect(canvas.getByLabelText("header 1 名称")).toHaveFocus();
    });
    await expect(canvas.getByLabelText("header 1 名称")).toHaveValue("X-Client-Id");

    await userEvent.click(canvas.getByRole("button", { name: "删除 header 1" }));
    await waitFor(async () => {
      await expect(canvas.getByRole("button", { name: "添加 header" })).toHaveFocus();
    });
  },
};

// AC-5: values are masked by default; each row can reveal independently.
export const PasswordMaskAndToggle: Story = {
  args: { initialRows: [row("r1", "Authorization", "Bearer secret-token")] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const value = canvas.getByLabelText("header 1 值");

    await expect(value).toHaveAttribute("type", "password");

    await userEvent.click(canvas.getByRole("button", { name: "显示 header 1 的值" }));
    await expect(canvas.getByLabelText("header 1 值")).toHaveAttribute("type", "text");
    await expect(canvas.getByLabelText("header 1 值")).toHaveValue("Bearer secret-token");

    await userEvent.click(canvas.getByRole("button", { name: "隐藏 header 1 的值" }));
    await expect(canvas.getByLabelText("header 1 值")).toHaveAttribute("type", "password");
  },
};

// AC-6 / AC-21 / BOT-7: the same shared validation the API runs shows up as
// inline errors — reserved name and case-different duplicate.
export const InlineValidation: Story = {
  args: {
    initialRows: [
      row("r1", "Accept", "application/json"),
      row("r2", "Authorization", "Bearer a"),
      row("r3", "authorization", "Bearer b"),
    ],
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(canvas.getByText("该 header 由传输层管理")).toBeVisible();
    await expect(canvas.getByText("header 名重复")).toBeVisible();
    await expect(canvas.getByLabelText("header 1 名称")).toHaveAttribute("aria-invalid", "true");
    await expect(canvas.getByLabelText("header 3 名称")).toHaveAttribute("aria-invalid", "true");
  },
};

export const CrLfRejectedInValue: Story = {
  args: { initialRows: [row("r1", "X-Test", "a\r\nb")] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("header 值不能包含换行")).toBeVisible();
    await expect(canvas.getByLabelText("header 1 值")).toHaveAttribute("aria-invalid", "true");
  },
};

// AC-3 / AC-4: keep is the safe default for existing credentials; replace opens
// the rows; clear spells out the consequence. Keep is hidden entirely when
// there are no stored credentials.
export const CredentialModes: Story = {
  args: { hasStoredHeaders: true, initialMode: "keep" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(canvas.getByRole("radio", { name: "保持不变" })).toBeChecked();
    await expect(canvas.getByText("已配置的凭据保持不变，保存时不会重新发送。")).toBeVisible();
    await expect(canvas.queryByLabelText("header 1 名称")).not.toBeInTheDocument();

    await userEvent.click(canvas.getByRole("radio", { name: "替换" }));
    await expect(canvas.getByRole("radio", { name: "替换" })).toBeChecked();
    await expect(canvas.getByRole("button", { name: "添加 header" })).toBeVisible();

    await userEvent.click(canvas.getByRole("radio", { name: "清除" }));
    await expect(canvas.getByRole("radio", { name: "清除" })).toBeChecked();
    await expect(canvas.getByText("保存时清除已存凭据；上游可能立即不可用。")).toBeVisible();
  },
};

// AC-4: changing the origin must block "keep" — the stored token would otherwise
// be sent to a different host.
export const OriginChangedDisablesKeep: Story = {
  args: { hasStoredHeaders: true, initialMode: "replace", originChanged: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("radio", { name: "保持不变" })).toBeDisabled();
    await expect(
      canvas.getByText("origin 已变化，请重填或清除；「保持不变」已禁用。"),
    ).toBeVisible();
  },
};

// AC-UI-3: the test-connection result is visible next to its button, without
// changing submit semantics. It is a plain button inside the section.
export const TestConnectionResult: Story = {
  args: {
    initialRows: [row("r1", "Authorization", "Bearer abc")],
    onTest: fn(),
    testState: { status: "success", tools: 2, latencyMs: 124 },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("2 个工具 · 124ms")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "测试连接" }));
    await expect(args.onTest).toHaveBeenCalledTimes(1);
  },
};

export const TestConnectionError: Story = {
  args: {
    initialRows: [row("r1", "Authorization", "Bearer wrong")],
    onTest: fn(),
    testState: { status: "error", error: "上游返回 401：鉴权失败" },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent("上游返回 401：鉴权失败");
  },
};

export const TestConnectionPending: Story = {
  args: {
    initialRows: [row("r1", "Authorization", "Bearer abc")],
    onTest: fn(),
    testState: { status: "testing" } satisfies HeadersTestState,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: "测试连接" })).toBeDisabled();
    await expect(canvas.getByText("测试中…")).toBeVisible();
  },
};

export const Disabled: Story = {
  args: {
    initialRows: [row("r1", "Authorization", "Bearer abc")],
    disabled: true,
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
  args: {
    hasStoredHeaders: true,
    initialMode: "replace",
    initialRows: [row("r1", "Authorization", "Bearer abc"), row("r2", "X-Client-Id", "client")],
  },
};
