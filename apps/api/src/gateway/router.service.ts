import { Inject, Injectable } from "@nestjs/common";
import { RbacService } from "../auth/rbac.service.ts";
import { ErrorCode, type ErrorCodeType, toolErrorText } from "../common/errors.ts";
import { rawErrorMessage, safeMessage } from "../common/safe-message.ts";
import type { AuditEntry, Caller } from "../domain.ts";
import { AuditService } from "../governance/audit.service.ts";
import type { GovernanceState } from "../governance/state.ts";
import { GOVERNANCE_STATE } from "../governance/tokens.ts";
import { ToolRegistryService } from "./registry.service.ts";
import { UpstreamManagerService } from "./upstream-manager.service.ts";

export interface RouteResult {
  content?: unknown;
  isError?: boolean;
  errorCode?: ErrorCodeType;
}

interface RouteContext {
  sessionId?: string;
  callerIp?: string;
  clientInfo?: string;
}

// Ordered governance chain as explicit awaits, never Interceptors: the order
// itself is a security/statistics invariant and one test pins it down.
@Injectable()
export class GatewayRouterService {
  constructor(
    private readonly registry: ToolRegistryService,
    private readonly upstream: UpstreamManagerService,
    private readonly rbac: RbacService,
    private readonly audit: AuditService,
    @Inject(GOVERNANCE_STATE) private readonly state: GovernanceState,
  ) {}

  async routeCall(
    fullName: string,
    args: Record<string, unknown>,
    caller: Caller,
    ctx: RouteContext = {},
  ): Promise<RouteResult> {
    const requestId = this.audit.newRequestId();
    const start = Date.now();
    const base = {
      requestId,
      keyId: caller.keyId,
      userId: caller.userId,
      userName: caller.userName,
      role: caller.toolRole,
      sessionId: ctx.sessionId ?? null,
      argsFull: JSON.stringify(args),
      callerIp: ctx.callerIp ?? null,
    };

    // 1) registry — a disabled tool must be indistinguishable from a missing one.
    const entry = this.registry.get(fullName);
    if (!entry || !entry.enabled) {
      return this.fail(
        { ...base, tool: fullName, upstream: entry?.upstream ?? null },
        ErrorCode.TOOL_NOT_FOUND,
      );
    }

    // 2) RBAC — before rate limiting: a forbidden call must not consume tokens.
    const allowed = this.rbac.buildAllowedSet(
      caller.toolRole,
      this.registry.allToolNames(),
      this.registry.currentVersion,
    );
    if (!allowed.has(fullName)) {
      if (this.rbac.getMode() !== "observe") {
        return this.fail(
          { ...base, tool: fullName, upstream: entry.upstream },
          ErrorCode.FORBIDDEN,
        );
      }
      this.audit.log({
        ...base,
        ts: Date.now(),
        event: "rbac_would_forbid",
        channel: "mcp",
        tool: fullName,
        upstream: entry.upstream,
        resultOk: true,
        errorCode: ErrorCode.WOULD_FORBID,
        durationMs: Date.now() - start,
        sensitive: entry.sensitivity === "high",
        redacted: false,
      });
    }

    // 3) token bucket — before breaker: a throttled call must not pollute stats.
    const rate = this.state.takeToken(`${caller.keyId}:${fullName}`, 120, 2);
    if (!rate.ok) {
      this.audit.log({
        ...base,
        ts: Date.now(),
        event: "rate_limit",
        channel: "mcp",
        tool: fullName,
        upstream: entry.upstream,
        resultOk: false,
        errorCode: ErrorCode.RATE_LIMITED,
        durationMs: Date.now() - start,
        sensitive: entry.sensitivity === "high",
        redacted: false,
      });
      return {
        isError: true,
        errorCode: ErrorCode.RATE_LIMITED,
        content: text(
          toolErrorText(
            ErrorCode.RATE_LIMITED,
            `请 ${Math.ceil(rate.retryAfterMs / 1000)} 秒后重试`,
          ),
        ),
      };
    }

    // 4) breaker — before the concurrency slot: an open circuit must not queue.
    if (this.state.isBreakerOpen(entry.upstream)) {
      return this.fail(
        { ...base, tool: fullName, upstream: entry.upstream },
        ErrorCode.UPSTREAM_DOWN,
      );
    }

    // 5) concurrency slot
    const acquired = await this.state.acquire(entry.upstream, 20, 50);
    if (!acquired.ok) {
      return {
        isError: true,
        errorCode: ErrorCode.UPSTREAM_BUSY,
        content: text(toolErrorText(ErrorCode.UPSTREAM_BUSY)),
      };
    }

    try {
      const result = await this.upstream.callTool(entry.upstream, entry.originalName, args, 20_000);
      this.state.onBreakerSuccess(entry.upstream);
      this.audit.log({
        ...base,
        ts: Date.now(),
        event: "tool_call",
        channel: "mcp",
        tool: fullName,
        upstream: entry.upstream,
        resultOk: !result.isError,
        durationMs: Date.now() - start,
        queueMs: acquired.queueMs,
        sensitive: entry.sensitivity === "high",
        redacted: false,
      });
      return { content: result.content ?? [], isError: result.isError ?? false };
    } catch (error) {
      const isTimeout = (error as { name?: string })?.name === "TimeoutError";
      const code = isTimeout ? ErrorCode.UPSTREAM_TIMEOUT : ErrorCode.UPSTREAM_ERROR;
      this.state.onBreakerFailure(entry.upstream, code);
      this.audit.log({
        ...base,
        ts: Date.now(),
        event: "tool_call",
        channel: "mcp",
        tool: fullName,
        upstream: entry.upstream,
        resultOk: false,
        errorCode: code,
        errorMsg: rawErrorMessage(error),
        durationMs: Date.now() - start,
        queueMs: acquired.queueMs,
        sensitive: entry.sensitivity === "high",
        redacted: false,
      });
      return {
        isError: true,
        errorCode: code,
        content: text(`[${code}] ${safeMessage(error)}`),
      };
    } finally {
      this.state.release(entry.upstream);
    }
  }

  private fail(
    base: Partial<AuditEntry> & Pick<AuditEntry, "requestId" | "tool">,
    code: ErrorCodeType,
  ): RouteResult {
    this.audit.log({
      ...base,
      ts: Date.now(),
      event: "tool_call",
      channel: "mcp",
      resultOk: false,
      errorCode: code,
      durationMs: 0,
      sensitive: false,
      redacted: false,
      userId: base.userId ?? null,
      keyId: base.keyId ?? null,
      userName: base.userName ?? null,
      role: base.role ?? null,
      sessionId: base.sessionId ?? null,
      argsFull: base.argsFull ?? null,
      callerIp: base.callerIp ?? null,
      upstream: base.upstream ?? null,
    } as AuditEntry);
    return { isError: true, errorCode: code, content: text(toolErrorText(code)) };
  }
}

function text(value: string): Array<{ type: "text"; text: string }> {
  return [{ type: "text", text: value }];
}
