import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { InviteUserDrawer } from "./InviteUserDrawer.tsx";

const ROLE_OPTIONS = [
  { value: "restricted", label: "restricted" },
  { value: "intern", label: "intern" },
  { value: "support", label: "support" },
];

const meta = {
  title: "Business/InviteUserDrawer",
  component: InviteUserDrawer,
  args: {
    open: true,
    roleOptions: ROLE_OPTIONS,
    initialToolRole: "restricted",
    onOpenChange: fn(),
    onSubmit: fn(),
  },
} satisfies Meta<typeof InviteUserDrawer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const HumanIdle: Story = {
  play: async ({ args }) => {
    const dialog = await screen.findByRole("dialog");
    const view = within(dialog);

    await expect(view.getByRole("heading", { name: "邀请用户" })).toBeVisible();
    await expect(view.getByText("用户用邮箱验证码登录，不需要初始密码。")).toBeVisible();

    await userEvent.type(view.getByLabelText(/邮箱/), "new@example.com");
    await userEvent.click(view.getByRole("button", { name: "发送邀请" }));

    await waitFor(() =>
      expect(args.onSubmit).toHaveBeenCalledWith({
        email: "new@example.com",
        adminRole: "viewer",
        toolRole: "restricted",
        kind: "human",
      }),
    );
  },
};

export const ServiceAccount: Story = {
  play: async ({ args }) => {
    const dialog = await screen.findByRole("dialog");
    const view = within(dialog);

    await userEvent.type(view.getByLabelText(/邮箱/), "bot@example.com");
    await userEvent.click(view.getByRole("radio", { name: "服务账号" }));
    await expect(view.getByText(/服务账号不能登录/)).toBeVisible();
    await userEvent.click(view.getByRole("button", { name: "发送邀请" }));

    await waitFor(() =>
      expect(args.onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ email: "bot@example.com", kind: "service" }),
      ),
    );
  },
};

export const ValidationError: Story = {
  play: async ({ args }) => {
    const dialog = await screen.findByRole("dialog");
    const view = within(dialog);
    await userEvent.type(view.getByLabelText(/邮箱/), "not-an-email");
    await userEvent.click(view.getByRole("button", { name: "发送邀请" }));

    await expect(view.getByRole("alert")).toHaveTextContent("请输入有效邮箱");
    await expect(args.onSubmit).not.toHaveBeenCalled();
  },
};

export const Saving: Story = {
  args: { saving: true },
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    const submit = within(dialog).getByRole("button", { name: "发送邀请" });
    await expect(submit).toHaveAttribute("aria-busy", "true");
  },
};

export const ServerError: Story = {
  args: { error: "该邮箱已存在" },
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    await expect(within(dialog).getByRole("alert")).toHaveTextContent("该邮箱已存在");
  },
};

export const Dark: Story = {
  globals: { theme: "dark" },
};
