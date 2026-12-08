// Typed results: "not found" is a normal outcome, not an exception. Services
// return it; only routes decide which HTTP status it maps to.
export type ServiceResult<T> =
  | { ok: true; value: T }
  | { ok: false; reason: FailureReason; message?: string };

export type FailureReason =
  | "not_found"
  | "invalid"
  | "forbidden"
  | "conflict"
  | "expired"
  | "rate_limited"
  | "unavailable";

export function ok<T>(value: T): ServiceResult<T> {
  return { ok: true, value };
}

export function fail<T>(reason: FailureReason, message?: string): ServiceResult<T> {
  return message === undefined ? { ok: false, reason } : { ok: false, reason, message };
}

export const ErrorCode = {
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  WOULD_FORBID: "WOULD_FORBID",
  TOOL_NOT_FOUND: "TOOL_NOT_FOUND",
  RATE_LIMITED: "RATE_LIMITED",
  UPSTREAM_DOWN: "UPSTREAM_DOWN",
  UPSTREAM_BUSY: "UPSTREAM_BUSY",
  UPSTREAM_TIMEOUT: "UPSTREAM_TIMEOUT",
  UPSTREAM_ERROR: "UPSTREAM_ERROR",
  BAD_ARGS: "BAD_ARGS",
  INTERNAL: "INTERNAL",
} as const;

export type ErrorCodeType = (typeof ErrorCode)[keyof typeof ErrorCode];

export const ERROR_TEXT: Record<ErrorCodeType, string> = {
  UNAUTHORIZED: "未授权",
  FORBIDDEN: "无权调用该工具",
  WOULD_FORBID: "影子模式下放行，实际无权限（仅审计标记）",
  TOOL_NOT_FOUND: "工具不存在或已下线",
  RATE_LIMITED: "调用过于频繁，请稍后重试",
  UPSTREAM_DOWN: "上游服务暂不可用",
  UPSTREAM_BUSY: "上游繁忙，请稍后重试",
  UPSTREAM_TIMEOUT: "上游响应超时",
  UPSTREAM_ERROR: "工具执行失败",
  BAD_ARGS: "参数不合法",
  INTERNAL: "网关内部错误",
};

// Tool-level failures travel as MCP `isError:true`, never as a JSON-RPC error
// frame, so the model can adapt its strategy instead of treating it as a
// protocol break.
export class GatewayToolError extends Error {
  constructor(
    public readonly code: ErrorCodeType,
    public readonly safeMessage: string,
    public readonly rawError?: string,
    public readonly kind: "client-error" | "upstream-error" = "upstream-error",
  ) {
    super(`[${code}] ${safeMessage}`);
  }

  get isClientError(): boolean {
    return this.kind === "client-error";
  }
}

export function clientError(code: ErrorCodeType, msg: string): GatewayToolError {
  return new GatewayToolError(code, msg, undefined, "client-error");
}

export function toolErrorText(code: ErrorCodeType, msg = ERROR_TEXT[code]): string {
  return `[${code}] ${msg}`;
}
