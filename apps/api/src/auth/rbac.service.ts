import { Injectable } from "@nestjs/common";
import type { Rule } from "../domain.ts";
import { RegistryRepository } from "../repositories/registry-repository.ts";
import { computeAllowedSet, firstMatch } from "./rbac-core.ts";

interface CacheEntry {
  allowed: Set<string>;
  registryVersion: number;
  rulesVersion: number;
  expireAt: number;
}

const TTL_MS = 60_000;

@Injectable()
export class RbacService {
  private readonly reCache = new Map<string, RegExp>();
  private readonly allowedCache = new Map<string, CacheEntry>();
  private readonly roleRulesCache = new Map<string, { rules: Rule[]; version: number }>();
  private rulesVersion = 0;
  private mode: "enforce" | "observe" = "enforce";

  constructor(private readonly repo: RegistryRepository) {}

  setMode(mode: "enforce" | "observe"): void {
    if (mode === "enforce" || mode === "observe") this.mode = mode;
  }

  getMode(): "enforce" | "observe" {
    return this.mode;
  }

  bumpRulesVersion(): void {
    this.rulesVersion++;
    this.allowedCache.clear();
  }

  async loadRules(role: string): Promise<Rule[]> {
    const rules = await this.repo.rulesForRole(role);
    this.roleRulesCache.set(role, { rules, version: this.rulesVersion });
    // A tools/call that arrives before the first tools/list caches a
    // default-deny set for the role. Loading the rules must drop that entry,
    // or the role stays denied until the 60s TTL expires even though its rules
    // now exist.
    this.allowedCache.delete(role);
    return rules;
  }

  async loadAllRules(): Promise<void> {
    const all = await this.repo.allRules();
    this.roleRulesCache.clear();
    this.allowedCache.clear();
    for (const [role, rules] of all) {
      this.roleRulesCache.set(role, { rules, version: this.rulesVersion });
    }
  }

  private rulesForRole(role: string): Rule[] {
    const cached = this.roleRulesCache.get(role);
    // Deliberately default-deny when rules were never loaded or were invalidated.
    return cached?.version === this.rulesVersion ? cached.rules : [];
  }

  buildAllowedSet(role: string, allToolNames: string[], registryVersion: number): Set<string> {
    const now = Date.now();
    const cached = this.allowedCache.get(role);
    if (
      cached &&
      cached.registryVersion === registryVersion &&
      cached.rulesVersion === this.rulesVersion &&
      cached.expireAt > now
    ) {
      return cached.allowed;
    }
    const allowed = computeAllowedSet(this.rulesForRole(role), allToolNames, this.reCache);
    this.allowedCache.set(role, {
      allowed,
      registryVersion,
      rulesVersion: this.rulesVersion,
      expireAt: now + TTL_MS,
    });
    return allowed;
  }

  canCall(
    role: string,
    toolName: string,
    allToolNames: string[],
    registryVersion: number,
  ): boolean {
    return this.buildAllowedSet(role, allToolNames, registryVersion).has(toolName);
  }

  /** Dry-run preview: a fresh regex cache means not even compilation state leaks. */
  computeWithRules(rules: readonly Rule[], allToolNames: readonly string[]): Set<string> {
    return computeAllowedSet(rules, allToolNames, new Map());
  }

  /** Exposed for the governance chain's shadow-mode auditing. */
  wouldForbid(role: string, toolName: string): boolean {
    return firstMatch(this.rulesForRole(role), toolName, this.reCache)?.effect !== "allow";
  }
}
