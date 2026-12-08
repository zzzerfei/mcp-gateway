// Business layer.
//
// Layer contract (see frontend-architecture.md):
//   - Knows upstream credentials; must NOT fetch. Everything arrives through
//     props, so a story can render every validation / origin / test state.
//
// The editor stores rows, not a Record: order is user-visible, exact duplicates
// must be visible long enough to be fixed, and each row owns its show/hide
// state. Conversion to the wire shape happens in `headers.ts`.
//
// Accessibility contract:
//   - Every input has an aria-label that includes its 1-based position.
//   - Errors are role=alert via TextInput, and mark the input aria-invalid.
//   - Deleting a row moves focus to the neighbouring row (or the add button),
//     never to <body>.

import { useEffect, useMemo, useRef, useState } from "react";
import { FiEye, FiEyeOff, FiPlus, FiTrash2, FiZap } from "react-icons/fi";
import { MAX_UPSTREAM_HEADERS, MAX_UPSTREAM_HEADER_BYTES } from "@app/shared";
import { Button } from "../../basics/Button/Button.tsx";
import { IconButton } from "../../basics/IconButton/IconButton.tsx";
import { SegmentedControl } from "../../basics/SegmentedControl/SegmentedControl.tsx";
import { TextInput } from "../../basics/TextInput/TextInput.tsx";
import { cn } from "../../../lib/cn.ts";
import { validateHeaderRows, type HeaderRow } from "./headers.ts";

export type HeadersMode = "keep" | "replace" | "clear";
export type HeadersEditorVariant = "default" | "compact";

export type HeadersTestState =
  | { status: "idle" }
  | { status: "testing" }
  | { status: "success"; tools: number; latencyMs: number }
  | { status: "error"; error: string };

export interface HeadersEditorProps {
  rows: HeaderRow[];
  onChange: (rows: HeaderRow[]) => void;
  /** Existing encrypted credentials: show keep / replace / clear. */
  hasStoredHeaders?: boolean;
  /** Controlled by the form; "keep" is the safe edit default there. */
  mode?: HeadersMode;
  onModeChange?: (mode: HeadersMode) => void;
  /** Stored credentials may only be kept for the same protocol + host + port. */
  originChanged?: boolean;
  variant?: HeadersEditorVariant;
  disabled?: boolean;
  /** Section-local "test connection"; stays out of the form's submit footer. */
  onTest?: () => void;
  testState?: HeadersTestState;
  className?: string;
}

const MODE_HINTS: Record<HeadersMode, string> = {
  keep: "已配置的凭据保持不变，保存时不会重新发送。",
  replace: "保存时用下面的 headers 替换已存凭据。",
  clear: "保存时清除已存凭据；上游可能立即不可用。",
};

const LIMITS_HINT = `最多 ${MAX_UPSTREAM_HEADERS} 条 · 总值 ≤ ${
  MAX_UPSTREAM_HEADER_BYTES / 1024
}KB · 空值允许`;

function createRowId(): string {
  return crypto.randomUUID();
}

export function HeadersEditor({
  rows,
  onChange,
  hasStoredHeaders = false,
  mode = "replace",
  onModeChange,
  originChanged = false,
  variant = "default",
  disabled = false,
  onTest,
  testState,
  className,
}: HeadersEditorProps) {
  const [visibleValues, setVisibleValues] = useState<Set<string>>(new Set());
  const [pendingFocus, setPendingFocus] = useState<string | "add" | null>(null);
  const rowsContainerRef = useRef<HTMLDivElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);

  const validation = useMemo(() => validateHeaderRows(rows), [rows]);
  const compact = variant === "compact";
  const inputSize = compact ? "sm" : "md";
  const rowsVisible = !hasStoredHeaders || mode === "replace";

  useEffect(() => {
    if (pendingFocus === null) return;

    if (pendingFocus === "add") {
      addButtonRef.current?.focus();
    } else {
      const input = rowsContainerRef.current?.querySelector<HTMLInputElement>(
        `[data-row-id="${CSS.escape(pendingFocus)}"] input`,
      );
      // A controlled parent may drop the row we wanted; falling back to the
      // add button keeps keyboard users inside the editor instead of <body>.
      (input ?? addButtonRef.current)?.focus();
    }

    setPendingFocus(null);
  }, [pendingFocus]);

  const updateRow = (id: string, patch: Partial<Pick<HeaderRow, "name" | "value">>) => {
    onChange(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  const addRow = () => {
    const id = createRowId();
    onChange([...rows, { id, name: "", value: "" }]);
    setPendingFocus(id);
  };

  const removeRow = (index: number) => {
    // Prefer the row that slides into this slot, then the one above; if both
    // are gone the editor is empty, so the add button becomes the target.
    const neighbour = rows[index + 1] ?? rows[index - 1] ?? null;
    onChange(rows.filter((_, rowIndex) => rowIndex !== index));
    setPendingFocus(neighbour?.id ?? "add");
  };

  const toggleVisible = (id: string) => {
    setVisibleValues((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <section aria-label="认证头 headers" className={cn("flex min-w-0 flex-col gap-sm", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-sm">
        <h3 className="text-neutral-text-primary font-sans text-sm font-medium">认证头 headers</h3>
        <span className="text-neutral-text-secondary font-sans text-xs">
          值不回显 · 写入后加密保存
        </span>
      </div>

      {hasStoredHeaders ? (
        <div className="flex flex-col gap-1">
          <SegmentedControl
            label="已有凭据的处理方式"
            variant="compact"
            value={mode}
            onValueChange={(next) => onModeChange?.(next as HeadersMode)}
            options={[
              { value: "keep", label: "保持不变", disabled: originChanged },
              { value: "replace", label: "替换" },
              { value: "clear", label: "清除" },
            ]}
          />
          <p className="text-neutral-text-secondary font-sans text-xs">{MODE_HINTS[mode]}</p>
          {originChanged ? (
            <p className="text-status-warning-7 font-sans text-xs">
              origin 已变化，请重填或清除；「保持不变」已禁用。
            </p>
          ) : null}
        </div>
      ) : null}

      {rowsVisible ? (
        <>
          {rows.length === 0 ? (
            <p className="text-neutral-text-secondary border-neutral-border rounded-sm border border-dashed px-sm py-sm font-sans text-xs">
              尚未配置认证头。添加 Authorization 等 header 后，值会加密保存且不会回显。
            </p>
          ) : (
            <div ref={rowsContainerRef} className="flex flex-col gap-sm">
              {rows.map((row, index) => {
                const errors = validation.rowErrors.get(row.id);
                const showValue = visibleValues.has(row.id);

                return (
                  <div
                    key={row.id}
                    data-row-id={row.id}
                    className="grid grid-cols-1 items-start gap-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto]"
                  >
                    <TextInput
                      size={inputSize}
                      aria-label={`header ${index + 1} 名称`}
                      placeholder="Authorization"
                      value={row.name}
                      disabled={disabled}
                      error={errors?.name}
                      onChange={(event) => updateRow(row.id, { name: event.target.value })}
                    />

                    <TextInput
                      size={inputSize}
                      type={showValue ? "text" : "password"}
                      aria-label={`header ${index + 1} 值`}
                      placeholder="Bearer …"
                      value={row.value}
                      disabled={disabled}
                      error={errors?.value}
                      onChange={(event) => updateRow(row.id, { value: event.target.value })}
                    />

                    <span className="flex items-center gap-0.5 sm:pt-1">
                      <IconButton
                        label={`${showValue ? "隐藏" : "显示"} header ${index + 1} 的值`}
                        icon={showValue ? <FiEyeOff aria-hidden /> : <FiEye aria-hidden />}
                        size="sm"
                        disabled={disabled}
                        onClick={() => toggleVisible(row.id)}
                      />
                      <IconButton
                        label={`删除 header ${index + 1}`}
                        icon={<FiTrash2 aria-hidden />}
                        size="sm"
                        variant="danger"
                        disabled={disabled}
                        onClick={() => removeRow(index)}
                      />
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-sm">
            <Button
              ref={addButtonRef}
              variant="ghost"
              size="sm"
              icon={<FiPlus aria-hidden />}
              disabled={disabled}
              onClick={addRow}
            >
              添加 header
            </Button>
            <span className="text-neutral-text-secondary font-sans text-xs">{LIMITS_HINT}</span>
          </div>

          {validation.sectionErrors.map((message) => (
            <p key={message} role="alert" className="text-status-error-6 font-sans text-xs">
              {message}
            </p>
          ))}
        </>
      ) : null}

      {onTest ? (
        <div className="flex flex-wrap items-center gap-sm pt-1">
          <Button
            variant="secondary"
            size="sm"
            icon={<FiZap aria-hidden />}
            loading={testState?.status === "testing"}
            disabled={disabled}
            onClick={onTest}
          >
            测试连接
          </Button>

          {testState?.status === "testing" ? (
            <p role="status" className="text-neutral-text-secondary font-sans text-xs">
              测试中…
            </p>
          ) : null}
          {testState?.status === "success" ? (
            <p role="status" className="text-status-success-6 font-mono text-xs">
              {`${testState.tools} 个工具 · ${testState.latencyMs}ms`}
            </p>
          ) : null}
          {testState?.status === "error" ? (
            <p role="alert" className="text-status-error-6 font-sans text-xs">
              {testState.error}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
