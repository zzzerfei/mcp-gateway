import { describe, expect, it } from "vitest";
import type { Caller } from "../src/domain.ts";
import { InMemoryGovernanceState } from "../src/governance/state.ts";

const caller: Caller = {
  keyId: 1,
  userId: 1,
  keyPrefix: "mgw_live_ab",
  userName: "owner@example.com",
  toolRole: "admin",
  profile: "",
};

describe("GovernanceState · 进程内实现", () => {
  it("会话 caller 随会话固定，DELETE 后查不到", () => {
    const state = new InMemoryGovernanceState();
    const session = state.createSession(caller, "2025-06-18", "{}");
    expect(session?.caller).toBe(caller);
    expect(state.getSession(session!.id)?.caller.userId).toBe(1);
    state.deleteSession(session!.id);
    expect(state.getSession(session!.id)).toBeUndefined();
  });

  it("令牌桶耗尽后拒绝并给出 retryAfter", () => {
    const state = new InMemoryGovernanceState();
    expect(state.takeToken("k", 2, 1, 1000)).toMatchObject({ ok: true });
    expect(state.takeToken("k", 2, 1, 1000)).toMatchObject({ ok: true });
    const denied = state.takeToken("k", 2, 1, 1000);
    expect(denied.ok).toBe(false);
    expect(denied.retryAfterMs).toBeGreaterThan(0);
    expect(state.takeToken("k", 2, 1, 2000).ok).toBe(true);
  });

  it("熔断达阈值后打开，冷却后半开，成功即恢复", () => {
    const state = new InMemoryGovernanceState();
    for (let i = 0; i < 4; i++) expect(state.onBreakerFailure("crm", "error")).toBe(false);
    expect(state.onBreakerFailure("crm", "error")).toBe(true);
    expect(state.isBreakerOpen("crm")).toBe(true);
    expect(state.onBreakerSuccess("crm")).toBe(true);
    expect(state.isBreakerOpen("crm")).toBe(false);
  });

  it("并发槽释放后排队者被唤醒，finally 路径不泄漏", async () => {
    const state = new InMemoryGovernanceState();
    expect(await state.acquire("crm", 1, 200)).toMatchObject({ ok: true });
    const queued = state.acquire("crm", 1, 200);
    state.release("crm");
    expect(await queued).toMatchObject({ ok: true, queueMs: expect.any(Number) });
    expect(state.activeSlots("crm")).toBe(1);
    state.release("crm");
    expect(state.activeSlots("crm")).toBe(0);
  });
});
