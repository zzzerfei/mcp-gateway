// Upstream create/edit form. Presentation + local draft state only: the
// connector owns the mutation; the form owns the controlled fields, the
// credential mode, the test result and the clear confirmation.
//
// Keeping this out of UpstreamsPanel.tsx matters for two reasons: the panel
// stays under the 500-line budget, and the form can be tested in isolation
// with a fake onSave/onTest without the table.

import { useEffect, useMemo, useState } from "react";
import type { TestUpstreamResponse } from "../../../api/types.ts";
import { FormModal } from "../../../components/composites/FormModal/FormModal.tsx";
import { ConfirmDialog } from "../../../components/composites/ConfirmDialog/ConfirmDialog.tsx";
import {
  HeadersEditor,
  type HeadersMode,
  type HeadersTestState,
} from "../../../components/business/HeadersEditor/HeadersEditor.tsx";
import {
  headerRowsToRecord,
  validateHeaderRows,
  type HeaderRow,
} from "../../../components/business/HeadersEditor/headers.ts";
import { UpstreamFormFields, validateUpstreamForm } from "./UpstreamFormFields.tsx";
import type { UpstreamRow } from "./UpstreamsPanel.tsx";

export interface UpstreamDraft {
  name: string;
  url: string;
  sensitivity: "normal" | "high";
  /** Omitted = keep stored; {} = clear; values = replace. */
  headers?: Record<string, string>;
}

export type TestOutcome =
  | { ok: true; tools: number; latencyMs: number }
  | { ok: false; error: string };

export type UpstreamFormInitial = { mode: "create" } | { mode: "edit"; row: UpstreamRow };

export interface UpstreamFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: UpstreamFormInitial | null;
  onSave: (draft: UpstreamDraft) => Promise<string | null>;
  onTest: (input: {
    name?: string;
    url: string;
    headers?: Record<string, string>;
  }) => Promise<TestOutcome>;
}

interface DraftState {
  mode: "create" | "edit";
  name: string;
  url: string;
  sensitivity: "normal" | "high";
  originalUrl: string;
  hasStoredHeaders: boolean;
  headersMode: HeadersMode;
  rows: HeaderRow[];
}

function originOf(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

function initialState(initial: UpstreamFormInitial | null): DraftState {
  if (initial?.mode === "edit") {
    return {
      mode: "edit",
      name: initial.row.name,
      url: initial.row.url,
      sensitivity: initial.row.sensitivity,
      originalUrl: initial.row.url,
      hasStoredHeaders: initial.row.hasHeaders,
      headersMode: initial.row.hasHeaders ? "keep" : "replace",
      rows: [],
    };
  }
  return {
    mode: "create",
    name: "",
    url: "",
    sensitivity: "normal",
    originalUrl: "",
    hasStoredHeaders: false,
    headersMode: "replace",
    rows: [],
  };
}

export function UpstreamForm({ open, onOpenChange, initial, onSave, onTest }: UpstreamFormProps) {
  const [form, setForm] = useState<DraftState>(() => initialState(initial));
  const [formError, setFormError] = useState<string | null>(null);
  const [testState, setTestState] = useState<HeadersTestState>({ status: "idle" });
  const [saving, setSaving] = useState(false);
  const [pendingClear, setPendingClear] = useState<UpstreamDraft | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setForm(initialState(initial));
    setFormError(null);
    setTestState({ status: "idle" });
    setPendingClear(null);
    setConfirmError(null);
  }, [open, initial]);

  const originChanged = useMemo(
    () =>
      form.mode === "edit" &&
      form.hasStoredHeaders &&
      form.originalUrl !== "" &&
      originOf(form.url) !== null &&
      originOf(form.url) !== originOf(form.originalUrl),
    [form.mode, form.hasStoredHeaders, form.originalUrl, form.url],
  );

  const updateForm = (patch: Partial<DraftState>) => {
    setForm((current) => ({ ...current, ...patch }));
    setFormError(null);
  };

  const effectiveHeaders = (): Record<string, string> | undefined => {
    if (form.mode === "edit" && form.hasStoredHeaders) {
      if (form.headersMode === "keep") return undefined;
      if (form.headersMode === "clear") return {};
    }
    return headerRowsToRecord(form.rows);
  };

  const validate = (): string | null => {
    const base = validateUpstreamForm({
      mode: form.mode,
      name: form.name,
      url: form.url,
      sensitivity: form.sensitivity,
    });
    if (base) return base;
    if (originChanged && form.headersMode === "keep") {
      return "origin 已变化，请选择「替换」重新填写，或「清除」放弃旧凭据";
    }
    if (form.mode === "create" || form.headersMode === "replace") {
      const headers = validateHeaderRows(form.rows);
      if (headers.rowErrors.size > 0 || headers.sectionErrors.length > 0) {
        return "请先修正 headers 的校验错误";
      }
      if (
        form.mode === "edit" &&
        form.hasStoredHeaders &&
        form.headersMode === "replace" &&
        headers.headerCount === 0
      ) {
        return "替换凭据时至少填写一条 header；如果要放弃旧凭据，请选择「清除」";
      }
    }
    return null;
  };

  const submit = () => {
    const error = validate();
    setFormError(error);
    if (error) return;
    const draft: UpstreamDraft = {
      name: form.name,
      url: form.url,
      sensitivity: form.sensitivity,
      headers: effectiveHeaders(),
    };
    if (form.mode === "edit" && form.hasStoredHeaders && form.headersMode === "clear") {
      setConfirmError(null);
      setPendingClear(draft);
      return;
    }
    void save(draft);
  };

  const save = async (draft: UpstreamDraft) => {
    setSaving(true);
    const error = await onSave(draft);
    setSaving(false);
    if (error) setFormError(error);
    else onOpenChange(false);
  };

  const confirmClear = async () => {
    if (!pendingClear) return;
    setSaving(true);
    const error = await onSave(pendingClear);
    setSaving(false);
    if (error) {
      setConfirmError(error);
      return;
    }
    setPendingClear(null);
    onOpenChange(false);
  };

  const test = async () => {
    const error = validate();
    if (error) {
      setFormError(error);
      return;
    }
    setFormError(null);
    setTestState({ status: "testing" });
    const outcome = await onTest({
      ...(form.mode === "edit" ? { name: form.name } : {}),
      url: form.url,
      headers: effectiveHeaders(),
    });
    setTestState(
      outcome.ok
        ? { status: "success", tools: outcome.tools, latencyMs: outcome.latencyMs }
        : { status: "error", error: outcome.error },
    );
  };

  return (
    <>
      <FormModal
        open={open}
        onOpenChange={onOpenChange}
        title={form.mode === "edit" ? `编辑上游 · ${form.name}` : "新增上游"}
        description={
          form.mode === "edit"
            ? "保存即重新连接并替换工具快照；保持凭据时不会重新发送 secret。"
            : "注册后立即拉取 tools/list，工具会以 upstream__tool 命名空间出现。"
        }
        submitLabel={form.mode === "edit" ? "保存并验证" : "注册并同步工具"}
        saving={saving}
        error={formError}
        size="lg"
        onSubmit={submit}
      >
        <UpstreamFormFields
          form={{
            mode: form.mode,
            name: form.name,
            url: form.url,
            sensitivity: form.sensitivity,
          }}
          onNameChange={(name) => updateForm({ name })}
          onUrlChange={(url) => {
            const nextOrigin = originOf(url);
            const nextOriginChanged =
              form.mode === "edit" &&
              form.hasStoredHeaders &&
              form.originalUrl !== "" &&
              nextOrigin !== null &&
              nextOrigin !== originOf(form.originalUrl);
            updateForm({
              url,
              headersMode:
                nextOriginChanged && form.headersMode === "keep" ? "replace" : form.headersMode,
            });
          }}
          onSensitivityChange={(sensitivity) => updateForm({ sensitivity })}
        />

        <HeadersEditor
          rows={form.rows}
          onChange={(rows) => updateForm({ rows })}
          hasStoredHeaders={form.hasStoredHeaders}
          mode={form.headersMode}
          onModeChange={(headersMode) => updateForm({ headersMode })}
          originChanged={originChanged}
          variant="compact"
          disabled={saving}
          onTest={() => void test()}
          testState={testState}
        />
      </FormModal>

      <ConfirmDialog
        open={pendingClear !== null}
        onOpenChange={(next) => {
          if (!next) {
            setPendingClear(null);
            setConfirmError(null);
          }
        }}
        title={`清除凭据 · ${pendingClear?.name ?? ""}`}
        description="清除后上游可能立即不可用；工具快照会保留，健康会标为 down。"
        tone="danger"
        confirmLabel="确认清除"
        loading={saving}
        error={confirmError}
        onConfirm={() => void confirmClear()}
        onCancel={() => {
          setPendingClear(null);
          setConfirmError(null);
        }}
      >
        <p className="text-neutral-text-secondary font-sans text-xs">
          这是凭据泄露后的恢复路径；确认后保存，不再验证连接。
        </p>
      </ConfirmDialog>
    </>
  );
}

// Re-export the API shape for tests/stories that want the exact response type.
export type TestResponse = TestUpstreamResponse;
