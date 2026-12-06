// Keys page: layout only. The module owns the list, the mutations and the
// one-time reveal dialog.

import { isAdminRole } from "@app/shared";
import type { ControlRole, SessionUser } from "../../api/types.ts";
import { Tag } from "../../components/basics/Tag/Tag.tsx";
import { PageHeader } from "../../components/composites/PageHeader/PageHeader.tsx";
import { KeyListConnector } from "./key-list/index.tsx";

export interface KeysPageProps {
  session: SessionUser;
}

export function KeysPage({ session }: KeysPageProps) {
  const role: ControlRole = isAdminRole(session.adminRole) ? session.adminRole : "viewer";

  return (
    <div className="flex flex-col gap-lg">
      <PageHeader
        title="API Key"
        breadcrumb="ACCESS / API KEYS"
        description="调用方身份凭据：签发、轮换与吊销 mgw_live_ Key。明文只在签发 / 轮换时出现一次，服务端只存 SHA-256。"
        actions={
          role === "viewer" ? (
            <Tag variant="readonly" size="sm">
              只读 · 仅自己的 Key
            </Tag>
          ) : undefined
        }
      />
      <KeyListConnector session={session} role={role} />
    </div>
  );
}
