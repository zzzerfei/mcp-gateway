// Pure argument parsing for the tool console. Keeping this out of the
// connector makes the JSON contract testable without a browser or a query
// client: the textarea is only a transport for this function.

export type ParsedArguments =
  | { ok: true; arguments: Record<string, unknown> }
  | { ok: false; error: string };

export function parseArguments(text: string): ParsedArguments {
  if (text.trim() === "") return { ok: true, arguments: {} };

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: "参数不是合法 JSON" };
  }

  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ok: false, error: "参数必须是 JSON 对象（不能是数组或 null）" };
  }

  return { ok: true, arguments: parsed as Record<string, unknown> };
}

/** Pretty JSON for the result/schema panels; strings stay readable. */
export function formatJson(value: unknown): string {
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2) ?? String(value);
  } catch {
    return String(value);
  }
}
