import { describe, expect, it } from "vitest";
import { checkUpstreamUrl, isBlockedIp, type OutboundPolicy } from "./ssrf.ts";

const blocklist: OutboundPolicy = { mode: "blocklist", allowedCidrs: [], allowPrivateCidrs: [] };

describe("SSRF · 出站地址判定", () => {
  it("回环 / 私网 / 链路本地 / 云元数据 / IPv6 受限地址都被判定为受限", () => {
    for (const ip of [
      "127.0.0.1",
      "10.0.0.7",
      "192.168.1.9",
      "169.254.169.254",
      "::1",
      "::ffff:127.0.0.1",
    ]) {
      expect(isBlockedIp(ip), ip).toBe(true);
    }
    expect(isBlockedIp("1.1.1.1")).toBe(false);
  });

  it("blocklist 模式默认放行公网、拒绝写死的内网 IP URL", () => {
    expect(checkUpstreamUrl("https://1.1.1.1/mcp", blocklist).ok).toBe(true);
    const privateUrl = checkUpstreamUrl("http://127.0.0.1:8080/mcp", blocklist);
    expect(privateUrl.ok).toBe(false);
    expect(privateUrl.reason).toMatch(/内网|受限/);
  });

  it("云元数据地址在任何配置下都拒绝，即使私网被显式放开", () => {
    const policy: OutboundPolicy = {
      mode: "blocklist",
      allowedCidrs: [],
      allowPrivateCidrs: ["169.254.0.0/16"],
    };
    expect(checkUpstreamUrl("http://169.254.169.254/latest/meta-data", policy).ok).toBe(false);
  });

  it("域名解析到私网时按解析后的 IP 拒绝（防 DNS rebinding）", () => {
    expect(checkUpstreamUrl("http://evil.example/mcp", blocklist).ok).toBe(true);
    expect(checkUpstreamUrl("http://evil.example/mcp", blocklist, "10.0.0.5").ok).toBe(false);
  });

  it("allowlist 模式：未配置网段默认拒绝，命中网段才放行", () => {
    const empty: OutboundPolicy = { mode: "allowlist", allowedCidrs: [], allowPrivateCidrs: [] };
    expect(checkUpstreamUrl("https://1.1.1.1/mcp", empty).ok).toBe(false);
    const allowed: OutboundPolicy = {
      mode: "allowlist",
      allowedCidrs: ["203.0.113.0/24"],
      allowPrivateCidrs: [],
    };
    expect(checkUpstreamUrl("https://api.example/mcp", allowed, "203.0.113.9").ok).toBe(true);
    expect(checkUpstreamUrl("https://api.example/mcp", allowed, "1.1.1.1").ok).toBe(false);
  });

  it("只接受 http/https 协议", () => {
    expect(checkUpstreamUrl("file:///etc/passwd", blocklist).ok).toBe(false);
    expect(checkUpstreamUrl("gopher://127.0.0.1", blocklist).ok).toBe(false);
  });
});
