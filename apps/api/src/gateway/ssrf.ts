import { promises as dns } from "node:dns";
import { isIP } from "node:net";

// Upstream URLs are supplied by administrators, so this is an open probe into
// the internal network unless every outbound address is checked. Two modes:
// blocklist (public allowed by default) and allowlist (explicit CIDRs only).
export type OutboundMode = "blocklist" | "allowlist";

export interface OutboundPolicy {
  mode: OutboundMode;
  allowedCidrs: string[];
  allowPrivateCidrs: string[];
}

export interface SsrfCheckResult {
  ok: boolean;
  reason?: string;
  hostname: string;
  resolvedIp?: string;
}

function ipToLong(ip: string): number {
  return ip.split(".").reduce((acc, oct) => (acc << 8) + Number(oct), 0) >>> 0;
}

function inCidr(ip: string, cidr: string): boolean {
  if (!cidr.includes("/")) return ip === cidr;
  const [base, bitsStr] = cidr.split("/");
  const bits = Number(bitsStr);
  if (isIP(base) !== 4 || isIP(ip) !== 4) return false;
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (ipToLong(ip) & mask) === (ipToLong(base) & mask);
}

// Cloud metadata endpoints are denied unconditionally, in both modes.
const ALWAYS_DENY = ["169.254.0.0/16", "100.100.100.200/32", "168.63.129.16/32"];

const BLOCKED_V4 = [
  "0.0.0.0/8",
  "10.0.0.0/8",
  "100.64.0.0/10",
  "127.0.0.0/8",
  "169.254.0.0/16",
  "172.16.0.0/12",
  "192.0.0.0/24",
  "192.168.0.0/16",
  "198.18.0.0/15",
  "224.0.0.0/4",
  "240.0.0.0/4",
];

function isBlockedIpv4(ip: string): boolean {
  return BLOCKED_V4.some((cidr) => inCidr(ip, cidr));
}

function isBlockedIpv6(ip: string): boolean {
  const value = ip.toLowerCase();
  if (value === "::" || value === "::1") return true;
  if (value.startsWith("::ffff:")) {
    const mapped = value.slice("::ffff:".length);
    return isIP(mapped) === 4 ? isBlockedIpv4(mapped) : true;
  }
  const first = value.split(":")[0];
  if (/^fe[89ab]/.test(first)) return true; // fe80::/10
  if (/^f[cd]/.test(first)) return true; // fc00::/7
  return false;
}

export function isBlockedIp(ip: string): boolean {
  const family = isIP(ip);
  if (family === 4) return isBlockedIpv4(ip);
  if (family === 6) return isBlockedIpv6(ip);
  return true;
}

export function checkUpstreamUrl(
  rawUrl: string,
  policy: OutboundPolicy,
  resolvedIp?: string,
): SsrfCheckResult {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return { ok: false, reason: "URL 格式非法", hostname: "" };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return { ok: false, reason: `协议不允许：${url.protocol}`, hostname: url.hostname };
  }
  const host = url.hostname;
  const ipToCheck = resolvedIp ?? (isIP(host) ? host : undefined);

  if (ipToCheck) {
    for (const deny of ALWAYS_DENY) {
      if (inCidr(ipToCheck, deny) || ipToCheck === deny.split("/")[0]) {
        return { ok: false, reason: `拒绝访问云元数据/受限网段：${deny}`, hostname: host };
      }
    }
  }

  if (policy.mode === "allowlist") {
    if (policy.allowedCidrs.length === 0) {
      return {
        ok: false,
        reason: "allowlist 模式下未配置允许网段，默认拒绝所有上游",
        hostname: host,
      };
    }
    if (!ipToCheck) return { ok: true, hostname: host }; // deferred to the resolved check
    if (isIP(ipToCheck) === 6) {
      return { ok: false, reason: "allowlist 模式仅支持 IPv4 网段", hostname: host };
    }
    for (const cidr of policy.allowedCidrs) {
      if (inCidr(ipToCheck, cidr)) return { ok: true, hostname: host };
    }
    return { ok: false, reason: `主机 ${ipToCheck} 不在出站白名单内`, hostname: host };
  }

  if (!ipToCheck) return { ok: true, hostname: host };
  if (!isBlockedIp(ipToCheck)) return { ok: true, hostname: host };
  if (isIP(ipToCheck) === 4 && policy.allowPrivateCidrs.some((cidr) => inCidr(ipToCheck, cidr))) {
    return { ok: true, hostname: host };
  }
  return { ok: false, reason: `拒绝访问内网/受限地址：${ipToCheck}`, hostname: host };
}

// A hostname that passes the cheap check still needs a post-DNS check: the
// name may resolve into a private network (DNS rebinding).
export async function checkUpstreamUrlResolved(
  rawUrl: string,
  policy: OutboundPolicy,
): Promise<SsrfCheckResult> {
  let host: string;
  try {
    host = new URL(rawUrl).hostname;
  } catch {
    return { ok: false, reason: "URL 格式非法", hostname: "" };
  }
  if (isIP(host)) return checkUpstreamUrl(rawUrl, policy);
  const base = checkUpstreamUrl(rawUrl, policy);
  if (!base.ok) return base;

  const [v4, v6] = await Promise.all([
    dns.resolve4(host).catch(() => [] as string[]),
    dns.resolve6(host).catch(() => [] as string[]),
  ]);
  if (v4.length === 0 && v6.length === 0) {
    return { ok: false, reason: `域名 ${host} 解析不到 IP 地址`, hostname: host };
  }
  for (const ip of [...v4, ...v6]) {
    const result = checkUpstreamUrl(rawUrl, policy, ip);
    if (!result.ok) return result;
  }
  return { ok: true, hostname: host, resolvedIp: v4[0] ?? v6[0] };
}
