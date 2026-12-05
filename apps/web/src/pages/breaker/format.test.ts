import { describe, expect, it } from "vitest";
import type { BreakerEventDto, BreakerUpstreamStateDto } from "../../api/types.ts";
import {
  eventsSummary,
  formatClock,
  formatFullTime,
  formatMinute,
  formatRelative,
  pageCount,
  rangeToFrom,
  recoverySeconds,
  stateLabel,
  stateTagVariant,
  toBreakerCard,
  toEventRow,
} from "./format.ts";

const NOW = new Date(2026, 11, 5, 10, 38, 12).getTime();

function upstream(patch: Partial<BreakerUpstreamStateDto> = {}): BreakerUpstreamStateDto {
  return {
    upstream: "crm",
    displayName: "crm",
    enabled: true,
    state: "closed",
    consecutiveFailures: 0,
    failureThreshold: 5,
    openedAt: null,
    retryAt: null,
    lastProbeAt: null,
    lastEvent: null,
    ...patch,
  };
}

function event(patch: Partial<BreakerEventDto> = {}): BreakerEventDto {
  return {
    ts: NOW,
    upstream: "crm",
    from: "closed",
    to: "open",
    reason: "UPSTREAM_ERROR",
    ...patch,
  };
}

describe("format · 时间与倒计时都来自注入的时钟", () => {
  it("日期格式化使用本地时区的 HH:mm / HH:mm:ss", () => {
    expect(formatClock(NOW)).toBe("10:38:12");
    expect(formatMinute(NOW)).toBe("10:38");
    expect(formatFullTime(NOW)).toBe("12-05 10:38:12");
  });

  it("相对时间按档位收口，未来时间不出现负数", () => {
    expect(formatRelative(NOW - 3_000, NOW)).toBe("刚刚");
    expect(formatRelative(NOW - 45_000, NOW)).toBe("45s 前");
    expect(formatRelative(NOW - 60_000, NOW)).toBe("1m 前");
    expect(formatRelative(NOW - 2 * 3_600_000, NOW)).toBe("2h 前");
    expect(formatRelative(NOW - 3 * 86_400_000, NOW)).toBe("3d 前");
    expect(formatRelative(NOW + 10_000, NOW)).toBe("刚刚");
  });

  it("恢复倒计时向上取整，过期归零，非 open 返回 undefined", () => {
    expect(recoverySeconds(NOW + 28_400, NOW)).toBe(29);
    expect(recoverySeconds(NOW - 2_000, NOW)).toBe(0);
    expect(recoverySeconds(null, NOW)).toBeUndefined();
  });
});

describe("format · 状态卡映射", () => {
  it("闭合卡：不显示倒计时/探测，最近一次闭合事件成为 recoveredAt", () => {
    const card = toBreakerCard(
      upstream({
        lastEvent: event({ from: "half-open", to: "closed", reason: "tool_call_ok" }),
      }),
      NOW,
    );

    expect(card).toMatchObject({
      name: "crm",
      state: "closed",
      consecutiveFailures: 0,
      failureThreshold: 5,
      recoveredAt: "10:38",
    });
    expect(card.recoverySeconds).toBeUndefined();
    expect(card.probeAgo).toBeUndefined();
    expect(card.lastEvent).toEqual({
      time: "10:38:12",
      from: "half-open",
      to: "closed",
      reason: "tool_call_ok",
    });
  });

  it("熔断卡：倒计时由 retryAt 与响应时钟算出，25 秒显示 25", () => {
    const card = toBreakerCard(
      upstream({
        state: "open",
        consecutiveFailures: 5,
        openedAt: NOW,
        retryAt: NOW + 25_000,
        lastEvent: event({ from: "closed", to: "open" }),
      }),
      NOW,
    );

    expect(card.state).toBe("open");
    expect(card.recoverySeconds).toBe(25);
    expect(card.probeAgo).toBeUndefined();
    expect(card.recoveredAt).toBeUndefined();
  });

  it("半开卡：探测时间相对服务端时钟显示", () => {
    const card = toBreakerCard(
      upstream({
        state: "half-open",
        consecutiveFailures: 2,
        lastProbeAt: NOW - 60_000,
        lastEvent: event({ from: "open", to: "half-open", reason: "cooldown" }),
      }),
      NOW,
    );

    expect(card.state).toBe("half-open");
    expect(card.probeAgo).toBe("1m 前");
    expect(card.recoverySeconds).toBeUndefined();
  });

  it("已下线的上游带一行说明，不假装它正在参与探测", () => {
    const card = toBreakerCard(upstream({ enabled: false }), NOW);
    expect(card.note).toBe("上游已下线，熔断状态仅供参考");
  });
});

describe("format · 事件行与筛选", () => {
  it("事件行保留迁移原文，徽章使用中文状态", () => {
    const row = toEventRow(event({ reason: "" }), 0);

    expect(row).toMatchObject({
      id: `${NOW}-crm-open-0`,
      time: "10:38:12",
      state: "open",
      stateLabel: "熔断",
      upstream: "crm",
      transition: "closed → open",
      reason: "—",
    });
    expect(stateTagVariant("open")).toBe("danger");
    expect(stateTagVariant("half-open")).toBe("warning");
    expect(stateTagVariant("closed")).toBe("success");
    expect(stateLabel("closed")).toBe("闭合");
  });

  it("分页、区间与摘要文案", () => {
    expect(pageCount(0)).toBe(1);
    expect(pageCount(21)).toBe(2);
    expect(eventsSummary(1_234, "30d")).toBe("30天 · 共 1,234 条熔断事件");
    expect(rangeToFrom("7d", NOW)).toBe(NOW - 7 * 86_400_000);
  });
});
