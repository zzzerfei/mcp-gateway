import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import { ErrorCode, GatewayToolError } from "../common/errors.ts";
import { logger } from "../common/logger.ts";
import type { UpstreamRecord } from "../domain.ts";
import { RegistryRepository } from "../repositories/registry-repository.ts";
import { checkUpstreamUrlResolved, type OutboundPolicy } from "./ssrf.ts";

interface JsonRpcResponse {
  result?: { content?: unknown; isError?: boolean };
  error?: { code: number; message: string };
}

const FAILURE_LIMIT = 5;
const PROBE_INTERVAL_MS = 30_000;

@Injectable()
export class UpstreamManagerService implements OnModuleDestroy {
  private readonly failures = new Map<string, number>();
  private readonly nextProbe = new Map<string, number>();
  private readonly timer: NodeJS.Timeout;

  constructor(private readonly repo: RegistryRepository) {
    this.timer = setInterval(() => void this.probe(), PROBE_INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  private async policy(): Promise<OutboundPolicy> {
    const [mode, allowed, allowPrivate] = await Promise.all([
      this.repo.getSetting("outbound.mode"),
      this.repo.getSetting("outbound.allowedCidrs"),
      this.repo.getSetting("outbound.allowPrivateCidrs"),
    ]);
    return {
      mode: mode === "allowlist" ? "allowlist" : "blocklist",
      allowedCidrs: parseCidrs(allowed),
      allowPrivateCidrs: parseCidrs(allowPrivate),
    };
  }

  // SSRF is checked before connecting, after DNS resolution. Redirects are
  // disabled at fetch level so a 30x cannot bypass the check.
  private async assertSafe(url: string): Promise<void> {
    const result = await checkUpstreamUrlResolved(url, await this.policy());
    if (!result.ok)
      throw new GatewayToolError(ErrorCode.FORBIDDEN, result.reason ?? "出站地址被拒绝");
  }

  private async upstream(name: string): Promise<UpstreamRecord> {
    const record = await this.repo.upstreamByName(name);
    if (!record || !record.enabled) {
      throw new GatewayToolError(ErrorCode.TOOL_NOT_FOUND, "上游不存在或已禁用");
    }
    if (record.transport !== "http" || !record.url) {
      throw new GatewayToolError(ErrorCode.TOOL_NOT_FOUND, "一期只支持 HTTP 上游");
    }
    return record;
  }

  async callTool(
    upstreamName: string,
    originalName: string,
    args: Record<string, unknown>,
    timeoutMs: number,
  ): Promise<{ content?: unknown; isError?: boolean }> {
    const record = await this.upstream(upstreamName);
    await this.assertSafe(record.url!);
    const response = await this.fetchJson(
      record.url!,
      {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: originalName, arguments: args },
      },
      timeoutMs,
    );
    if (response.error) {
      throw new GatewayToolError(ErrorCode.UPSTREAM_ERROR, response.error.message);
    }
    this.clearFailures(upstreamName);
    return response.result ?? {};
  }

  async healthCheck(name: string): Promise<boolean> {
    try {
      const record = await this.upstream(name);
      await this.assertSafe(record.url!);
      await this.fetchJson(record.url!, { jsonrpc: "2.0", id: 1, method: "ping" }, 5000);
      this.clearFailures(name);
      await this.repo.setUpstreamStatus(name, "up", "");
      return true;
    } catch (error) {
      await this.onFailure(name, error);
      return false;
    }
  }

  private async fetchJson(url: string, body: unknown, timeoutMs: number): Promise<JsonRpcResponse> {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new Error(`upstream HTTP ${response.status}`);
    return (await response.json()) as JsonRpcResponse;
  }

  private async onFailure(name: string, error: unknown): Promise<void> {
    const count = (this.failures.get(name) ?? 0) + 1;
    this.failures.set(name, count);
    // Exponential backoff for reconnect attempts: 1s, 2s, 4s ...
    this.nextProbe.set(name, Date.now() + Math.min(60_000, 1000 * 2 ** Math.min(count, 6)));
    await this.repo.setUpstreamStatus(name, "down", String(error));
    if (count >= FAILURE_LIMIT) {
      await this.repo.setUpstreamEnabled(name, false);
      logger.warn("crash loop: upstream auto-disabled", { upstream: name, failures: count });
    }
  }

  private clearFailures(name: string): void {
    this.failures.delete(name);
    this.nextProbe.delete(name);
  }

  private async probe(): Promise<void> {
    const upstreams = await this.repo.listUpstreams();
    for (const upstream of upstreams) {
      if (upstream.lastStatus !== "down") continue;
      if (Date.now() < (this.nextProbe.get(upstream.name) ?? 0)) continue;
      await this.healthCheck(upstream.name);
    }
  }
}

function parseCidrs(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}
