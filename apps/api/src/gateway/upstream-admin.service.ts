import { Inject, Injectable } from "@nestjs/common";
import { encryptJson } from "../auth/crypto.ts";
import { fail, ok, ErrorCode, GatewayToolError, type ServiceResult } from "../common/errors.ts";
import { logger } from "../common/logger.ts";
import { rawErrorMessage, safeMessage } from "../common/safe-message.ts";
import { type AppConfig, CONFIG } from "../config.ts";
import type { UpstreamRecord } from "../domain.ts";
import { ChangeLogService } from "../governance/change-log.service.ts";
import { RegistryRepository } from "../repositories/registry-repository.ts";
import { ToolRegistryService, type ToolDef } from "./registry.service.ts";
import { UpstreamClientService } from "./upstream-client.service.ts";

export const CLEAR_CREDENTIALS_WARNING = "已清除凭据，连接未验证";

export interface RegisterUpstreamInput {
  name: string;
  url: string;
  sensitivity: "normal" | "high";
  /** Omitted = keep stored headers; {} = clear; values = replace. */
  headers?: Record<string, string>;
}

export interface TestUpstreamInput {
  name?: string;
  url: string;
  headers?: Record<string, string>;
}

export interface RegisterUpstreamResult {
  name: string;
  tools: number;
  warning?: string;
}

export interface TestUpstreamResult {
  ok: true;
  tools: number;
  latencyMs: number;
}

/**
 * Registration / edit / test semantics for upstreams. Routes only map the
 * returned ServiceResult to status codes; the credential lifecycle (keep /
 * replace / clear), the origin guard and the health writes all live here.
 */
@Injectable()
export class UpstreamAdminService {
  constructor(
    private readonly repo: RegistryRepository,
    private readonly client: UpstreamClientService,
    private readonly registry: ToolRegistryService,
    private readonly changes: ChangeLogService,
    @Inject(CONFIG) private readonly config: AppConfig,
  ) {}

  list(): Promise<UpstreamRecord[]> {
    return this.repo.listUpstreams();
  }

  async register(
    input: RegisterUpstreamInput,
    actor: string,
  ): Promise<ServiceResult<RegisterUpstreamResult>> {
    const existing = await this.repo.upstreamByName(input.name);

    let headers: Record<string, string>;
    let keepStored = false;
    if (input.headers === undefined) {
      if (existing?.hasHeaders) {
        if (originChanged(existing.url, input.url)) {
          return fail("invalid", "origin 已变化，请重填或清除凭据");
        }
        keepStored = true;
        try {
          headers = await this.client.storedHeaders(input.name);
        } catch (error) {
          logger.error("stored upstream headers could not be decrypted", {
            upstream: input.name,
            error: rawErrorMessage(error),
          });
          return fail("unavailable");
        }
      } else {
        headers = {};
      }
    } else {
      headers = input.headers;
    }

    const clearing = input.headers !== undefined && Object.keys(input.headers).length === 0;
    let tools: ToolDef[];
    try {
      tools = await this.client.listTools(input.url, headers);
    } catch (error) {
      logger.error("upstream registration probe failed", {
        upstream: input.name,
        url: input.url,
        error: rawErrorMessage(error),
      });
      // Clearing is the one operation that must succeed even when the upstream
      // then rejects us: a leaked token has to be removable.
      if (clearing) {
        return ok(await this.saveWithoutVerification(input, existing, error, actor));
      }
      return probeFailure(error);
    }

    const headersEnc = this.headersToStore(input, existing, keepStored);
    await this.repo.upsertUpstream(input.name, input.url, input.sensitivity, headersEnc);
    await this.client.closeUpstream(input.name);
    await this.registry.refreshUpstream(input.name, tools, input.sensitivity);
    await this.repo.setUpstreamStatus(input.name, "up", "", Date.now());
    const hasHeadersAfter =
      input.headers === undefined
        ? (existing?.hasHeaders ?? false)
        : Object.keys(input.headers).length > 0;
    await this.recordChange(input.name, actor, existing, hasHeadersAfter);

    return ok({ name: input.name, tools: tools.length });
  }

  async disable(name: string, actor: string): Promise<{ ok: boolean }> {
    const existing = await this.repo.upstreamByName(name);
    if (!existing) return { ok: false };
    await this.repo.setUpstreamEnabled(name, false);
    await this.registry.removeUpstream(name);
    await this.client.closeUpstream(name);
    await this.changes.record({
      ts: Date.now(),
      actor,
      actorIp: "",
      targetType: "upstream",
      targetId: name,
      action: "disable",
      before: existing,
      after: { ...existing, enabled: false },
      diffSummary: `disable ${name}`,
    });
    return { ok: true };
  }

  async testConnection(input: TestUpstreamInput): Promise<ServiceResult<TestUpstreamResult>> {
    const existing = input.name ? await this.repo.upstreamByName(input.name) : null;

    let headers: Record<string, string> = input.headers ?? {};
    if (input.headers === undefined && existing && (await this.repo.headersEncFor(existing.name))) {
      if (originChanged(existing.url, input.url)) {
        return fail("invalid", "origin 已变化，请重填或清除凭据");
      }
      try {
        headers = await this.client.storedHeaders(existing.name);
      } catch (error) {
        logger.error("stored upstream headers could not be decrypted", {
          upstream: existing.name,
          error: rawErrorMessage(error),
        });
        return fail("unavailable");
      }
    }

    // Health only follows a test that targets the exact stored upstream.
    // Same origin is enough to reuse credentials, not to rewrite the row.
    const targetsStoredRow = existing !== null && existing.url === input.url;
    const startedAt = Date.now();
    try {
      const tools = await this.client.listTools(input.url, headers);
      const latencyMs = Date.now() - startedAt;
      if (targetsStoredRow) {
        await this.repo.setUpstreamStatus(existing.name, "up", "", Date.now());
      }
      return ok({ ok: true, tools: tools.length, latencyMs });
    } catch (error) {
      logger.error("upstream test connection failed", {
        upstream: input.name ?? "",
        url: input.url,
        error: rawErrorMessage(error),
      });
      if (targetsStoredRow) {
        await this.repo.setUpstreamStatus(existing.name, "down", safeMessage(error), Date.now());
      }
      return probeFailure(error);
    }
  }

  private headersToStore(
    input: RegisterUpstreamInput,
    existing: UpstreamRecord | null,
    keepStored: boolean,
  ): string | null | undefined {
    if (input.headers === undefined) {
      if (keepStored) return undefined;
      return existing?.hasHeaders ? undefined : null;
    }
    if (Object.keys(input.headers).length === 0) return null;
    return encryptJson(this.config.encryptionSecret, input.headers);
  }

  private async saveWithoutVerification(
    input: RegisterUpstreamInput,
    existing: UpstreamRecord | null,
    error: unknown,
    actor: string,
  ): Promise<RegisterUpstreamResult> {
    await this.repo.upsertUpstream(input.name, input.url, input.sensitivity, null);
    await this.repo.setUpstreamStatus(input.name, "down", safeMessage(error), Date.now());
    await this.client.closeUpstream(input.name);
    // The old tool snapshot stays readable so the operator can still see what
    // the upstream used to expose after the credentials were removed.
    const tools = await this.repo.countSnapshotsFor(input.name);
    await this.recordChange(input.name, actor, existing, false);
    return { name: input.name, tools, warning: CLEAR_CREDENTIALS_WARNING };
  }

  private recordChange(
    name: string,
    actor: string,
    existing: UpstreamRecord | null,
    hasHeadersAfter: boolean,
  ): Promise<number> {
    // Deliberately only hasHeaders: change_log is readable by more roles than
    // the encrypted column, and header values must never leak through it.
    return this.changes.record({
      ts: Date.now(),
      actor,
      actorIp: "",
      targetType: "upstream",
      targetId: name,
      action: existing ? "update" : "create",
      before: existing ? { hasHeaders: existing.hasHeaders } : null,
      after: { hasHeaders: hasHeadersAfter },
      diffSummary: existing ? `update ${name}` : `register ${name}`,
    });
  }
}

function originChanged(oldUrl: string | null, newUrl: string): boolean {
  if (!oldUrl) return false;
  try {
    return new URL(oldUrl).origin !== new URL(newUrl).origin;
  } catch {
    // An unparsable stored URL cannot be proven safe to keep credentials for.
    return true;
  }
}

function probeFailure(error: unknown): ServiceResult<never> {
  if (error instanceof GatewayToolError && error.code === ErrorCode.FORBIDDEN) {
    return fail("forbidden", error.safeMessage);
  }
  return fail("unavailable");
}
