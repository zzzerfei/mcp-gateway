import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { expect, fn, userEvent, within } from "storybook/test";
import { Toast } from "./Toast.tsx";

const meta = {
  title: "Composites/Toast",
  component: Toast,
  args: { onDismiss: fn() },
  // The component is position:fixed, so without room it would sit on top of the
  // Storybook toolbar and be unclickable in the play() run.
  decorators: [
    (Story) => (
      <div className="h-48">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Toast>;

export default meta;
type Story = StoryObj<typeof meta>;

// Named ErrorTone rather than Error: a story export shadowing the global Error
// constructor trips lint, and the tone is what the story is actually about.
export const ErrorTone: Story = {
  args: { messages: [{ id: "1", tone: "error", message: "删除失败，已恢复该待办" }] },
};

export const Success: Story = {
  args: { messages: [{ id: "1", tone: "success", message: "已保存" }] },
  play: async ({ canvasElement }) => {
    // A confirmation waits for a pause; only failures interrupt.
    await expect(within(canvasElement).getByRole("status")).toHaveTextContent("已保存");
    await expect(within(canvasElement).queryByRole("alert")).not.toBeInTheDocument();
  },
};

export const Info: Story = {
  args: { messages: [{ id: "1", tone: "info", message: "有 3 条待办即将到期" }] },
};

export const Stacked: Story = {
  args: {
    messages: [
      { id: "1", tone: "error", message: "删除失败，已恢复该待办" },
      { id: "2", tone: "error", message: "更新失败，已恢复该待办" },
    ],
  },
};

export const AnnouncesFailuresAssertively: Story = {
  args: { messages: [{ id: "1", tone: "error", message: "删除失败，已恢复该待办" }] },
  play: async ({ canvasElement }) => {
    // A failed mutation is the one case worth interrupting a screen reader for:
    // the user believes the action succeeded, because the UI already showed it
    // succeeding. Confirmations use role=status instead.
    const alert = within(canvasElement).getByRole("alert");
    await expect(alert).toHaveTextContent("删除失败，已恢复该待办");
  },
};

export const DismissedByItsCloseButton: Story = {
  args: { messages: [{ id: "abc", tone: "error", message: "删除失败，已恢复该待办" }] },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);

    // Keyboard users must be able to clear it; an icon-only button needs the
    // accessible name to be reachable at all.
    await userEvent.click(canvas.getByRole("button", { name: "关闭提示" }));
    await expect(args.onDismiss).toHaveBeenCalledWith("abc");
  },
};

export const RendersNothingVisibleWhenEmpty: Story = {
  args: { messages: [] },
  play: async ({ canvasElement }) => {
    // The live region stays mounted even with no messages — an aria-live region
    // added to the DOM at the same moment as its content is not announced.
    await expect(within(canvasElement).queryByRole("alert")).not.toBeInTheDocument();
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
  args: { messages: [{ id: "1", tone: "error", message: "删除失败，已恢复该待办" }] },
};
