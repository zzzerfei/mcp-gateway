import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { useState } from "react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import {
  GATEWAY_BRAND,
  GATEWAY_MOBILE_ITEMS,
  GATEWAY_NAV_ITEMS,
  GATEWAY_NAV_ZONES,
  GATEWAY_VIEWER_NAV_ZONES,
} from "../../../mocks/navigation.tsx";
import { SideNav, type SideNavProps } from "./SideNav.tsx";

type DemoProps = SideNavProps & {
  initialActive?: string;
  initialCollapsed?: boolean;
};

function SideNavDemo({
  initialActive = "permissions",
  initialCollapsed = false,
  onNavigate,
  onCollapsedChange,
  ...args
}: DemoProps) {
  const [activeId, setActiveId] = useState(initialActive);
  const [collapsed, setCollapsed] = useState(initialCollapsed);

  return (
    <div className="flex h-[680px]">
      <SideNav
        {...args}
        activeId={activeId}
        collapsed={collapsed}
        onNavigate={(id) => {
          setActiveId(id);
          onNavigate?.(id);
        }}
        onCollapsedChange={(next) => {
          setCollapsed(next);
          onCollapsedChange?.(next);
        }}
      />
    </div>
  );
}

const meta = {
  title: "Composites/SideNav",
  component: SideNavDemo,
  args: {
    brand: GATEWAY_BRAND,
    items: GATEWAY_NAV_ITEMS,
    mobileItems: GATEWAY_MOBILE_ITEMS,
    onNavigate: fn(),
    onCollapsedChange: fn(),
  },
} satisfies Meta<typeof SideNavDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Expanded: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const nav = canvas.getByRole("navigation", { name: "主导航" });

    // Twelve desktop destinations, all named (the role-visible set is filtered
    // by the shell; this story pins the full owner list).
    await expect(within(nav).getAllByRole("button")).toHaveLength(12);
    await expect(canvas.getByText("MCP 网关")).toBeVisible();
    await expect(canvas.getByText("治理控制台 v2.0")).toBeVisible();
  },
};

export const TwoZonesAdmin: Story = {
  args: { zones: GATEWAY_NAV_ZONES, items: undefined },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const nav = canvas.getByRole("navigation", { name: "主导航" });

    await expect(within(nav).getAllByRole("button")).toHaveLength(12);
    await expect(within(nav).getByText("运行")).toBeVisible();
    await expect(within(nav).getByText("治理")).toBeVisible();
    // Admin: runtime writable, governance read-only.
    await expect(within(nav).getByText("只读")).toBeVisible();
    await expect(within(nav).getByRole("button", { name: "用户" })).toBeVisible();
  },
};

export const ViewerZones: Story = {
  args: { zones: GATEWAY_VIEWER_NAV_ZONES, items: undefined },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const nav = canvas.getByRole("navigation", { name: "主导航" });

    // Viewer: 用户 is not in the role-visible set, both zones carry 只读.
    await expect(within(nav).getAllByRole("button")).toHaveLength(10);
    await expect(within(nav).queryByRole("button", { name: "用户" })).not.toBeInTheDocument();
    await expect(within(nav).getAllByText("只读")).toHaveLength(2);
  },
};

export const ActiveItem: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const active = canvas.getByRole("button", { name: "权限矩阵" });
    // The current page is programmatic, not just a painted background.
    await expect(active).toHaveAttribute("aria-current", "page");

    await userEvent.click(canvas.getByRole("button", { name: "审计日志" }));
    await expect(args.onNavigate).toHaveBeenCalledWith("audit");
  },
};

export const Collapsed: Story = {
  args: { initialCollapsed: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const aside = canvasElement.querySelector("aside");

    await expect(aside).not.toBeNull();
    await expect(getComputedStyle(aside as HTMLElement).width).toBe("76px");
    // Labels go visually hidden, not absent: a collapsed icon rail must still
    // expose ten named destinations to a screen reader.
    await expect(canvas.getByRole("button", { name: "权限矩阵" })).toBeVisible();
    await expect(canvas.getByRole("button", { name: "展开侧栏" })).toBeVisible();
  },
};

export const CollapseToggle: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const aside = canvasElement.querySelector("aside") as HTMLElement;

    await expect(getComputedStyle(aside).width).toBe("248px");

    await userEvent.click(canvas.getByRole("button", { name: "收起侧栏" }));
    await waitFor(() => expect(getComputedStyle(aside).width).toBe("76px"));
    await expect(args.onCollapsedChange).toHaveBeenCalledWith(true);

    await userEvent.click(canvas.getByRole("button", { name: "展开侧栏" }));
    await waitFor(() => expect(getComputedStyle(aside).width).toBe("248px"));
    await expect(args.onCollapsedChange).toHaveBeenCalledWith(false);
  },
};

export const MobileTabs: Story = {
  args: { variant: "mobile", initialActive: "dashboard" },
  decorators: [
    (Story) => (
      <div className="w-[390px]">
        <Story />
      </div>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const nav = canvas.getByRole("navigation", { name: "移动导航" });

    // Wireframe S6: 总览 / 工具 / 权限 / 更多.
    await expect(within(nav).getAllByRole("button")).toHaveLength(4);
    await expect(within(nav).getByRole("button", { name: "总览" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(within(nav).getByRole("button", { name: "更多" })).toBeVisible();
  },
};

export const DarkTheme: Story = {
  globals: { theme: "dark" },
};

export const DarkCollapsed: Story = {
  globals: { theme: "dark" },
  args: { initialCollapsed: true },
};
