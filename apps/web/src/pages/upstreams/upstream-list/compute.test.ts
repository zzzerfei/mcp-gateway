import { describe, expect, it } from "vitest";
import type { UpstreamDto } from "../../../api/types.ts";
import { summarizeUpstreams, toolCountsByUpstream, upstreamStatusView } from "./compute.ts";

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
    ...overrides,
  };
}

describe("upstreamStatusView", () => {
  it("enabled + up → 健康；down → 降级；disabled → 已下线", () => {
    expect(upstreamStatusView(upstream({}))).toEqual({ status: "healthy" });
    expect(upstreamStatusView(upstream({ lastStatus: "down" }))).toEqual({ status: "degraded" });
    expect(upstreamStatusView(upstream({ enabled: false, lastStatus: "down" }))).toEqual({
      status: "offline",
    });
  });

  it("未知探测状态不伪装成健康数据，明确标注未探测", () => {
    expect(upstreamStatusView(upstream({ lastStatus: "unknown" }))).toEqual({
      status: "offline",
      label: "未探测",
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
    ).toEqual({ healthy: 1, degraded: 1, offline: 1, unknown: 1 });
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
