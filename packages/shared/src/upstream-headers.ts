// Upstream custom headers are validated in exactly one place: the API rejects
// invalid input with 400, and the console marks the same rows before saving.
// Keeping the list and the rules here is what stops the two sides drifting.
//
// The reserved four are owned by the MCP streamable-HTTP transport; a configured
// value would be silently overwritten (or break the handshake/session), which is
// why they are rejected instead of filtered.

export const RESERVED_UPSTREAM_HEADERS = [
  "accept",
  "content-type",
  "mcp-session-id",
  "host",
] as const;

const RESERVED = new Set<string>(RESERVED_UPSTREAM_HEADERS);

export const MAX_UPSTREAM_HEADERS = 20;
export const MAX_UPSTREAM_HEADER_BYTES = 16 * 1024;

// RFC 7230 token: the only characters a header name may contain.
const TOKEN = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

export function isReservedUpstreamHeader(key: string): boolean {
  return RESERVED.has(key.toLowerCase());
}

// Byte length without TextEncoder/Blob: this package must stay usable from
// both the browser and Node without pulling in either environment's globals.
function utf8Length(value: string): number {
  let bytes = 0;
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    bytes += code <= 0x7f ? 1 : code <= 0x7ff ? 2 : code <= 0xffff ? 3 : 4;
  }
  return bytes;
}

export interface UpstreamHeaderIssue {
  /** Offending key as typed; empty for whole-map limits (count / total size). */
  key: string;
  message: string;
}

export type UpstreamHeadersValidation = { ok: true } | { ok: false; issues: UpstreamHeaderIssue[] };

/**
 * Pure validation shared by the API schema and the console form. Empty values
 * are allowed (a proxy may require a header with no value); CR/LF are not,
 * because they would let a value inject another header.
 */
export function validateUpstreamHeaders(
  headers: Record<string, string>,
): UpstreamHeadersValidation {
  const issues: UpstreamHeaderIssue[] = [];
  const seen = new Set<string>();
  let totalBytes = 0;

  for (const [key, value] of Object.entries(headers)) {
    const lower = key.toLowerCase();
    if (isReservedUpstreamHeader(lower)) {
      issues.push({ key, message: "该 header 由传输层管理" });
    } else if (!TOKEN.test(key)) {
      issues.push({ key, message: "header 名只允许 RFC token 字符" });
    }
    if (/[\r\n]/.test(value)) {
      issues.push({ key, message: "header 值不能包含换行" });
    }
    if (seen.has(lower)) {
      issues.push({ key, message: "header 名重复" });
    } else {
      seen.add(lower);
    }
    totalBytes += utf8Length(value);
  }

  const entries = Object.keys(headers).length;
  if (entries > MAX_UPSTREAM_HEADERS) {
    issues.push({ key: "", message: `header 最多 ${MAX_UPSTREAM_HEADERS} 条` });
  }
  if (totalBytes > MAX_UPSTREAM_HEADER_BYTES) {
    issues.push({ key: "", message: "header 总值不能超过 16KB" });
  }

  return issues.length > 0 ? { ok: false, issues } : { ok: true };
}
