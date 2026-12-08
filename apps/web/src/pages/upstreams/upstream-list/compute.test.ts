import { describe, expect, it } from "vitest";
import type { UpstreamDto } from "../../../api/types.ts";
import {
  compositeUpstreamStatus,
  summarizeUpstreams,
  toolCountsByUpstream,
  upstreamStatusView,
} from "./compute.ts";

function upstream(overrides: Partial<UpstreamDto>): UpstreamDto {
  return {
    id: 1,
    name: "crm",
    displayName: "crm",
    transport: "http",
    url: "http://127.0.0.1:8788/mcp",
    enabled: true,
    sensitivity: "normal",
    timeoutMs: 20_000,
    concurrency: 20,
    lastStatus: "up",
    lastError: "",
    lastCheckedAt: null,
    hasHeaders: false,
    ...overrides,
  };
}

describe("compositeUpstreamStatus · AC-12 优先级", () => {
  it("五种输入组合各自映射到独立状态", () => {
    expect(compositeUpstreamStatus({ enabled: true, lastStatus: "up", breaker: "closed" })).toBe(
      "healthy",
    );
    expect(
      compositeUpstreamStatus({ enabled: true, lastStatus: "unknown", breaker: "closed" }),
    ).toBe("unknown");
    expect(compositeUpstreamStatus({ enabled: true, lastStatus: "down", breaker: "closed" })).toBe(
      "degraded",
    );
    expect(compositeUpstreamStatus({ enabled: true, lastStatus: "up", breaker: "half-open" })).toBe(
      "degraded",
    );
    expect(compositeUpstreamStatus({ enabled: true, lastStatus: "up", breaker: "open" })).toBe(
      "breaker",
    );
    expect(compositeUpstreamStatus({ enabled: false, lastStatus: "up", breaker: "open" })).toBe(
      "offline",
    );
  });

  it("已下线优先于熔断：禁用上游不再算运行态故障", () => {
    expect(compositeUpstreamStatus({ enabled: false, lastStatus: "down", breaker: "open" })).toBe(
      "offline",
    );
  });

  it("熔断优先于降级：open 不会因为 lastStatus=down 而显示成降级", () => {
    expect(compositeUpstreamStatus({ enabled: true, lastStatus: "down", breaker: "open" })).toBe(
      "breaker",
    );
  });

  it("breaker 不可用时只看探测轴（列表降级展示不阻塞）", () => {
    expect(compositeUpstreamStatus({ enabled: true, lastStatus: "up" })).toBe("healthy");
    expect(compositeUpstreamStatus({ enabled: true, lastStatus: "down" })).toBe("degraded");
  });
});

describe("upstreamStatusView", () => {
  it("enabled + up → 健康；down → 降级；disabled → 已下线", () => {
    expect(upstreamStatusView(upstream({}))).toEqual({ status: "healthy" });
    expect(upstreamStatusView(upstream({ lastStatus: "down" }))).toEqual({ status: "degraded" });
    expect(upstreamStatusView(upstream({ enabled: false, lastStatus: "down" }))).toEqual({
      status: "offline",
    });
  });

  it("未知探测状态是独立的 unknown，不再借用已下线的灰点", () => {
    expect(upstreamStatusView(upstream({ lastStatus: "unknown" }))).toEqual({
      status: "unknown",
    });
  });

  it("传入 breaker 时把运行态并入复合状态", () => {
    expect(upstreamStatusView(upstream({}), "open")).toEqual({ status: "breaker" });
    expect(upstreamStatusView(upstream({ enabled: false }), "open")).toEqual({
      status: "offline",
    });
  });
});

describe("summarizeUpstreams / toolCountsByUpstream", () => {
  it("按状态计数，未探测单独计数，已下线优先于历史失败", () => {
    expect(
      summarizeUpstreams([
        upstream({}),
        upstream({ lastStatus: "down" }),
        upstream({ enabled: false }),
        upstream({ lastStatus: "unknown" }),
      ]),
    ).toEqual({ healthy: 1, degraded: 1, breaker: 0, offline: 1, unknown: 1 });
  });

  it("按命名空间统计工具数，非命名空间工具被忽略", () => {
    const counts = toolCountsByUpstream([
      { name: "crm__customer.get", description: "", inputSchema: {} },
      { name: "crm__customer.list", description: "", inputSchema: {} },
      { name: "wiki__search", description: "", inputSchema: {} },
      { name: "plain", description: "", inputSchema: {} },
    ]);
    expect(counts.get("crm")).toBe(2);
    expect(counts.get("wiki")).toBe(1);
    expect(counts.size).toBe(2);
  });
});
