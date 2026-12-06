import { Test } from "@nestjs/testing";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GOVERNANCE_STATE } from "../src/governance/tokens.ts";
import { InMemoryGovernanceState } from "../src/governance/state.ts";
import { RateLimitService } from "../src/governance/ratelimit.service.ts";
import { BreakerService } from "../src/governance/breaker.service.ts";
import { MetricsService } from "../src/governance/metrics.service.ts";
import { BreakerEventsService } from "../src/governance/breaker-events.service.ts";
import { RegistryRepository } from "../src/repositories/registry-repository.ts";

let state: InMemoryGovernanceState;

beforeEach(() => {
  state = new InMemoryGovernanceState();
});

describe("RateLimitService · 工具级 QPM 覆写", () => {
  let service: RateLimitService;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [RateLimitService, { provide: GOVERNANCE_STATE, useValue: state }],
    }).compile();
    service = module.get(RateLimitService);
  });

  it("默认 30 QPM：30 次放行，第 31 次拒绝并给出 retryAfterMs", () => {
    for (let i = 0; i < 30; i++) expect(service.take(1, "crm__get").ok).toBe(true);
    const denied = service.take(1, "crm__get");
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.retryAfterMs).toBeGreaterThan(0);
  });

  it("rateQpm 覆写生效，且不同工具各自独立", () => {
    for (let i = 0; i < 60; i++) expect(service.take(1, "crm__fast", 60).ok).toBe(true);
    expect(service.take(1, "crm__fast", 60).ok).toBe(false);
    expect(service.take(1, "crm__slow").ok).toBe(true);
  });

  it("key × tool 维度独立：另一个 Key 不受影响", () => {
    for (let i = 0; i < 30; i++) service.take(1, "crm__get");
    expect(service.take(2, "crm__get").ok).toBe(true);
  });
});

describe("BreakerService · 迁移事件与错误分类", () => {
  let service: BreakerService;
  const events = {
    record: vi.fn(
      async (_upstream: string, _transition: { from: string; to: string; reason: string }) => {},
    ),
  };

  beforeEach(async () => {
    events.record.mockClear();
    const module = await Test.createTestingModule({
      providers: [
        BreakerService,
        { provide: GOVERNANCE_STATE, useValue: state },
        { provide: BreakerEventsService, useValue: events },
        { provide: RegistryRepository, useValue: { listUpstreams: async () => [{ name: "crm" }] } },
      ],
    }).compile();
    service = module.get(BreakerService);
  });

  it("客户端错误不计入，也不产生迁移事件", async () => {
    for (let i = 0; i < 10; i++) await service.onFailure("crm", "BAD_ARGS", "client-error");
    expect(service.snapshot("crm").state).toBe("closed");
    expect(state.breakerSnapshot("crm").fails).toBe(0);
    expect(events.record).not.toHaveBeenCalled();
  });

  it("连续 5 次上游错误产生一次 opened 事件，恢复时产生 recovered 事件", async () => {
    for (let i = 0; i < 4; i++) await service.onFailure("crm", "UPSTREAM_ERROR", "upstream-error");
    expect(events.record).not.toHaveBeenCalled();
    await service.onFailure("crm", "UPSTREAM_ERROR", "upstream-error");
    expect(events.record).toHaveBeenCalledTimes(1);
    expect(events.record.mock.calls[0][0]).toBe("crm");
    expect(events.record.mock.calls[0][1]).toMatchObject({
      from: "closed",
      to: "open",
      reason: "UPSTREAM_ERROR",
    });
    expect(await service.onSuccess("crm")).toBe(true);
    expect(events.record.mock.calls[1][1]).toMatchObject({ from: "open", to: "closed" });
  });

  it("snapshotAll 覆盖已知上游", async () => {
    await service.onFailure("crm", "UPSTREAM_ERROR", "upstream-error");
    expect((await service.snapshotAll())[0]).toMatchObject({ upstream: "crm", state: "closed" });
    expect(state.breakerSnapshot("crm").fails).toBe(1);
  });
});

describe("MetricsService · p95 不是 AVG", () => {
  it("用排序分位而非平均值，长尾不被抹平", () => {
    const service = new MetricsService();
    for (const ms of [10, 20, 30, 1000]) service.recordToolCall("crm", true, ms);
    const snapshot = service.snapshot();
    const row = snapshot.byUpstream[0];
    expect(row.count).toBe(4);
    expect(row.p95Ms).toBe(1000);
    expect(snapshot.total).toBe(4);
    expect(snapshot.fails).toBe(0);
  });
});
