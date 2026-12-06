// Preview-drawer state and constants, kept beside the connector for the same
// 500-line reason as RoleDialogs.tsx. No fetching here.

import type { PermissionPreviewDto } from "../../../api/types.ts";
import type { ImpactPreviewData } from "../../../components/business/ImpactPreviewDrawer/ImpactPreviewDrawer.tsx";

export const EMPTY_IMPACT: ImpactPreviewData = {
  beforeVisible: 0,
  afterVisible: 0,
  affectedKeyCount: 0,
  callsLast7d: 0,
  blocked: 0,
  newlyAllowed: 0,
  gained: [],
  lost: [],
  affectedKeys: [],
};

export const WEEK_MS = 7 * 86_400_000;

export interface PreviewState {
  open: boolean;
  loading: boolean;
  error: string | null;
  data: PermissionPreviewDto | null;
  variant: "dry-run" | "applied";
  appliedAt?: string;
  applying: boolean;
}

export const CLOSED_PREVIEW: PreviewState = {
  open: false,
  loading: false,
  error: null,
  data: null,
  variant: "dry-run",
  applying: false,
};

export function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString("zh-CN", { hour12: false });
}
