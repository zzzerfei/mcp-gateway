import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import { ErrorCode, GatewayToolError } from "../common/errors.ts";
import { logger } from "../common/logger.ts";
import type { UpstreamRecord } from "../domain.ts";
import { RegistryRepository } from "../repositories/registry-repository.ts";
import { UpstreamClientService } from "./upstream-client.service.ts";

const FAILURE_LIMIT = 5;
const PROBE_INTERVAL_MS = 30_000;

@Injectable()
export class UpstreamManagerService implements OnModuleDestroy {
  private readonly failures = new Map<string, number>();
  private readonly nextProbe = new Map<string, number>();
  private readonly timer: NodeJS.Timeout;

  constructor(
    private readonly repo: RegistryRepository,
    private readonly client: UpstreamClientService,
  ) {
    this.timer = setInterval(() => void this.probe(), PROBE_INTERVAL_MS);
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
    this.clearFailures(upstreamName);
    return result;
  }

  async healthCheck(name: string): Promise<boolean> {
    try {
      const record = await this.upstream(name);
      await this.client.ping(record);
      this.clearFailures(name);
      await this.repo.setUpstreamStatus(name, "up", "");
      return true;
    } catch (error) {
      await this.onFailure(name, error);
      return false;
    }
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
