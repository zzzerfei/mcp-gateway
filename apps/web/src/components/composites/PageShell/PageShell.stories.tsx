import type { Meta, StoryObj } from "@storybook/tanstack-react";
import { useState, type ReactNode } from "react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { StatusDot } from "../../basics/StatusDot/StatusDot.tsx";
import { Button } from "../../basics/Button/Button.tsx";
import {
  GATEWAY_BRAND,
  GATEWAY_MOBILE_ITEMS,
  GATEWAY_NAV_ITEMS,
  GATEWAY_NAV_ZONES,
  GATEWAY_USER,
  GATEWAY_VIEWER_NAV_ITEMS,
  GATEWAY_VIEWER_NAV_ZONES,
  GATEWAY_VIEWER_USER,
} from "../../../mocks/navigation.tsx";
import { RoleBadge } from "../../business/RoleBadge/RoleBadge.tsx";
import type { UserChipProps } from "../../basics/UserChip/UserChip.tsx";
import { PageHeader } from "../PageHeader/PageHeader.tsx";
import type { NavItem, NavZone, SideNavBrand } from "../SideNav/SideNav.tsx";
import { PageShell, type PageShellVariant } from "./PageShell.tsx";

interface ShellDemoProps {
  variant?: PageShellVariant;
  title: string;
  brand: SideNavBrand;
  navItems?: NavItem[];
  navZones?: NavZone[];
  mobileNavItems?: NavItem[];
  user?: UserChipProps;
  roleBadge?: ReactNode;
  readOnly?: boolean;
  health?: ReactNode;
  actions?: ReactNode;
  onRefresh?: () => void;
  onLogout?: () => void;
  initialActiveId?: string;
  initialCollapsed?: boolean;
}

// The B3c HealthChip does not exist yet. The shell takes a slot precisely so
// this story can stand in for it with Basics without the shell importing
// business/. B4 will pass the real chip.
function HealthPreview() {
  return (
    <span className="border-neutral-border bg-neutral-bg-container inline-flex items-center rounded-full border px-3 py-1">
      <StatusDot status="healthy" label="运行中 · 128 工具" />
    </span>
  );
}

function ShellDemo({
  initialActiveId = "permissions",
  initialCollapsed = false,
  onRefresh,
  onLogout,
  ...args
}: ShellDemoProps) {
  const [activeId, setActiveId] = useState(initialActiveId);
  const [collapsed, setCollapsed] = useState(initialCollapsed);

  return (
    <PageShell
      {...args}
      activeNavId={activeId}
      onNavigate={setActiveId}
      collapsed={collapsed}
      onCollapsedChange={setCollapsed}
      onRefresh={onRefresh}
      onLogout={onLogout}
    >
      <PageHeader
        title="权限矩阵"
        breadcrumb="ACCESS CONTROL / RBAC"
        description="RBAC 通配符：首条命中 · deny 组前置 · 无命中即拒绝。"
        actions={
          <>
            <Button variant="secondary" size="sm">
              影子
            </Button>
            <Button size="sm">新建角色</Button>
          </>
        }
      />
      <p className="text-neutral-text-secondary mt-lg font-sans text-sm">
        页面内容区：这里由 B4 装入真实的模块与对接层。
      </p>
    </PageShell>
  );
}

const meta = {
  title: "Composites/PageShell",
  component: ShellDemo,
  args: {
    title: "权限矩阵",
    brand: GATEWAY_BRAND,
    navItems: GATEWAY_NAV_ITEMS,
    navZones: GATEWAY_NAV_ZONES,
    mobileNavItems: GATEWAY_MOBILE_ITEMS,
    user: GATEWAY_USER,
    roleBadge: <RoleBadge roleName="admin" />,
    health: <HealthPreview />,
    onRefresh: fn(),
    onLogout: fn(),
  },
  parameters: {
    // The shell is a full-viewport layout; padding from the preview decorator
    // would make the sticky rail and fixed tabs read as a card.
    layout: "fullscreen",
  },
} satisfies Meta<typeof ShellDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const DesktopLight: Story = {
  args: { variant: "desktop" },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const nav = canvas.getByRole("navigation", { name: "主导航" });
    const aside = canvasElement.querySelector("aside") as HTMLElement;

    // AC-UI-1: 248px rail, two zones and eleven Chinese destinations, title +
    // health + user + logout. The topbar title and the page h1 coexist.
    await expect(getComputedStyle(aside).width).toBe("248px");
    await expect(within(nav).getAllByRole("button")).toHaveLength(11);
    await expect(within(nav).getByText("运行")).toBeVisible();
    await expect(within(nav).getByText("治理")).toBeVisible();
    // Admin's governance zone is read-only and says so in words.
    await expect(within(nav).getByText("只读")).toBeVisible();
    await expect(canvas.getByRole("heading", { level: 1, name: "权限矩阵" })).toBeVisible();
    await expect(canvas.getByText("运行中 · 128 工具")).toBeVisible();
    await expect(canvas.getByText("admin@example.com")).toBeVisible();
    // The sidebar role capsule and the topbar UserChip both name the role.
    await expect(canvas.getAllByText("管理员").length).toBeGreaterThan(0);

    await userEvent.click(canvas.getByRole("button", { name: "刷新数据" }));
    await expect(args.onRefresh).toHaveBeenCalledTimes(1);

    await userEvent.click(canvas.getByRole("button", { name: "退出登录" }));
    await expect(args.onLogout).toHaveBeenCalledTimes(1);
  },
};

export const ViewerReadOnly: Story = {
  args: {
    variant: "desktop",
    navItems: GATEWAY_VIEWER_NAV_ITEMS,
    navZones: GATEWAY_VIEWER_NAV_ZONES,
    user: GATEWAY_VIEWER_USER,
    roleBadge: <RoleBadge roleName="viewer" />,
    readOnly: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const nav = canvas.getByRole("navigation", { name: "主导航" });

    // Viewer: no Users entry, both zones read-only, persistent mode strip.
    await expect(within(nav).getAllByRole("button")).toHaveLength(10);
    await expect(within(nav).queryByRole("button", { name: "用户" })).not.toBeInTheDocument();
    await expect(within(nav).getAllByText("只读")).toHaveLength(2);
    await expect(canvas.getByText(/只读模式 · 当前账号可以浏览全部数据/)).toBeVisible();
    await expect(canvas.getByText("viewer@example.com")).toBeVisible();
  },
};

export const DesktopDark: Story = {
  globals: { theme: "dark" },
  args: { variant: "desktop" },
};

export const CollapsedRail: Story = {
  args: { variant: "desktop" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const aside = canvasElement.querySelector("aside") as HTMLElement;

    await userEvent.click(canvas.getByRole("button", { name: "收起侧栏" }));
    await waitFor(() => expect(getComputedStyle(aside).width).toBe("76px"));
    // Collapsing must not remove the destinations from the a11y tree.
    await expect(canvas.getByRole("button", { name: "权限矩阵" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  },
};

export const MobileTabs: Story = {
  args: { variant: "mobile" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Wireframe S6: no side rail, four bottom tabs, title still in the topbar.
    await expect(canvas.queryByRole("navigation", { name: "主导航" })).not.toBeInTheDocument();
    const tabs = canvas.getByRole("navigation", { name: "移动导航" });
    await expect(within(tabs).getAllByRole("button")).toHaveLength(4);
    await expect(within(tabs).getByRole("button", { name: "总览" })).toBeVisible();
    await expect(within(tabs).getByRole("button", { name: "更多" })).toBeVisible();
  },
};

export const MobileDark: Story = {
  globals: { theme: "dark" },
  args: { variant: "mobile" },
};

export const ResponsiveUsesRailOnWide: Story = {
  args: { variant: "responsive" },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // In the wide Storybook canvas the responsive mode resolves to the rail.
    await expect(canvas.getByRole("navigation", { name: "主导航" })).toBeVisible();
  },
};
