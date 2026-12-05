import { Test } from "@nestjs/testing";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RbacService } from "../src/auth/rbac.service.ts";
import type { Caller } from "../src/domain.ts";
import { ToolRegistryService } from "../src/gateway/registry.service.ts";
import { GatewayRouterService } from "../src/gateway/router.service.ts";
import { UpstreamManagerService } from "../src/gateway/upstream-manager.service.ts";
import { AuditService } from "../src/governance/audit.service.ts";
import { GOVERNANCE_STATE } from "../src/governance/tokens.ts";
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

const registry = {
  get: () => ({
    fullName: "crm__secret.token",
    upstream: "crm",
    originalName: "secret.token",
    enabled: true,
    sensitivity: "high",
  }),
  allToolNames: () => ["crm__secret.token"],
  currentVersion: 1,
  getOverride: () => undefined,
};
const upstream = {
  callTool: vi.fn(async () => ({ content: [{ type: "text", text: "ok" }], isError: false })),
};
const rbac = { buildAllowedSet: () => new Set<string>(), getMode: () => mode };
const audit = { newRequestId: () => "req-1", log: vi.fn() };
const state = {
  takeToken: () => ({ ok: true, retryAfterMs: 0 }),
  isBreakerOpen: () => false,
  acquire: async () => ({ ok: true, queueMs: 0 }),
  release: () => {},
  onBreakerSuccess: () => false,
  onBreakerFailure: () => false,
  activeSlots: () => 0,
};
const rateLimit = { take: vi.fn(() => ({ ok: true, retryAfterMs: 0 })) };
const breaker = {
  isOpen: () => false,
  onFailure: vi.fn(async () => false),
  onSuccess: vi.fn(async () => true),
};
const metrics = { recordToolCall: vi.fn() };
const registryRepo = {
  upstreamByName: async () => ({ concurrency: 20, timeoutMs: 20_000, transport: "http" }),
};
const extraProviders = [
  { provide: RateLimitService, useValue: rateLimit },
  { provide: BreakerService, useValue: breaker },
  { provide: MetricsService, useValue: metrics },
  { provide: RegistryRepository, useValue: registryRepo },
];
let mode: "enforce" | "observe" = "enforce";
let service: GatewayRouterService;

beforeEach(async () => {
  mode = "enforce";
  vi.clearAllMocks();
  const module = await Test.createTestingModule({
    providers: [
      GatewayRouterService,
      { provide: ToolRegistryService, useValue: registry },
      { provide: UpstreamManagerService, useValue: upstream },
      { provide: RbacService, useValue: rbac },
      { provide: AuditService, useValue: audit },
      { provide: GOVERNANCE_STATE, useValue: state },
      ...extraProviders,
    ],
  }).compile();
  service = module.get(GatewayRouterService);
});

describe("GatewayRouterService · RBAC 模式与治理链顺序", () => {
  it("enforce 模式：无权限直接 FORBIDDEN，不调用上游、不消耗令牌", async () => {
    const take = vi.fn(() => ({ ok: true, retryAfterMs: 0 }));
    const module = await Test.createTestingModule({
      providers: [
        GatewayRouterService,
        { provide: ToolRegistryService, useValue: registry },
        { provide: UpstreamManagerService, useValue: upstream },
        { provide: RbacService, useValue: rbac },
        { provide: AuditService, useValue: audit },
        { provide: GOVERNANCE_STATE, useValue: state },
        ...extraProviders,
        { provide: RateLimitService, useValue: { take } },
      ],
    }).compile();
    const result = await (module.get(GatewayRouterService) as GatewayRouterService).routeCall(
      "crm__secret.token",
      {},
      caller,
    );
    expect(result.isError).toBe(true);
    expect(result.errorCode).toBe("FORBIDDEN");
    expect(upstream.callTool).not.toHaveBeenCalled();
    expect(take).not.toHaveBeenCalled();
  });

  it("observe 模式：越权调用照常到上游，并产生 rbac_would_forbid 审计", async () => {
    mode = "observe";
    const result = await service.routeCall("crm__secret.token", {}, caller);
    expect(result.isError).toBe(false);
    expect(upstream.callTool).toHaveBeenCalledTimes(1);
    const events = audit.log.mock.calls.map(
      (call) => call[0] as { event: string; errorCode?: string },
    );
    expect(
      events.some((e) => e.event === "rbac_would_forbid" && e.errorCode === "WOULD_FORBID"),
    ).toBe(true);
  });
});
