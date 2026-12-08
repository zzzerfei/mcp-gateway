import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import { ErrorCode, GatewayToolError } from "../common/errors.ts";
import { logger } from "../common/logger.ts";
import { rawErrorMessage, safeMessage } from "../common/safe-message.ts";
import type { UpstreamRecord } from "../domain.ts";
import { RegistryRepository } from "../repositories/registry-repository.ts";
import { UpstreamClientService, isMethodNotFound } from "./upstream-client.service.ts";

const FAILURE_LIMIT = 5;
const TICK_MS = 30_000;
/** unknown / down are probed on the tick; healthy upstreams only every 5 min. */
const DOWN_PROBE_INTERVAL_MS = 30_000;
const UP_PROBE_INTERVAL_MS = 300_000;
const MAX_BACKOFF_MS = 60_000;

@Injectable()
export class UpstreamManagerService implements OnModuleDestroy {
  private readonly failures = new Map<string, number>();
  private readonly nextProbe = new Map<string, number>();
  private readonly timer: NodeJS.Timeout;
  /** One probe cycle at a time: a slow upstream must not stack intervals. */
  private probing = false;

  constructor(
    private readonly repo: RegistryRepository,
    private readonly client: UpstreamClientService,
  ) {
    this.timer = setInterval(() => void this.probeDue(), TICK_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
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
    const result = await this.client.callTool(record, originalName, args, timeoutMs);
    // A working call proves the connection, but tool traffic never rewrites
    // the health axis: breaker + audit own the call result (AC-15).
    this.clearFailures(upstreamName);
    return result;
  }

  /**
   * One probe cycle. Public (and clock-injected) so service tests can drive the
   * schedule without waiting on the 30s timer.
   */
  async probeDue(now = Date.now()): Promise<void> {
    if (this.probing) return;
    this.probing = true;
    try {
      const upstreams = await this.repo.listUpstreams();
      for (const upstream of upstreams) {
        if (!this.isDue(upstream, now)) continue;
        await this.probeOne(upstream, now);
      }
    } finally {
      this.probing = false;
    }
  }

  private isDue(upstream: UpstreamRecord, now: number): boolean {
    if (!upstream.enabled) return false;
    if (upstream.transport !== "http" || !upstream.url) return false;
    const interval = upstream.lastStatus === "up" ? UP_PROBE_INTERVAL_MS : DOWN_PROBE_INTERVAL_MS;
    const scheduleDue = upstream.lastCheckedAt === null || now - upstream.lastCheckedAt >= interval;
    if (!scheduleDue) return false;
    // Failure backoff wins over the normal cadence.
    return now >= (this.nextProbe.get(upstream.name) ?? 0);
  }

  private async probeOne(upstream: UpstreamRecord, now: number): Promise<void> {
    try {
      await this.pingOrList(upstream);
      this.clearFailures(upstream.name);
      await this.repo.setUpstreamStatus(upstream.name, "up", "", now);
    } catch (error) {
      logger.warn("upstream probe failed", {
        upstream: upstream.name,
        error: rawErrorMessage(error),
      });
      await this.onFailure(upstream.name, error, now);
    }
  }

  /**
   * `ping` is the cheapest liveness signal; older MCP servers may not implement
   * it, so a method-not-found falls back to listing tools. Any other error is a
   * real failure.
   */
  private async pingOrList(upstream: UpstreamRecord): Promise<void> {
    try {
      await this.client.ping(upstream);
    } catch (error) {
      if (!isMethodNotFound(error)) throw error;
      await this.client.listToolsFor(upstream);
    }
  }

  private async onFailure(name: string, error: unknown, now: number): Promise<void> {
    const count = (this.failures.get(name) ?? 0) + 1;
    this.failures.set(name, count);
    // Exponential backoff for reconnect attempts: 1s, 2s, 4s ...
    this.nextProbe.set(name, now + Math.min(MAX_BACKOFF_MS, 1000 * 2 ** Math.min(count, 6)));
    await this.repo.setUpstreamStatus(name, "down", safeMessage(error), now);
    if (count >= FAILURE_LIMIT) {
      await this.repo.setUpstreamEnabled(name, false);
      logger.warn("crash loop: upstream auto-disabled", { upstream: name, failures: count });
    }
  }

  private clearFailures(name: string): void {
    this.failures.delete(name);
    this.nextProbe.delete(name);
  }
}
