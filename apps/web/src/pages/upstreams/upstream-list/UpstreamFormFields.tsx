// The upstream form's fields and validation, split out of UpstreamsPanel so a
// single file cannot grow past the 500-line limit. Presentation only: values
// and change callbacks arrive as props.

import { FormField } from "../../../components/basics/FormField/FormField.tsx";
import { Select } from "../../../components/basics/Select/Select.tsx";
import { TextInput } from "../../../components/basics/TextInput/TextInput.tsx";

export interface UpstreamFormState {
  mode: "create" | "edit";
  name: string;
  url: string;
  sensitivity: "normal" | "high";
}

const NAME_PATTERN = /^[a-z][a-z0-9_-]{1,31}$/;

export function validateUpstreamForm(form: UpstreamFormState): string | null {
  if (form.mode === "create" && !NAME_PATTERN.test(form.name)) {
    return "名称需以小写字母开头，2–32 位，可含小写字母、数字、_ 和 -";
  }
  try {
    const url = new URL(form.url);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "地址必须是 http(s) URL";
  } catch {
    return "请输入合法的上游地址";
  }
  return null;
}

export interface UpstreamFormFieldsProps {
  form: UpstreamFormState;
  onNameChange: (value: string) => void;
  onUrlChange: (value: string) => void;
  onSensitivityChange: (value: "normal" | "high") => void;
}

export function UpstreamFormFields({
  form,
  onNameChange,
  onUrlChange,
  onSensitivityChange,
}: UpstreamFormFieldsProps) {
  return (
    <>
      <FormField label="名称" required hint="小写字母开头，2–32 位；同时作为工具命名空间前缀。">
        {(control) => (
          <TextInput
            {...control}
            value={form.name}
            disabled={form.mode === "edit"}
            placeholder="crm"
            onChange={(event) => onNameChange(event.target.value)}
          />
        )}
      </FormField>

      <FormField
        label="地址"
        required
        hint="仅支持 HTTP 传输。SSRF 防护会拒绝回环/私网/云元数据地址，除非部署配置显式放行。"
      >
        {(control) => (
          <TextInput
            {...control}
            type="url"
            value={form.url}
            placeholder="https://mcp.example.com/mcp"
            onChange={(event) => onUrlChange(event.target.value)}
          />
        )}
      </FormField>

      <FormField label="数据等级" hint="高敏上游调用会进入审计的敏感统计。">
        {(control) => (
          <Select
            id={control.id}
            aria-labelledby={control["aria-labelledby"]}
            aria-describedby={control["aria-describedby"]}
            disabled={control.disabled}
            options={[
              { value: "normal", label: "普通" },
              { value: "high", label: "高敏" },
            ]}
            value={form.sensitivity}
            onValueChange={(value) => onSensitivityChange(value === "high" ? "high" : "normal")}
          />
        )}
      </FormField>

      <p className="text-neutral-text-secondary border-neutral-divider border-t pt-sm font-sans text-xs">
        认证头由服务端加密保存，本页不回显；当前注册接口也不接受在这里修改凭据。
      </p>
    </>
  );
}
