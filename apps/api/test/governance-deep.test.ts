import { afterEach, describe, expect, it, vi } from "vitest";
import { InMemoryGovernanceState } from "../src/governance/state.ts";

afterEach(() => vi.useRealTimers());

describe("GovernanceState · 令牌桶 sweep（实现细节，不改接口）", () => {
  it("sweepBuckets 清掉陈旧桶、保留活跃桶", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-05T10:00:00Z"));
    const state = new InMemoryGovernanceState();
    state.takeToken("old", 10, 1);
    vi.setSystemTime(Date.now() + 11 * 60_000);
    state.takeToken("fresh", 10, 1);
    expect(state.bucketCount()).toBe(2);
    expect(state.sweepBuckets(10 * 60_000)).toBe(1);
    expect(state.bucketCount()).toBe(1);
    expect(state.takeToken("old", 10, 1).ok).toBe(true); // recreated
  });
});

describe("GovernanceState · 熔断三态深化（实现细节，不改接口）", () => {
  it("窗口外的失败计数归零：不会跨窗口攒到阈值", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-05T10:00:00Z"));
    const state = new InMemoryGovernanceState();
    for (let i = 0; i < 4; i++) state.onBreakerFailure("crm", "error");
    expect(state.breakerSnapshot("crm").fails).toBe(4);
    vi.setSystemTime(Date.now() + 61_000);
    state.onBreakerFailure("crm", "error");
    expect(state.breakerSnapshot("crm").fails).toBe(1);
    expect(state.isBreakerOpen("crm")).toBe(false);
  });

  it("客户端错误不计入熔断失败数", () => {
    const state = new InMemoryGovernanceState();
    for (let i = 0; i < 20; i++) state.onBreakerFailure("crm", "client-error");
    expect(state.breakerSnapshot("crm").fails).toBe(0);
    expect(state.breakerState("crm")).toBe("closed");
  });

  it("冷却后进入 half-open，且只放一个探针", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-05T10:00:00Z"));
    const state = new InMemoryGovernanceState();
    for (let i = 0; i < 5; i++) state.onBreakerFailure("crm", "error");
    expect(state.isBreakerOpen("crm")).toBe(true);
    vi.setSystemTime(Date.now() + 31_000);
    expect(state.breakerState("crm")).toBe("half-open");
    expect(state.isBreakerOpen("crm")).toBe(false); // first probe claims the slot
    expect(state.isBreakerOpen("crm")).toBe(true); // second probe is rejected
    state.onBreakerSuccess("crm");
    expect(state.breakerState("crm")).toBe("closed");
    expect(state.isBreakerOpen("crm")).toBe(false);
  });

  it("breakerSnapshotAll 返回已知上游的当前态", () => {
    const state = new InMemoryGovernanceState();
    state.onBreakerFailure("crm", "error");
    expect(state.breakerSnapshotAll()).toEqual([
      { upstream: "crm", state: "closed", fails: 1, openedAt: 0 },
    ]);
  });
});

describe("GovernanceState · 并发队列上限（实现细节，不改接口）", () => {
  it("等待队列有上限，超限立即 UPSTREAM_BUSY 且不占槽", async () => {
    const state = new InMemoryGovernanceState();
    await state.acquire("crm", 1, 1000);
    const pending = Array.from({ length: 50 }, () => state.acquire("crm", 1, 1000));
    expect(state.slotStats("crm").waiting).toBe(50);
    const rejected = await state.acquire("crm", 1, 1000);
    expect(rejected.ok).toBe(false);
    expect(state.slotStats("crm")).toEqual({ active: 1, waiting: 50 });
    // Drain all waiters so the test leaves no hanging promises.
    for (let i = 0; i < 51; i++) state.release("crm");
    await Promise.all(pending);
    expect(state.activeSlots("crm")).toBe(0);
  });
});
