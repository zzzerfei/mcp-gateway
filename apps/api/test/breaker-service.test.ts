import { Test } from "@nestjs/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BreakerEventRecord, UpstreamRecord } from "../src/domain.ts";
import { BreakerEventsService } from "../src/governance/breaker-events.service.ts";
import { BreakerService } from "../src/governance/breaker.service.ts";
import {
  BREAKER_COOLDOWN_MS,
  BREAKER_FAILURE_THRESHOLD,
  InMemoryGovernanceState,
} from "../src/governance/state.ts";
import { GOVERNANCE_STATE } from "../src/governance/tokens.ts";
import { RegistryRepository } from "../src/repositories/registry-repository.ts";

afterEach(() => vi.useRealTimers());

function upstream(name: string): UpstreamRecord {
  return {
    id: 1,
    name,
    displayName: `${name} (test)`,
    transport: "http",
    url: "http://127.0.0.1:9/mcp",
    enabled: true,
    sensitivity: "normal",
    timeoutMs: 20_000,
    concurrency: 20,
    lastStatus: "unknown",
    lastError: "",
    lastCheckedAt: null,
    hasHeaders: false,
  };
}

async function build(records: UpstreamRecord[], latest: Map<string, BreakerEventRecord>) {
  const state = new InMemoryGovernanceState();
  const events = {
    record: vi.fn(async () => {}),
    latestByUpstream: async () => latest,
  };

  const module = await Test.createTestingModule({
    providers: [
      BreakerService,
      { provide: GOVERNANCE_STATE, useValue: state },
      { provide: BreakerEventsService, useValue: events },
      { provide: RegistryRepository, useValue: { listUpstreams: async () => records } },
    ],
  }).compile();

  return { service: module.get(BreakerService), state, events };
}

describe("BreakerService · 运维页读模型", () => {
  it("闭合上游：阈值与冷却来自状态实现本身，失败/时间/事件都为空", async () => {
    const { service, state } = await build([upstream("crm")], new Map());

    const result = await service.listState();

    expect(result.threshold).toBe(BREAKER_FAILURE_THRESHOLD);
    expect(result.cooldownMs).toBe(BREAKER_COOLDOWN_MS);
    expect(result.generatedAt).toBeTypeOf("number");
    expect(result.items).toEqual([
      {
        upstream: "crm",
        displayName: "crm (test)",
        enabled: true,
        state: "closed",
        consecutiveFailures: 0,
        failureThreshold: BREAKER_FAILURE_THRESHOLD,
        openedAt: null,
        retryAt: null,
        lastProbeAt: null,
        lastEvent: null,
      },
    ]);
    // The read goes through GovernanceState; there is no parallel store.
    expect(state.breakerSnapshot("crm").state).toBe("closed");
  });

  it("open 上游：连续失败、openedAt、retryAt 与最新事件都来自同一次读数", async () => {
    const latest = new Map<string, BreakerEventRecord>([
      ["crm", { ts: 1_000, upstream: "crm", from: "closed", to: "open", reason: "UPSTREAM_ERROR" }],
    ]);
    const { service } = await build([upstream("crm")], latest);

    for (let i = 0; i < BREAKER_FAILURE_THRESHOLD; i++) {
      await service.onFailure("crm", "UPSTREAM_ERROR", "upstream-error");
    }

    const result = await service.listState();
    const item = result.items[0];
    expect(item.state).toBe("open");
    expect(item.consecutiveFailures).toBe(BREAKER_FAILURE_THRESHOLD);
    expect(item.openedAt).toBeGreaterThan(0);
    expect(item.retryAt).toBe((item.openedAt ?? 0) + BREAKER_COOLDOWN_MS);
    expect(item.lastEvent).toEqual(latest.get("crm"));
  });

  it("冷却后读到 half-open：retryAt 消失，探针领取时间成为 lastProbeAt", async () => {
    vi.useFakeTimers();
    const openedAt = new Date("2026-12-05T10:00:00Z").getTime();
    vi.setSystemTime(openedAt);
    const { service } = await build([upstream("crm")], new Map());

    for (let i = 0; i < BREAKER_FAILURE_THRESHOLD; i++) {
      await service.onFailure("crm", "UPSTREAM_ERROR", "upstream-error");
    }

    vi.setSystemTime(openedAt + BREAKER_COOLDOWN_MS + 1_000);
    // Claiming the probe is what records lastProbeAt; exactly one caller gets it.
    expect(service.isOpen("crm")).toBe(false);

    const item = (await service.listState()).items[0];
    expect(item.state).toBe("half-open");
    expect(item.retryAt).toBeNull();
    expect(item.lastProbeAt).toBe(openedAt + BREAKER_COOLDOWN_MS + 1_000);
  });
});
