// Key-list connector — the page's only fetch point.
//
// The server returns every row with `userEmail` and `canManage`, so the list no
// longer assumes "the signed-in user owns every key". Capabilities come from
// the shared matrix: owner/admin may issue; a viewer sees only its own keys and
// keeps revoke (its own key) but not rotate. The user picker for issuance is
// owner/admin-only, and admin's tool-role options exclude the fully privileged
// `admin` toolRole — the same canGrantToolRole rule the API enforces.

import { can, canGrantToolRole } from "@app/shared";
import { useMemo, useState } from "react";
import { ApiRequestError } from "../../../api/client.ts";
import {
  useIssueKey,
  useKeys,
  useRevokeKey,
  useRotateKey,
  type RevokeReason,
} from "../../../api/keys.ts";
import { useRoles } from "../../../api/permissions.ts";
import { useUsers } from "../../../api/users.ts";
import type { ControlRole, SessionUser } from "../../../api/types.ts";
import { KeyRevealDialog } from "../../../components/business/KeyRevealDialog/KeyRevealDialog.tsx";
import { Toast } from "../../../components/composites/Toast/Toast.tsx";
import { useToasts } from "../../../components/composites/Toast/useToasts.ts";
import { summarizeKeys, toKeyRow, type KeyRow } from "./map.ts";
import { KeysPanel, type IssueKeyInput, type KeyMutationOutcome } from "./KeysPanel.tsx";

function errorText(error: unknown): string {
  return error instanceof ApiRequestError || error instanceof Error
    ? error.message
    : "请求失败，请稍后重试";
}

interface RevealState {
  plaintextKey: string;
  variant: "issue" | "rotate";
  role: string;
  label: string;
  owner: string;
  expiresInDays?: number;
}

export interface KeyListConnectorProps {
  session: SessionUser;
  role: ControlRole;
}

export function KeyListConnector({ session, role }: KeyListConnectorProps) {
  const keys = useKeys();
  const roles = useRoles();
  // A viewer's GET /users is a 403 by design; never fire it.
  const users = useUsers(role !== "viewer");
  const issue = useIssueKey();
  const rotate = useRotateKey();
  const revoke = useRevokeKey();
  const toasts = useToasts();
  const [reveal, setReveal] = useState<RevealState | null>(null);

  const rows = useMemo(() => (keys.data ?? []).map((key) => toKeyRow(key)), [keys.data]);
  const summary = useMemo(() => summarizeKeys(rows), [rows]);

  const roleOptions = useMemo(
    () =>
      (roles.data ?? [])
        .filter((entry) => canGrantToolRole(role, entry.name))
        .map((entry) => ({ value: entry.name, label: entry.name })),
    [roles.data, role],
  );

  const userOptions = useMemo(
    () =>
      (users.data ?? [])
        .filter((user) => user.status === "active")
        .map((user) => ({ userId: user.id, email: user.email })),
    [users.data],
  );

  const issueKey = async (input: IssueKeyInput): Promise<KeyMutationOutcome> => {
    try {
      const issued = await issue.mutateAsync(input);
      const owner =
        input.userId !== undefined
          ? ((users.data ?? []).find((user) => user.id === input.userId)?.email ?? session.email)
          : session.email;
      setReveal({
        plaintextKey: issued.raw,
        variant: "issue",
        role: issued.key.toolRole,
        label: issued.key.name,
        owner,
        expiresInDays: input.expiresInDays ?? undefined,
      });
      return { error: null };
    } catch (error) {
      return { error: errorText(error) };
    }
  };

  const rotateKey = async (row: KeyRow, graceMs: number): Promise<KeyMutationOutcome> => {
    try {
      const rotated = await rotate.mutateAsync({ id: row.id, graceMs });
      if (!rotated) return { error: "Key 不存在或已被吊销" };
      setReveal({
        plaintextKey: rotated.raw,
        variant: "rotate",
        role: rotated.key.toolRole || row.toolRole,
        label: rotated.key.name || row.name,
        owner: row.owner,
      });
      toasts.show(
        "success",
        graceMs > 0 ? "已轮换；旧 Key 在宽限期结束后失效" : "已轮换；旧 Key 立即失效",
      );
      return { error: null };
    } catch (error) {
      return { error: errorText(error) };
    }
  };

  const revokeKey = async (row: KeyRow, reason: RevokeReason): Promise<string | null> => {
    try {
      const response = await revoke.mutateAsync({ id: row.id, reason });
      if (!response.ok) return "Key 不存在或已被吊销";
      toasts.show("success", `已吊销 ${row.prefix}（${row.name}）`);
      return null;
    } catch (error) {
      return errorText(error);
    }
  };

  return (
    <>
      <KeysPanel
        rows={rows}
        summary={summary}
        loading={keys.isPending}
        error={keys.error ? errorText(keys.error) : null}
        onRetry={() => {
          void keys.refetch();
          void roles.refetch();
          if (role !== "viewer") void users.refetch();
        }}
        roleOptions={roleOptions}
        defaultToolRole={session.toolRole}
        canIssue={can(role, "keys:issue")}
        canRotate={can(role, "keys:rotate")}
        canRevoke={can(role, "keys:revoke")}
        userOptions={role === "viewer" ? undefined : userOptions}
        defaultUserId={session.sub}
        onIssue={issueKey}
        onRotate={rotateKey}
        onRevoke={revokeKey}
      />

      {reveal ? (
        <KeyRevealDialog
          open
          onOpenChange={(open) => {
            // Closing is the only way to dismiss the plaintext; it cannot be
            // recovered, which is exactly what the dialog warns about.
            if (!open) setReveal(null);
          }}
          plaintextKey={reveal.plaintextKey}
          variant={reveal.variant}
          owner={reveal.owner}
          role={reveal.role}
          label={reveal.label}
          expiresInDays={reveal.expiresInDays}
          onConfirm={() => setReveal(null)}
        />
      ) : null}

      <Toast messages={toasts.messages} onDismiss={toasts.dismiss} />
    </>
  );
}
