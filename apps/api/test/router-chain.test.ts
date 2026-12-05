import { Test } from "@nestjs/testing";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Caller } from "../src/domain.ts";
import { GOVERNANCE_STATE } from "../src/governance/tokens.ts";
import { GatewayRouterService } from "../src/gateway/router.service.ts";
import { ToolRegistryService } from "../src/gateway/registry.service.ts";
import { UpstreamManagerService } from "../src/gateway/upstream-manager.service.ts";
import { RbacService } from "../src/auth/rbac.service.ts";
import { AuditService } from "../src/governance/audit.service.ts";
import { RateLimitService } from "../src/governance/ratelimit.service.ts";
import { BreakerService } from "../src/governance/breaker.service.ts";
import { MetricsService } from "../src/governance/metrics.service.ts";
import { RegistryRepository } from "../src/repositories/registry-repository.ts";

const caller: Caller = {
  keyId: 1,
  userId: 1,
  keyPrefix: "mgw_live_ab",
  userName: "owner@example.com",
  toolRole: "restricted",
  profile: "",
};

const mocks = {
  registry: {
    get: vi.fn(() => ({
      fullName: "crm__customer.get",
      upstream: "crm",
      originalName: "customer.get",
      enabled: true,
      sensitivity: "normal",
    })),
    allToolNames: () => ["crm__customer.get"],
    currentVersion: 1,
    getOverride: vi.fn(() => undefined),
  },
  upstream: {
    callTool: vi.fn(async () => ({ content: [{ type: "text", text: "ok" }], isError: false })),
  },
  rbac: { buildAllowedSet: vi.fn(() => new Set(["crm__customer.get"])), getMode: () => "enforce" },
  audit: { newRequestId: () => "req-1", log: vi.fn() },
  state: {
    acquire: vi.fn(async () => ({ ok: true, queueMs: 0 })),
    release: vi.fn(),
    activeSlots: vi.fn(() => 0),
  },
  rateLimit: { take: vi.fn(() => ({ ok: true, retryAfterMs: 0 })) },
  breaker: {
    isOpen: vi.fn(() => false),
    onFailure: vi.fn(async () => false),
    onSuccess: vi.fn(async () => true),
  },
  metrics: { recordToolCall: vi.fn() },
  registryRepo: {
    upstreamByName: vi.fn(async () => ({ concurrency: 20, timeoutMs: 20_000, transport: "http" })),
  },
};

let service: GatewayRouterService;

beforeEach(async () => {
  for (const fn of [
    mocks.registry.get,
    mocks.registry.getOverride,
    mocks.upstream.callTool,
    mocks.rbac.buildAllowedSet,
    mocks.audit.log,
    mocks.state.acquire,
    mocks.state.release,
    mocks.rateLimit.take,
    mocks.breaker.isOpen,
    mocks.breaker.onFailure,
    mocks.breaker.onSuccess,
    mocks.metrics.recordToolCall,
    mocks.registryRepo.upstreamByName,
  ])
    fn.mockClear();
  mocks.rbac.buildAllowedSet.mockReturnValue(new Set(["crm__customer.get"]));
  mocks.upstream.callTool.mockResolvedValue({
    content: [{ type: "text", text: "ok" }],
    isError: false,
  });
  mocks.breaker.isOpen.mockReturnValue(false);
  mocks.rateLimit.take.mockReturnValue({ ok: true, retryAfterMs: 0 });
  mocks.state.acquire.mockResolvedValue({ ok: true, queueMs: 0 });

  const module = await Test.createTestingModule({
    providers: [
      GatewayRouterService,
      { provide: ToolRegistryService, useValue: mocks.registry },
      { provide: UpstreamManagerService, useValue: mocks.upstream },
      { provide: RbacService, useValue: mocks.rbac },
      { provide: AuditService, useValue: mocks.audit },
      { provide: GOVERNANCE_STATE, useValue: mocks.state },
      { provide: RateLimitService, useValue: mocks.rateLimit },
      { provide: BreakerService, useValue: mocks.breaker },
      { provide: MetricsService, useValue: mocks.metrics },
      { provide: RegistryRepository, useValue: mocks.registryRepo },
    ],
  }).compile();
  service = module.get(GatewayRouterService);
});

describe("AC-4 · 治理链三条顺序不变量", () => {
  it("RBAC 拒绝不消耗令牌、不调用上游", async () => {
    mocks.rbac.buildAllowedSet.mockReturnValue(new Set<string>());
    const result = await service.routeCall("crm__customer.get", {}, caller);
    expect(result.errorCode).toBe("FORBIDDEN");
    expect(mocks.rateLimit.take).not.toHaveBeenCalled();
    expect(mocks.upstream.callTool).not.toHaveBeenCalled();
    expect(mocks.audit.log.mock.calls[0][0]).toMatchObject({ errorCode: "FORBIDDEN" });
  });

  it("被限流不触发熔断失败", async () => {
    mocks.rateLimit.take.mockReturnValue({ ok: false, retryAfterMs: 1000 });
    const result = await service.routeCall("crm__customer.get", {}, caller);
    expect(result.errorCode).toBe("RATE_LIMITED");
    expect(mocks.breaker.onFailure).not.toHaveBeenCalled();
    expect(mocks.audit.log.mock.calls[0][0]).toMatchObject({
      event: "rate_limit",
      errorCode: "RATE_LIMITED",
    });
  });

  it("熔断态不排队等并发槽", async () => {
    mocks.breaker.isOpen.mockReturnValue(true);
    const result = await service.routeCall("crm__customer.get", {}, caller);
    expect(result.errorCode).toBe("UPSTREAM_DOWN");
    expect(mocks.state.acquire).not.toHaveBeenCalled();
    expect(mocks.audit.log.mock.calls[0][0]).toMatchObject({ errorCode: "UPSTREAM_DOWN" });
  });
});

describe("AC-5 · 三路径审计 / 并发槽释放 / UPSTREAM_BUSY 不留黑洞", () => {
  it("成功、失败、快速失败三条路径各产生一条审计，异常路径也释放槽", async () => {
    await service.routeCall("crm__customer.get", {}, caller);
    expect(mocks.audit.log).toHaveBeenCalledTimes(1);
    expect(mocks.state.release).toHaveBeenCalledTimes(1);
    expect(mocks.metrics.recordToolCall).toHaveBeenCalled();

    mocks.audit.log.mockClear();
    mocks.state.release.mockClear();
    mocks.upstream.callTool.mockRejectedValueOnce(new Error("upstream exploded"));
    const failed = await service.routeCall("crm__customer.get", {}, caller);
    expect(failed.errorCode).toBe("UPSTREAM_ERROR");
    expect(mocks.audit.log).toHaveBeenCalledTimes(1);
    expect(mocks.state.release).toHaveBeenCalledTimes(1);
    expect(mocks.breaker.onFailure).toHaveBeenCalledWith("crm", "UPSTREAM_ERROR", "upstream-error");

    mocks.audit.log.mockClear();
    mocks.state.release.mockClear();
    mocks.breaker.isOpen.mockReturnValue(true);
    await service.routeCall("crm__customer.get", {}, caller);
    expect(mocks.audit.log).toHaveBeenCalledTimes(1);
    expect(mocks.state.release).not.toHaveBeenCalled();
  });

  it("并发槽满返回 UPSTREAM_BUSY 并落审计（参照物的静默黑洞在此补上）", async () => {
    mocks.state.acquire.mockResolvedValue({ ok: false, queueMs: 0 });
    const result = await service.routeCall("crm__customer.get", {}, caller);
    expect(result.errorCode).toBe("UPSTREAM_BUSY");
    expect(mocks.audit.log.mock.calls[0][0]).toMatchObject({
      event: "tool_call",
      errorCode: "UPSTREAM_BUSY",
    });
    expect(mocks.state.release).not.toHaveBeenCalled();
  });
});

describe("AC-3 · 可见即可调（同一 allowedSet）", () => {
  it("放行集里的工具可达上游，不在放行集里的返回 FORBIDDEN", async () => {
    const ok = await service.routeCall("crm__customer.get", {}, caller);
    expect(ok.isError).toBe(false);
    expect(mocks.upstream.callTool).toHaveBeenCalledTimes(1);
    mocks.rbac.buildAllowedSet.mockReturnValue(new Set<string>());
    const denied = await service.routeCall("crm__customer.get", {}, caller);
    expect(denied.errorCode).toBe("FORBIDDEN");
    expect(mocks.upstream.callTool).toHaveBeenCalledTimes(1);
  });
});
