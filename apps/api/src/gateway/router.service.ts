import { Inject, Injectable } from "@nestjs/common";
import { RbacService } from "../auth/rbac.service.ts";
import { ErrorCode, toolErrorText, type ErrorCodeType } from "../common/errors.ts";
import { rawErrorMessage, safeMessage } from "../common/safe-message.ts";
import type { AuditEntry, Caller } from "../domain.ts";
import { AuditService } from "../governance/audit.service.ts";
import { BreakerService } from "../governance/breaker.service.ts";
import { MetricsService } from "../governance/metrics.service.ts";
import { RateLimitService } from "../governance/ratelimit.service.ts";
import type { GovernanceState } from "../governance/state.ts";
import { GOVERNANCE_STATE } from "../governance/tokens.ts";
import { RegistryRepository } from "../repositories/registry-repository.ts";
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
  /** Audit channel; defaults to "mcp" for the data plane. */
  channel?: string;
  /** Caller-supplied request id so the response can quote the audit row. */
  requestId?: string;
}

const MAX_QUEUE_MS = 50;

// Ordered governance chain as explicit awaits, never Interceptors: the order
// is a security/statistics invariant. A forbidden call must not consume a
// token; a throttled call must not pollute breaker stats; an open circuit must
// not queue for a concurrency slot.
@Injectable()
export class GatewayRouterService {
  constructor(
    private readonly registry: ToolRegistryService,
    private readonly upstream: UpstreamManagerService,
    private readonly rbac: RbacService,
    private readonly audit: AuditService,
    @Inject(GOVERNANCE_STATE) private readonly state: GovernanceState,
    private readonly rateLimit: RateLimitService,
    private readonly breaker: BreakerService,
    private readonly metrics: MetricsService,
    private readonly registryRepo: RegistryRepository,
  ) {}

  async routeCall(
    fullName: string,
    args: Record<string, unknown>,
    caller: Caller,
    ctx: RouteContext = {},
  ): Promise<RouteResult> {
    const channel = ctx.channel ?? "mcp";
    const requestId = ctx.requestId ?? this.audit.newRequestId();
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

    // 1) registry — a disabled tool is indistinguishable from a missing one.
    const entry = this.registry.get(fullName);
    if (!entry || !entry.enabled) {
      return this.fail(
        { ...base, tool: fullName, upstream: entry?.upstream ?? null },
        ErrorCode.TOOL_NOT_FOUND,
        channel,
      );
    }

    // 2) RBAC — before rate limiting.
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
          channel,
        );
      }
      this.audit.log({
        ...base,
        ts: Date.now(),
        event: "rbac_would_forbid",
        channel,
        tool: fullName,
        upstream: entry.upstream,
        resultOk: true,
        errorCode: ErrorCode.WOULD_FORBID,
        durationMs: Date.now() - start,
        sensitive: entry.sensitivity === "high",
        redacted: false,
      });
    }

    // 3) token bucket — tool-level rateQpm override wins over the default.
    const override = this.registry.getOverride(fullName);
    const rate = this.rateLimit.take(caller.keyId, fullName, override?.rateQpm ?? null);
    if (!rate.ok) {
      this.audit.log({
        ...base,
        ts: Date.now(),
        event: "rate_limit",
        channel,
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

    // 4) breaker — before the concurrency slot, so an open circuit never queues.
    if (this.breaker.isOpen(entry.upstream)) {
      return this.fail(
        { ...base, tool: fullName, upstream: entry.upstream },
        ErrorCode.UPSTREAM_DOWN,
        channel,
      );
    }

    // 5) concurrency slot — per upstream, stdio capped at 2 even though phase
    // 1 only has HTTP transports.
    const upstreamConfig = await this.registryRepo.upstreamByName(entry.upstream);
    const configuredLimit = upstreamConfig?.concurrency ?? 20;
    const limit =
      upstreamConfig?.transport === "stdio" ? Math.min(configuredLimit, 2) : configuredLimit;
    const acquired = await this.state.acquire(entry.upstream, limit, MAX_QUEUE_MS);
    if (!acquired.ok) {
      // The reference silently dropped this failure; we audit it so the
      // admin dashboard can see UPSTREAM_BUSY instead of a black hole.
      this.audit.log({
        ...base,
        ts: Date.now(),
        event: "tool_call",
        channel,
        tool: fullName,
        upstream: entry.upstream,
        resultOk: false,
        errorCode: ErrorCode.UPSTREAM_BUSY,
        durationMs: Date.now() - start,
        sensitive: entry.sensitivity === "high",
        redacted: false,
      });
      return {
        isError: true,
        errorCode: ErrorCode.UPSTREAM_BUSY,
        content: text(toolErrorText(ErrorCode.UPSTREAM_BUSY)),
      };
    }

    try {
      const result = await this.upstream.callTool(
        entry.upstream,
        entry.originalName,
        args,
        upstreamConfig?.timeoutMs ?? 20_000,
      );
      await this.breaker.onSuccess(entry.upstream);
      this.metrics.recordToolCall(entry.upstream, !result.isError, Date.now() - start);
      this.audit.log({
        ...base,
        ts: Date.now(),
        event: "tool_call",
        channel,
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
      await this.breaker.onFailure(entry.upstream, code, "upstream-error");
      this.metrics.recordToolCall(entry.upstream, false, Date.now() - start);
      this.audit.log({
        ...base,
        ts: Date.now(),
        event: "tool_call",
        channel,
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
    channel: string,
  ): RouteResult {
    this.audit.log({
      ...base,
      ts: Date.now(),
      event: "tool_call",
      channel,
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
    if (base.upstream) this.metrics.recordToolCall(base.upstream, false, 0);
    return { isError: true, errorCode: code, content: text(toolErrorText(code)) };
  }
}

function text(value: string): Array<{ type: "text"; text: string }> {
  return [{ type: "text", text: value }];
}
