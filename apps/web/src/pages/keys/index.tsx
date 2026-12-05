// Keys page: layout only. The module owns the list, the mutations and the
// one-time reveal dialog.

import type { SessionUser } from "../../api/types.ts";
import { PageHeader } from "../../components/composites/PageHeader/PageHeader.tsx";
import { KeyListConnector } from "./key-list/index.tsx";

export interface KeysPageProps {
  session: SessionUser;
}

export function KeysPage({ session }: KeysPageProps) {
  return (
    <div className="flex flex-col gap-lg">
      <PageHeader
        title="API Key"
        breadcrumb="ACCESS / API KEYS"
        description="调用方身份凭据：签发、轮换与吊销 mgw_live_ Key。明文只在签发 / 轮换时出现一次，服务端只存 SHA-256。"
      />
      <KeyListConnector session={session} />
    </div>
  );
}
