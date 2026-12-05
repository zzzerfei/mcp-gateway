import { Injectable } from "@nestjs/common";
import { fail, ok, type ServiceResult } from "../common/errors.ts";
import { RbacService } from "../auth/rbac.service.ts";
import { RegistryRepository } from "../repositories/registry-repository.ts";
import { ChangeLogService } from "./change-log.service.ts";

// Only reviewed keys are writable through the API. Without a whitelist an
// admin typo could create a setting no code reads, or worse shadow a real one.
const WHITELIST = new Set([
  "rbac.mode",
  "outbound.mode",
  "outbound.allowedCidrs",
  "outbound.allowPrivateCidrs",
  "audit.batchSize",
  "gateway.timeoutMs",
]);

@Injectable()
export class SettingsService {
  constructor(
    private readonly repo: RegistryRepository,
    private readonly rbac: RbacService,
    private readonly changes: ChangeLogService,
  ) {}

  async list(): Promise<Record<string, string>> {
    const out: Record<string, string> = {};
    for (const key of WHITELIST) {
      const value = await this.repo.getSetting(key);
      if (value !== null) out[key] = value;
    }
    return out;
  }

  async set(
    key: string,
    value: string,
    actor: string,
    actorIp: string,
  ): Promise<ServiceResult<boolean>> {
    if (!WHITELIST.has(key)) return fail("invalid");
    if (!validValue(key, value)) return fail("invalid");
    const before = await this.repo.getSetting(key);
    await this.repo.setSetting(key, value, actor);
    // Hot effect: rbac mode applies without a restart; outbound settings are
    // read from the repository on every upstream call.
    if (key === "rbac.mode") this.rbac.setMode(value === "observe" ? "observe" : "enforce");
    await this.changes.record({
      ts: Date.now(),
      actor,
      actorIp,
      targetType: "settings",
      targetId: key,
      action: "update",
      before: before ?? null,
      after: value,
      diffSummary: `${key}: ${before ?? "(unset)"} -> ${value}`,
    });
    return ok(true);
  }
}

function validValue(key: string, value: string): boolean {
  if (key === "rbac.mode") return value === "enforce" || value === "observe";
  if (key === "outbound.mode") return value === "blocklist" || value === "allowlist";
  if (key.endsWith("Cidrs")) {
    try {
      const parsed: unknown = JSON.parse(value);
      return Array.isArray(parsed) && parsed.every((item) => typeof item === "string");
    } catch {
      return false;
    }
  }
  return Number.isFinite(Number(value)) && Number(value) > 0;
}
