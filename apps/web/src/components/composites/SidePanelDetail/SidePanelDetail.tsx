// Composites layer — see EmptyState.tsx for the layer contract.
//
// Drawer + KeyValueList, with the three states the drill-down surfaces need.
// B3c's AuditDetailDrawer and ImpactPreviewDrawer own the domain-specific
// content; this component only supplies the frame and state handling.
//
// Loading keeps the drawer's structure, error keeps a retry, and an empty panel
// says so instead of rendering a blank sheet.

import type { ReactElement, ReactNode } from "react";
import { Drawer, type DrawerSize } from "../../basics/Drawer/Drawer.tsx";
import { EmptyState } from "../EmptyState/EmptyState.tsx";
import { ErrorBanner } from "../ErrorBanner/ErrorBanner.tsx";
import { KeyValueList, type KeyValueItem } from "../KeyValueList/KeyValueList.tsx";
import { Skeleton } from "../Skeleton/Skeleton.tsx";

export interface SidePanelDetailProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  items?: KeyValueItem[];
  /** Names the definition list when the panel has several sections. */
  listLabel?: string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  footer?: ReactNode;
  /** Extra sections below the key-value block. */
  children?: ReactNode;
  /** Optional trigger rendered through Radix so focus returns to it on close. */
  trigger?: ReactElement;
  emptyText?: string;
  size?: DrawerSize;
}

export function SidePanelDetail({
  open,
  onOpenChange,
  title,
  description,
  items,
  listLabel,
  loading = false,
  error,
  onRetry,
  footer,
  children,
  trigger,
  emptyText = "暂无详情",
  size = "md",
}: SidePanelDetailProps) {
  const hasItems = Boolean(items && items.length > 0);
  const isEmpty = !loading && !error && !hasItems && !children;

  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      variant="full-screen-mobile"
      size={size}
      overlay="none"
      footer={footer}
      trigger={trigger}
    >
      <div className="flex flex-col gap-lg">
        {loading ? <Skeleton variant="text" lines={6} label={`${title}加载中`} /> : null}

        {!loading && error ? <ErrorBanner message={error} onRetry={onRetry} /> : null}

        {!loading && !error && hasItems ? (
          <KeyValueList label={listLabel ?? title} items={items ?? []} emptyText={emptyText} />
        ) : null}

        {!loading && !error ? children : null}

        {isEmpty ? <EmptyState variant="compact" title={emptyText} /> : null}
      </div>
    </Drawer>
  );
}
