import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, userEvent, within } from "storybook/test";
import { LoginView } from "./LoginView.tsx";

// AC-UI-2's four states: default / code-sent / error / force-change. The
// connector is deliberately absent — these stories pin the presentation the
// real login page must keep.

const meta = {
  title: "Pages/LoginView",
  component: LoginView,
  parameters: { layout: "fullscreen" },
  args: {
    stage: "login",
    mode: "password",
    onModeChange: fn(),
    email: "owner@example.com",
    onEmailChange: fn(),
    password: "change-me-on-first-login",
    onPasswordChange: fn(),
    code: "",
    onCodeChange: fn(),
    onSendCode: fn(),
    sendingCode: false,
    codeCooldownSeconds: 0,
    devCode: null,
    currentPassword: "",
    onCurrentPasswordChange: fn(),
    newPassword: "",
    onNewPasswordChange: fn(),
    confirmPassword: "",
    onConfirmPasswordChange: fn(),
    demo: null,
    onFillDemo: fn(),
    submitting: false,
    error: null,
    fieldErrors: {},
    onSubmit: fn(),
  },
} satisfies Meta<typeof LoginView>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    await expect(
      canvas.getByRole("heading", { level: 1, name: "MCP 网关 · 治理控制台" }),
    ).toBeVisible();
    await expect(canvas.getByLabelText(/邮箱/)).toHaveValue("owner@example.com");
    await expect(canvas.getByLabelText(/密码/)).toBeVisible();
    await expect(canvas.getByRole("radio", { name: "密码登录" })).toBeChecked();
    await expect(canvas.getByRole("button", { name: "登录" })).toBeVisible();

    // The mode switch is a real toggle, not decoration.
    await userEvent.click(canvas.getByRole("radio", { name: "邮箱验证码" }));
    await expect(args.onModeChange).toHaveBeenCalledWith("code");

    await userEvent.click(canvas.getByRole("button", { name: "登录" }));
    await expect(args.onSubmit).toHaveBeenCalledTimes(1);
  },
};

export const CodeSent: Story = {
  args: {
    mode: "code",
    code: "482913",
    codeCooldownSeconds: 42,
    devCode: "482913",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(canvas.getByLabelText(/验证码/)).toHaveValue("482913");
    const send = canvas.getByRole("button", { name: "42s 后重发" });
    await expect(send).toBeDisabled();
    await expect(canvas.getByText(/本次验证码：482913/)).toBeVisible();
  },
};

export const ErrorState: Story = {
  name: "Error",
  args: {
    mode: "code",
    error: "验证码或密码不正确",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toHaveTextContent("验证码或密码不正确");
  },
};

export const DemoEnabled: Story = {
  args: {
    demo: { email: "test@example.com", password: "test123456" },
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    // AC-UI-4: only DEMO_MODE=true renders the card, with both credentials.
    await expect(canvas.getByRole("heading", { name: "演示账号" })).toBeVisible();
    await expect(canvas.getByText("test@example.com")).toBeVisible();
    await expect(canvas.getByText("test123456")).toBeVisible();

    const card = canvasElement.querySelector("aside") as HTMLElement;
    await expect(getComputedStyle(card).borderStyle).toBe("dashed");

    await userEvent.click(canvas.getByRole("button", { name: "填入" }));
    await expect(args.onFillDemo).toHaveBeenCalledTimes(1);
  },
};

export const DemoDisabled: Story = {
  args: { demo: null },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.queryByRole("heading", { name: "演示账号" })).not.toBeInTheDocument();
    await expect(canvas.queryByText("test@example.com")).not.toBeInTheDocument();
  },
};

export const DemoDark: Story = {
  globals: { theme: "dark" },
  args: {
    demo: { email: "test@example.com", password: "test123456" },
  },
};

export const ForceChange: Story = {
  args: {
    stage: "force-change",
    email: "owner@example.com",
    currentPassword: "change-me-on-first-login",
    newPassword: "",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await expect(canvas.getByRole("heading", { level: 1, name: "设置新密码" })).toBeVisible();
    await expect(canvas.getByLabelText(/当前密码/)).toBeVisible();
    await expect(canvas.getByLabelText(/^新密码/)).toBeVisible();
    await expect(canvas.getByLabelText(/确认新密码/)).toBeVisible();
    await expect(canvas.queryByRole("radio", { name: "密码登录" })).not.toBeInTheDocument();
    await expect(canvas.getByRole("button", { name: "修改密码并进入" })).toBeVisible();
  },
};
