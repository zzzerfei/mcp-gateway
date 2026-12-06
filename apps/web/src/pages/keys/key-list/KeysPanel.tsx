// Keys presentation (wireframe S5③ + S5④).
//
// The table is the signed-in user's own credentials: there is no global admin
// list, so the 使用者 column is the session email for every row. The plaintext
// never lives here — the connector owns the one-time reveal dialog; this file
// only asks for a mutation and closes when it succeeds.
//
// Revoke is a deliberate two-step action with a reason (leave / leak / rotate /
// other). Rotation is the recovery path for a normal credential change; the
// dialog says so instead of letting revoke become the default habit.

import { useState } from "react";
import { FiPlus, FiRefreshCw, FiRotateCw, FiTrash2 } from "react-icons/fi";
import type { RevokeReason } from "../../../api/keys.ts";
import { Button } from "../../../components/basics/Button/Button.tsx";
import { CopyButton } from "../../../components/basics/CopyButton/CopyButton.tsx";
import { IconButton } from "../../../components/basics/IconButton/IconButton.tsx";
import { Tag } from "../../../components/basics/Tag/Tag.tsx";
import {
  DataTable,
  type DataTableColumn,
} from "../../../components/composites/DataTable/DataTable.tsx";
import {
  IssueKeyDialog,
  type KeyDialogState,
  RevokeKeyDialog,
  RotateKeyDialog,
} from "./KeyDialogs.tsx";
import {
  formatDate,
  formatLastUsed,
  keyStatusLabel,
  type KeyRow,
  type KeySummary,
  type KeyStatus,
} from "./map.ts";

export interface IssueKeyInput {
  name: string;
  toolRole: string;
  expiresInDays: number | null;
  /** Omitted = bind to the caller; owner/admin may pick another user. */
  userId?: number;
}

export interface KeyMutationOutcome {
  error: string | null;
}

export interface KeysPanelProps {
  rows: KeyRow[];
  summary: KeySummary;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  roleOptions: Array<{ value: string; label: string }>;
  defaultToolRole: string;
  /** Capabilities from the shared matrix; the backend enforces the same ones. */
  canIssue: boolean;
  canRotate: boolean;
  canRevoke: boolean;
  /** owner/admin may bind a key to another user; viewer cannot. */
  userOptions?: Array<{ userId: number; email: string }>;
  defaultUserId?: number;
  onIssue: (input: IssueKeyInput) => Promise<KeyMutationOutcome>;
  onRotate: (row: KeyRow, graceMs: number) => Promise<KeyMutationOutcome>;
  onRevoke: (row: KeyRow, reason: RevokeReason) => Promise<string | null>;
}

const STATUS_VARIANT: Record<KeyStatus, "success" | "danger" | "warning"> = {
  active: "success",
  revoked: "danger",
  expired: "warning",
};

const IDLE_DIALOG: KeyDialogState = { saving: false, error: null };

export function KeysPanel({
  rows,
  summary,
  loading,
  error,
  onRetry,
  roleOptions,
  defaultToolRole,
  canIssue,
  canRotate,
  canRevoke,
  userOptions,
  defaultUserId,
  onIssue,
  onRotate,
  onRevoke,
}: KeysPanelProps) {
  const initialRole = roleOptions.some((option) => option.value === defaultToolRole)
    ? defaultToolRole
    : (roleOptions[0]?.value ?? "");
  const canChooseUser = Boolean(userOptions && userOptions.length > 0) && canIssue;
  const initialUserId = defaultUserId ?? userOptions?.[0]?.userId;

  const [issueOpen, setIssueOpen] = useState(false);
  const [issueName, setIssueName] = useState("");
  const [issueRole, setIssueRole] = useState(initialRole);
  const [issueUserId, setIssueUserId] = useState<number | undefined>(initialUserId);
  const [issueExpiry, setIssueExpiry] = useState("90");
  const [issueDialog, setIssueDialog] = useState<KeyDialogState>(IDLE_DIALOG);

  const [rotateTarget, setRotateTarget] = useState<KeyRow | null>(null);
  const [grace, setGrace] = useState("86400000");
  const [rotateDialog, setRotateDialog] = useState<KeyDialogState>(IDLE_DIALOG);

  const [revokeTarget, setRevokeTarget] = useState<KeyRow | null>(null);
  const [revokeReason, setRevokeReason] = useState<RevokeReason>("leave");
  const [revokeDialog, setRevokeDialog] = useState<KeyDialogState>(IDLE_DIALOG);

  const openIssue = () => {
    setIssueName("");
    setIssueRole(initialRole);
    setIssueUserId(initialUserId);
    setIssueExpiry("90");
    setIssueDialog(IDLE_DIALOG);
    setIssueOpen(true);
  };

  const submitIssue = async () => {
    const name = issueName.trim();
    if (!name) {
      setIssueDialog({ saving: false, error: "请输入 Key 用途名称" });
      return;
    }
    if (!issueRole) {
      setIssueDialog({ saving: false, error: "请选择数据面角色" });
      return;
    }
    if (canChooseUser && issueUserId === undefined) {
      setIssueDialog({ saving: false, error: "请选择绑定用户" });
      return;
    }

    setIssueDialog({ saving: true, error: null });
    const result = await onIssue({
      name,
      toolRole: issueRole,
      expiresInDays: issueExpiry === "never" ? null : Number(issueExpiry),
      userId: canChooseUser ? issueUserId : undefined,
    });
    if (result.error) {
      setIssueDialog({ saving: false, error: result.error });
      return;
    }
    setIssueDialog(IDLE_DIALOG);
    setIssueOpen(false);
  };

  const submitRotate = async () => {
    if (!rotateTarget) return;
    setRotateDialog({ saving: true, error: null });
    const result = await onRotate(rotateTarget, Number(grace));
    if (result.error) {
      setRotateDialog({ saving: false, error: result.error });
      return;
    }
    setRotateDialog(IDLE_DIALOG);
    setRotateTarget(null);
  };

  const submitRevoke = async () => {
    if (!revokeTarget) return;
    setRevokeDialog({ saving: true, error: null });
    const failure = await onRevoke(revokeTarget, revokeReason);
    if (failure) {
      setRevokeDialog({ saving: false, error: failure });
      return;
    }
    setRevokeDialog(IDLE_DIALOG);
    setRevokeTarget(null);
  };

  const actions = (row: KeyRow) => {
    if (row.status === "revoked") return null;
    // Ownership plus capability: admin sees owner keys but may not touch them,
    // and a viewer may revoke its own key while rotate stays closed.
    if (!row.canManage || (!canRotate && !canRevoke)) {
      return (
        <Tag variant="readonly" size="sm">
          只读
        </Tag>
      );
    }

    return (
      <span className="flex items-center gap-1">
        {canRotate ? (
          <IconButton
            label={`轮换 ${row.prefix}`}
            icon={<FiRotateCw aria-hidden />}
            size="sm"
            onClick={() => {
              setGrace("86400000");
              setRotateDialog(IDLE_DIALOG);
              setRotateTarget(row);
            }}
          />
        ) : null}
        {canRevoke ? (
          <IconButton
            label={`吊销 ${row.prefix}`}
            icon={<FiTrash2 aria-hidden />}
            size="sm"
            variant="danger"
            onClick={() => {
              setRevokeReason("leave");
              setRevokeDialog(IDLE_DIALOG);
              setRevokeTarget(row);
            }}
          />
        ) : null}
      </span>
    );
  };

  const columns: DataTableColumn<KeyRow>[] = [
    {
      id: "key",
      header: "Key",
      width: "w-[16%]",
      render: (row) => (
        <span className="flex min-w-0 items-center gap-1">
          <span className="text-neutral-text-primary truncate font-mono text-xs">{row.prefix}</span>
          <CopyButton text={row.prefix} label={`复制 ${row.prefix} 前缀`} />
        </span>
      ),
    },
    {
      id: "name",
      header: "归属",
      width: "w-[13%]",
      truncate: true,
      title: (row) => row.name,
      render: (row) => (
        <span className="flex min-w-0 flex-col">
          <span className="text-neutral-text-primary truncate font-sans text-sm">{row.name}</span>
          {row.team ? (
            <span className="text-neutral-text-secondary truncate font-sans text-xs">
              {row.team}
            </span>
          ) : null}
        </span>
      ),
    },
    {
      id: "owner",
      header: "使用者",
      width: "w-[18%]",
      truncate: true,
      title: (row) => row.owner,
      render: (row) => <span className="font-mono text-xs">{row.owner}</span>,
    },
    {
      id: "role",
      header: "角色",
      width: "w-[9%]",
      render: (row) => (
        <Tag variant="outline" size="sm" className="font-mono">
          {row.toolRole}
        </Tag>
      ),
    },
    {
      id: "status",
      header: "状态",
      width: "w-[9%]",
      render: (row) => (
        <Tag variant={STATUS_VARIANT[row.status]} size="sm">
          {keyStatusLabel(row.status)}
        </Tag>
      ),
    },
    {
      id: "expiry",
      header: "到期",
      width: "w-[10%]",
      render: (row) => (
        <span
          className={
            row.status === "expired"
              ? "text-status-error-6 font-mono text-xs"
              : "text-neutral-text-secondary font-mono text-xs"
          }
        >
          {formatDate(row.expiresAt)}
        </span>
      ),
    },
    {
      id: "last-used",
      header: "最近使用",
      width: "w-[12%]",
      render: (row) => (
        <span className="text-neutral-text-secondary font-mono text-xs whitespace-nowrap">
          {formatLastUsed(row.lastUsedAt)}
        </span>
      ),
    },
    {
      id: "actions",
      header: "操作",
      width: "w-[8%]",
      render: (row) => actions(row),
    },
  ];

  return (
    <div className="flex flex-col gap-lg">
      <div className="flex flex-wrap items-center justify-between gap-sm">
        <p className="text-neutral-text-secondary font-sans text-xs">
          {`共 ${summary.total} 个 Key · ${summary.active} 个有效`}
          {summary.revoked > 0 ? ` · ${summary.revoked} 个已吊销` : ""}
          {summary.expired > 0 ? ` · ${summary.expired} 个已过期` : ""}
        </p>
        <div className="flex items-center gap-sm">
          <Button
            variant="secondary"
            size="sm"
            icon={<FiRefreshCw aria-hidden />}
            onClick={onRetry}
          >
            刷新
          </Button>
          {canIssue ? (
            <Button size="sm" icon={<FiPlus aria-hidden />} onClick={openIssue}>
              签发 Key
            </Button>
          ) : null}
        </div>
      </div>

      <DataTable
        label="API Key"
        columns={columns}
        rows={rows}
        rowKey={(row) => String(row.id)}
        loading={loading}
        error={error}
        onRetry={onRetry}
        empty={{
          title: "还没有 API Key",
          description: canIssue
            ? "签发一个 mgw_live_ Key 用于 Agent 连接网关；明文只出现一次，服务端只存 SHA-256。"
            : "管理员为你签发 Key 后，会显示在这里。查看者不能自己签发 Key。",
          action: canIssue ? { label: "签发第一个 Key", onClick: openIssue } : undefined,
        }}
        renderMobileRow={(row) => (
          <div className="border-neutral-border bg-neutral-bg-container flex flex-col gap-2 rounded-md border p-md">
            <div className="flex items-start justify-between gap-sm">
              <span className="flex min-w-0 items-center gap-1">
                <span className="text-neutral-text-primary truncate font-mono text-sm">
                  {row.prefix}
                </span>
                <CopyButton text={row.prefix} label={`复制 ${row.prefix} 前缀`} />
              </span>
              <Tag variant={STATUS_VARIANT[row.status]} size="sm">
                {keyStatusLabel(row.status)}
              </Tag>
            </div>

            <p className="text-neutral-text-primary font-sans text-sm">{row.name}</p>
            <p className="text-neutral-text-secondary font-sans text-xs">
              <span className="font-mono text-neutral-text-primary">{row.owner}</span>
              {" · "}
              <span className="font-mono">{row.toolRole}</span>
            </p>
            <p className="text-neutral-text-secondary font-mono text-xs">
              {`到期 ${formatDate(row.expiresAt)} · 最近使用 ${formatLastUsed(row.lastUsedAt)}`}
            </p>

            <div className="flex justify-end pt-1">{actions(row)}</div>
          </div>
        )}
      />

      <IssueKeyDialog
        open={issueOpen}
        onOpenChange={setIssueOpen}
        name={issueName}
        onNameChange={setIssueName}
        toolRole={issueRole}
        onToolRoleChange={setIssueRole}
        expiry={issueExpiry}
        onExpiryChange={setIssueExpiry}
        roleOptions={roleOptions}
        userId={issueUserId}
        onUserIdChange={setIssueUserId}
        userOptions={canChooseUser ? userOptions : undefined}
        dialog={issueDialog}
        onSubmit={() => void submitIssue()}
      />

      <RotateKeyDialog
        target={rotateTarget}
        onOpenChange={(open) => {
          if (!open) setRotateTarget(null);
        }}
        grace={grace}
        onGraceChange={setGrace}
        dialog={rotateDialog}
        onSubmit={() => void submitRotate()}
      />

      <RevokeKeyDialog
        target={revokeTarget}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null);
        }}
        reason={revokeReason}
        onReasonChange={setRevokeReason}
        dialog={revokeDialog}
        onConfirm={() => void submitRevoke()}
        onCancel={() => setRevokeTarget(null)}
      />
    </div>
  );
}
