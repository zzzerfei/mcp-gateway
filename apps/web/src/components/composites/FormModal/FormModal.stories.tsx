import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { useState } from "react";
import { expect, fn, screen, userEvent, waitFor, within } from "storybook/test";
import { Button } from "../../basics/Button/Button.tsx";
import { FormField } from "../../basics/FormField/FormField.tsx";
import { TextInput } from "../../basics/TextInput/TextInput.tsx";
import { FormModal, type FormModalProps } from "./FormModal.tsx";

type DemoProps = Omit<FormModalProps, "open" | "onOpenChange"> & {
  initialOpen?: boolean;
};

function FormModalDemo({ initialOpen = false, ...args }: DemoProps) {
  const [open, setOpen] = useState(initialOpen);

  return (
    <>
      <Button onClick={() => setOpen(true)}>打开表单</Button>
      <FormModal {...args} open={open} onOpenChange={setOpen} />
    </>
  );
}

const meta = {
  title: "Composites/FormModal",
  component: FormModalDemo,
  args: {
    title: "新建上游",
    description: "填写连接信息后保存，可稍后编辑。",
    onSubmit: fn(),
    children: (
      <FormField label="名称" required>
        {(control) => <TextInput {...control} placeholder="crm-gateway" />}
      </FormField>
    ),
  },
} satisfies Meta<typeof FormModalDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Open: Story = {
  args: { initialOpen: true },
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    await expect(dialog).toHaveAccessibleName("新建上游");
    await expect(dialog).toHaveAccessibleDescription("填写连接信息后保存，可稍后编辑。");
    // FormField's required marker is part of the accessible name. The dialog
    // mounts on the story args after the first frame, so wait for the open
    // transition to settle instead of racing its first paint.
    const input = within(dialog).getByRole("textbox", { name: /名称/ });
    await waitFor(() => expect(input).toBeVisible());
  },
};

export const SubmitsThroughTheForm: Story = {
  args: { initialOpen: true, onSubmit: fn() },
  play: async ({ args }) => {
    const dialog = await screen.findByRole("dialog");
    const name = within(dialog).getByRole("textbox", { name: /名称/ });

    await userEvent.type(name, "crm-gateway");
    await userEvent.click(within(dialog).getByRole("button", { name: "保存" }));

    // The submit button lives in Modal's footer, outside the <form>; the
    // `form` attribute is what keeps native submission working.
    await expect(args.onSubmit).toHaveBeenCalledTimes(1);
  },
};

export const Dirty: Story = {
  args: { initialOpen: true, dirty: true },
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    // The dialog enters with a fade; visibility assertions must wait for that
    // animation to settle rather than race its first frame.
    await waitFor(() => expect(within(dialog).getByText("有未保存的更改")).toBeVisible());
  },
};

export const Saving: Story = {
  args: { initialOpen: true, saving: true },
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    const submit = within(dialog).getByRole("button", { name: "保存" });
    await expect(submit).toBeDisabled();
    await expect(submit).toHaveAttribute("aria-busy", "true");
  },
};

export const ErrorState: Story = {
  args: { initialOpen: true, error: "保存失败：名称已存在" },
  play: async () => {
    const dialog = await screen.findByRole("dialog");
    await expect(within(dialog).getByRole("alert")).toHaveTextContent("名称已存在");
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
  args: { initialOpen: true, dirty: true },
};
