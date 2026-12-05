// Business layer.
//
// Layer contract (see frontend-architecture.md):
//   - May know API-key concepts (one-time plaintext, masked storage, rotation).
//   - Must NOT fetch. The plaintext arrives in the mutation response; the page
//     owns the lifecycle, this dialog only presents it once.
//
// Wireframe S5③: the only screen where the plaintext is visible. Modal + Radix
// gives the focus trap and Esc-close; CodeBlock + CopyButton give the copy
// affordance; the warning is textual and red because "don't paste this in chat"
// is the one instruction that must survive. `copy` is injectable so a story can
// prove the copied state without browser clipboard permissions (CopyButton seam).

import { FiAlertTriangle } from "react-icons/fi";
import { Button } from "../../basics/Button/Button.tsx";
import { CodeBlock } from "../../basics/CodeBlock/CodeBlock.tsx";
import { Modal } from "../../basics/Modal/Modal.tsx";

export type KeyRevealVariant = "issue" | "rotate";

export interface KeyRevealDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The one-time plaintext, e.g. "mgw_live_…". */
  plaintextKey: string;
  variant?: KeyRevealVariant;
  owner: string;
  /** Data-plane role bound to the key. */
  role: string;
  /** Human label for the calling application, e.g. "客服中台". */
  label?: string;
  expiresInDays?: number;
  onConfirm: () => void;
  /** Test seam forwarded to CopyButton; defaults to navigator.clipboard. */
  copy?: (text: string) => Promise<void> | void;
  className?: string;
}

export function KeyRevealDialog({
  open,
  onOpenChange,
  plaintextKey,
  variant = "issue",
  owner,
  role,
  label,
  expiresInDays,
  onConfirm,
  copy,
  className,
}: KeyRevealDialogProps) {
  const rotated = variant === "rotate";

  const footer = <Button onClick={onConfirm}>我已妥善保存</Button>;

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={rotated ? "API Key 已轮换" : "API Key 已签发"}
      description="明文只出现这一次 · 关闭后无法再次查看，只能轮换"
      size="md"
      footer={footer}
      className={className}
    >
      <div className="flex flex-col gap-md">
        <CodeBlock title="明文 Key" code={plaintextKey} variant="mono" size="sm" copy={copy} />

        <p className="text-status-error-6 flex items-start gap-1.5 font-sans text-sm">
          <FiAlertTriangle aria-hidden="true" className="mt-0.5 shrink-0" />
          <span>不要贴进聊天 / 工单 · 服务端只存 SHA-256，明文不落库</span>
        </p>

        <p className="text-neutral-text-secondary font-sans text-xs">
          使用者 <span className="text-neutral-text-primary font-mono">{owner}</span>
          {" · 角色 "}
          <span className="text-neutral-text-primary font-mono">{role}</span>
          {label ? (
            <>
              {" · 归属 "}
              <span className="text-neutral-text-primary font-mono">{label}</span>
            </>
          ) : null}
          {expiresInDays !== undefined ? (
            <>
              {" · 有效期 "}
              <span className="text-neutral-text-primary font-mono">{expiresInDays} 天</span>
            </>
          ) : null}
        </p>

        {rotated ? (
          <p className="text-neutral-text-secondary font-sans text-xs">
            轮换可设置宽限期，让旧 Key 平滑失效
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
