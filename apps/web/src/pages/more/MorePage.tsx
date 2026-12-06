// Mobile "更多" destination. Wireframe S6 puts four tabs at the bottom; this
// page lists the two desktop zones in full and hides entries the current role
// cannot read. The theme switch lives here too — the topbar hides it on narrow
// screens.

import type { GatewayNavItem, GatewayNavZone } from "../../config/navigation.tsx";
import { ThemeSwitch } from "../../components/basics/ThemeSwitch/ThemeSwitch.tsx";
import type { ThemeChoice } from "../../components/basics/ThemeSwitch/theme.ts";
import { Tag } from "../../components/basics/Tag/Tag.tsx";
import { PageHeader } from "../../components/composites/PageHeader/PageHeader.tsx";

export interface MorePageProps {
  zones: GatewayNavZone[];
  onNavigate: (path: GatewayNavItem["path"]) => void;
  themeChoice: ThemeChoice;
  onThemeChange: (choice: ThemeChoice) => void;
}

export function MorePage({ zones, onNavigate, themeChoice, onThemeChange }: MorePageProps) {
  return (
    <div className="flex flex-col gap-lg">
      <PageHeader
        title="更多"
        breadcrumb="NAVIGATION / MORE"
        description="移动端的两区导航：运行与治理。看不到的入口由当前角色决定。"
      />

      {zones.map((zone) => (
        <section
          key={zone.id}
          aria-labelledby={`more-zone-${zone.id}`}
          className="flex flex-col gap-sm"
        >
          <h2
            id={`more-zone-${zone.id}`}
            className="text-neutral-text-secondary flex items-center gap-2 font-sans text-xs"
          >
            {zone.label}
            {zone.readOnly ? (
              <Tag variant="readonly" size="sm">
                只读
              </Tag>
            ) : null}
          </h2>

          <ul className="border-neutral-border bg-neutral-bg-container flex list-none flex-col divide-y divide-neutral-divider overflow-hidden rounded-md border p-0">
            {zone.items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onNavigate(item.path)}
                  className="hover:bg-neutral-bg-elevated focus-visible:outline-primary-6 flex w-full items-center gap-md px-md py-3 text-left transition-colors focus-visible:outline-2"
                >
                  <span
                    aria-hidden
                    className="text-neutral-text-secondary inline-flex [&_svg]:size-5"
                  >
                    {item.icon}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-neutral-text-primary font-sans text-sm font-medium">
                      {item.label}
                    </span>
                    <span className="text-neutral-text-secondary truncate font-mono text-xs">
                      {item.path}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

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
