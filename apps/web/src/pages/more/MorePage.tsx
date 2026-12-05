// Mobile "更多" destination. Wireframe S6 puts four tabs at the bottom; this
// page lists everything that did not fit, plus the theme switch (the topbar
// hides it on narrow screens).

import type { GatewayNavItem, GatewayPath } from "../../config/navigation.tsx";
import { ThemeSwitch } from "../../components/basics/ThemeSwitch/ThemeSwitch.tsx";
import type { ThemeChoice } from "../../components/basics/ThemeSwitch/theme.ts";
import { PageHeader } from "../../components/composites/PageHeader/PageHeader.tsx";

export interface MorePageProps {
  items: GatewayNavItem[];
  onNavigate: (path: GatewayPath) => void;
  themeChoice: ThemeChoice;
  onThemeChange: (choice: ThemeChoice) => void;
}

export function MorePage({ items, onNavigate, themeChoice, onThemeChange }: MorePageProps) {
  return (
    <div className="flex flex-col gap-lg">
      <PageHeader
        title="更多"
        breadcrumb="NAVIGATION / MORE"
        description="移动端未放进底部标签的目的地。"
      />

      <ul className="grid grid-cols-1 gap-sm sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => onNavigate(item.path)}
              className="border-neutral-border bg-neutral-bg-container hover:bg-neutral-bg-elevated focus-visible:outline-primary-6 flex w-full items-center gap-md rounded-md border px-md py-sm text-left transition-colors focus-visible:outline-2"
            >
              <span aria-hidden className="text-neutral-text-secondary inline-flex [&_svg]:size-5">
                {item.icon}
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="text-neutral-text-primary font-sans text-sm font-medium">
                  {item.label}
                </span>
                <span className="text-neutral-text-secondary font-mono text-xs">{item.path}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <section className="border-neutral-border bg-neutral-bg-container flex flex-col gap-sm rounded-md border p-lg">
        <h2 className="text-neutral-text-primary font-sans text-sm font-medium">主题</h2>
        <p className="text-neutral-text-secondary font-sans text-xs">
          亮色 / 暗色 / 跟随系统。桌面端也在顶栏提供同一开关。
        </p>
        <ThemeSwitch value={themeChoice} onChange={onThemeChange} />
      </section>
    </div>
  );
}
