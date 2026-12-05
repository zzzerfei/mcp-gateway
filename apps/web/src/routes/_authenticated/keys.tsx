import { createFileRoute } from "@tanstack/react-router";
import { PlaceholderPage } from "../../pages/placeholder/PlaceholderPage.tsx";

export const Route = createFileRoute("/_authenticated/keys")({
  component: () => (
    <PlaceholderPage
      title="API Key"
      breadcrumb="ACCESS / API KEYS"
      description="签发、轮换与吊销 mgw_live_ 密钥；明文只出现一次。"
      batch="B4c"
    />
  ),
});
