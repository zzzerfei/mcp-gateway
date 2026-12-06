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
import { Select } from "../../../components/basics/Select/Select.tsx";
import { Tag } from "../../../components/basics/Tag/Tag.tsx";
import { TextInput } from "../../../components/basics/TextInput/TextInput.tsx";
import { FormField } from "../../../components/basics/FormField/FormField.tsx";
import { ConfirmDialog } from "../../../components/composites/ConfirmDialog/ConfirmDialog.tsx";
import {
  DataTable,
  type DataTableColumn,
} from "../../../components/composites/DataTable/DataTable.tsx";
import { FormModal } from "../../../components/composites/FormModal/FormModal.tsx";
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
  onIssue: (input: IssueKeyInput) => Promise<KeyMutationOutcome>;
  onRotate: (row: KeyRow, graceMs: number) => Promise<KeyMutationOutcome>;
  onRevoke: (row: KeyRow, reason: RevokeReason) => Promise<string | null>;
}

const STATUS_VARIANT: Record<KeyStatus, "success" | "danger" | "warning"> = {
  active: "success",
  revoked: "danger",
  expired: "warning",
};

const EXPIRY_OPTIONS = [
  { value: "30", label: "30 天" },
  { value: "90", label: "90 天" },
  { value: "180", label: "180 天" },
  { value: "never", label: "永不过期" },
];

const GRACE_OPTIONS = [
  { value: "0", label: "立即失效" },
  { value: "3600000", label: "1 小时" },
  { value: "86400000", label: "24 小时" },
];

const REVOKE_REASONS: Array<{ value: RevokeReason; label: string }> = [
  { value: "leave", label: "离职" },
  { value: "leak", label: "泄露" },
  { value: "rotate", label: "轮换" },
  { value: "other", label: "其他" },
];

interface DialogState {
  saving: boolean;
  error: string | null;
}

const IDLE_DIALOG: DialogState = { saving: false, error: null };

export function KeysPanel({
  rows,
  summary,
  loading,
  error,
  onRetry,
  roleOptions,
  defaultToolRole,
  onIssue,
  onRotate,
  onRevoke,
}: KeysPanelProps) {
  const initialRole = roleOptions.some((option) => option.value === defaultToolRole)
    ? defaultToolRole
    : (roleOptions[0]?.value ?? "");

  const [issueOpen, setIssueOpen] = useState(false);
  const [issueName, setIssueName] = useState("");
  const [issueRole, setIssueRole] = useState(initialRole);
  const [issueExpiry, setIssueExpiry] = useState("90");
  const [issueDialog, setIssueDialog] = useState<DialogState>(IDLE_DIALOG);

  const [rotateTarget, setRotateTarget] = useState<KeyRow | null>(null);
  const [grace, setGrace] = useState("86400000");
  const [rotateDialog, setRotateDialog] = useState<DialogState>(IDLE_DIALOG);

  const [revokeTarget, setRevokeTarget] = useState<KeyRow | null>(null);
  const [revokeReason, setRevokeReason] = useState<RevokeReason>("leave");
  const [revokeDialog, setRevokeDialog] = useState<DialogState>(IDLE_DIALOG);

  const openIssue = () => {
    setIssueName("");
    setIssueRole(initialRole);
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

    setIssueDialog({ saving: true, error: null });
    const result = await onIssue({
      name,
      toolRole: issueRole,
      expiresInDays: issueExpiry === "never" ? null : Number(issueExpiry),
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

  const actions = (row: KeyRow) => (
    <span className="flex items-center gap-1">
      <IconButton
        label={`轮换 ${row.prefix}`}
        icon={<FiRotateCw aria-hidden />}
        size="sm"
        disabled={row.status === "revoked"}
        onClick={() => {
          setGrace("86400000");
          setRotateDialog(IDLE_DIALOG);
          setRotateTarget(row);
        }}
      />
      <IconButton
        label={`吊销 ${row.prefix}`}
        icon={<FiTrash2 aria-hidden />}
        size="sm"
        variant="danger"
        disabled={row.status === "revoked"}
        onClick={() => {
          setRevokeReason("leave");
          setRevokeDialog(IDLE_DIALOG);
          setRevokeTarget(row);
        }}
      />
    </span>
  );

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
          <Button size="sm" icon={<FiPlus aria-hidden />} onClick={openIssue}>
            签发 Key
          </Button>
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
          description:
            "签发一个 mgw_live_ Key 用于 Agent 连接网关；明文只出现一次，服务端只存 SHA-256。",
          action: { label: "签发第一个 Key", onClick: openIssue },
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

      <FormModal
        open={issueOpen}
        onOpenChange={setIssueOpen}
        title="签发 API Key"
        description="明文只在签发后的这一次弹窗出现；服务端只存 SHA-256。"
        submitLabel="签发"
        saving={issueDialog.saving}
        error={issueDialog.error}
        onSubmit={() => void submitIssue()}
      >
        <FormField label="用途名称" required hint="例如「客服机器人-生产」，用于在列表里辨认。">
          {(control) => (
            <TextInput
              {...control}
              value={issueName}
              placeholder="例如 客服机器人-生产"
              onChange={(event) => setIssueName(event.target.value)}
            />
          )}
        </FormField>
        <FormField label="数据面角色" required hint="决定这个 Key 在 /mcp 上能调用哪些工具。">
          {(control) => (
            <Select
              {...control}
              options={roleOptions}
              value={issueRole}
              onValueChange={setIssueRole}
              placeholder={roleOptions.length ? "请选择角色" : "暂无可用角色"}
              disabled={roleOptions.length === 0}
            />
          )}
        </FormField>
        <FormField label="有效期">
          {(control) => (
            <Select
              {...control}
              options={EXPIRY_OPTIONS}
              value={issueExpiry}
              onValueChange={setIssueExpiry}
            />
          )}
        </FormField>
      </FormModal>

      <FormModal
        open={rotateTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRotateTarget(null);
        }}
        title={`轮换 API Key · ${rotateTarget?.prefix ?? ""}`}
        description={`${rotateTarget?.name ?? ""} · 新 Key 立即生效，旧 Key 在宽限期结束后失效。`}
        submitLabel="轮换并生成新 Key"
        saving={rotateDialog.saving}
        error={rotateDialog.error}
        onSubmit={() => void submitRotate()}
      >
        <FormField
          label="旧 Key 宽限期"
          hint="宽限期内旧 Key 仍可用，适合滚动发布；到期后立即失效，不可恢复。"
        >
          {(control) => (
            <Select {...control} options={GRACE_OPTIONS} value={grace} onValueChange={setGrace} />
          )}
        </FormField>
        <p className="text-neutral-text-secondary font-sans text-xs">
          轮换会签发一个新 Key；如果只是不再使用，请走「吊销」而不是反复轮换。
        </p>
      </FormModal>

      <ConfirmDialog
        open={revokeTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null);
        }}
        title={`吊销 API Key · ${revokeTarget?.prefix ?? ""}`}
        description={`${revokeTarget?.name ?? ""} · 吊销立即失效，不可恢复；审计与变更记录保留。`}
        tone="danger"
        confirmLabel="确认吊销"
        loading={revokeDialog.saving}
        error={revokeDialog.error}
        onConfirm={() => void submitRevoke()}
        onCancel={() => setRevokeTarget(null)}
      >
        <fieldset className="flex flex-col gap-sm">
          <legend className="text-neutral-text-secondary mb-1 font-sans text-sm">吊销原因</legend>
          <div className="flex flex-wrap gap-sm">
            {REVOKE_REASONS.map((reason) => (
              <label
                key={reason.value}
                className={[
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-sm border px-2.5 py-1.5 font-sans text-xs transition-colors",
                  "has-[:focus-visible]:outline-primary-6 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2",
                  revokeReason === reason.value
                    ? "border-primary-6 bg-primary-1 text-primary-6"
                    : "border-neutral-border text-neutral-text-secondary hover:bg-neutral-bg-elevated",
                ].join(" ")}
              >
                <input
                  type="radio"
                  name="revoke-reason"
                  className="sr-only"
                  value={reason.value}
                  checked={revokeReason === reason.value}
                  onChange={() => setRevokeReason(reason.value)}
                />
                {reason.label}
              </label>
            ))}
          </div>
        </fieldset>
        <p className="text-neutral-text-secondary font-sans text-xs">
          如果是正常轮换，请走「轮换」，而不是吊销。
        </p>
      </ConfirmDialog>
    </div>
  );
}
