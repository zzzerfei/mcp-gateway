// Business layer.
//
// Layer contract (see frontend-architecture.md):
//   - May know the product's demo-account concept.
//   - Must NOT fetch; `enabled` and the credentials arrive as props.
//
// DESIGN.md §6: appears on the login page only when DEMO_MODE=true, dashed
// border to separate it from the real sign-in card, and a one-click 填入.
// A disabled card renders nothing — an empty dashed box would still advertise
// a backdoor the deployment does not have.

import { FiStar } from "react-icons/fi";
import { Button } from "../../basics/Button/Button.tsx";
import { cn } from "../../../lib/cn.ts";

export interface DemoAccountCardProps {
  enabled?: boolean;
  email: string;
  password: string;
  onFill: () => void;
  className?: string;
}

export function DemoAccountCard({
  enabled = true,
  email,
  password,
  onFill,
  className,
}: DemoAccountCardProps) {
  if (!enabled) return null;

  return (
    <aside
      aria-labelledby="demo-account-title"
      data-variant="login"
      className={cn(
        "border-neutral-border bg-neutral-bg-container flex flex-col gap-sm rounded-md border border-dashed p-lg",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-sm">
        <h2
          id="demo-account-title"
          className="text-neutral-text-primary flex items-center gap-2 font-sans text-sm font-medium"
        >
          <FiStar aria-hidden className="text-neutral-text-secondary size-4" />
          演示账号
        </h2>
        <Button variant="secondary" size="sm" onClick={onFill}>
          填入
        </Button>
      </div>

      <dl className="flex flex-col gap-1">
        <div className="flex min-w-0 items-baseline gap-2">
          <dt className="text-neutral-text-secondary shrink-0 font-sans text-xs">邮箱</dt>
          <dd className="text-neutral-text-primary min-w-0 truncate font-mono text-xs">{email}</dd>
        </div>
        <div className="flex min-w-0 items-baseline gap-2">
          <dt className="text-neutral-text-secondary shrink-0 font-sans text-xs">密码</dt>
          <dd className="text-neutral-text-primary min-w-0 truncate font-mono text-xs">
            {password}
          </dd>
        </div>
      </dl>

      <p className="text-neutral-text-secondary font-sans text-xs">
        只读演示：可以浏览全部页面，不能修改任何数据。
      </p>
    </aside>
  );
}
