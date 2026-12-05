import { Inject, Injectable } from "@nestjs/common";
import { fail, ok, type ServiceResult } from "../common/errors.ts";
import type { ChangeRecord, Rule } from "../domain.ts";
import { RbacService } from "../auth/rbac.service.ts";
import { ToolRegistryService } from "../gateway/registry.service.ts";
import { AuditRepository } from "../repositories/audit-repository.ts";
import { IdentityRepository } from "../repositories/identity-repository.ts";
import { RegistryRepository } from "../repositories/registry-repository.ts";
import { normalizeSort, type RuleInput } from "../auth/rbac-core.ts";
import { ChangeLogService } from "./change-log.service.ts";
import type { GovernanceState } from "./state.ts";
import { GOVERNANCE_STATE } from "./tokens.ts";

export interface PermissionPreview {
  role: string;
  currentCount: number;
  nextCount: number;
  gained: string[];
  lost: string[];
  affectedKeyCount: number;
  lostCalls7d: number;
  gainedCalls7d: number;
  totalImpact7d: number;
}

const LIST_CHANGED = { jsonrpc: "2.0", method: "notifications/tools/list_changed" };

@Injectable()
export class PermissionService {
  constructor(
    private readonly repo: RegistryRepository,
    private readonly registry: ToolRegistryService,
    private readonly rbac: RbacService,
    private readonly changes: ChangeLogService,
    private readonly audit: AuditRepository,
    private readonly identities: IdentityRepository,
    @Inject(GOVERNANCE_STATE) private readonly state: GovernanceState,
  ) {}

  async matrix(upstream?: string) {
    const roles = await this.repo.listRoles();
    let tools = this.registry.allToolNames();
    if (upstream) tools = tools.filter((name) => name.startsWith(`${upstream}__`));
    const columns = tools.map((fullName) => ({
      fullName,
      upstream: fullName.split("__")[0],
      enabled: this.registry.get(fullName)?.enabled ?? true,
    }));
    const rows = [];
    for (const role of roles) {
      await this.rbac.loadRules(role.name);
      const allowed = this.rbac.buildAllowedSet(role.name, tools, this.registry.currentVersion);
      rows.push({
        role: role.name,
        allowedCount: allowed.size,
        cells: Object.fromEntries(tools.map((name) => [name, allowed.has(name)])),
      });
    }
    return { columns, rows, registryVersion: this.registry.currentVersion };
  }

  /** Preview shares computeWithRules with the live decision — no second filter. */
  async preview(role: string, input: RuleInput[]): Promise<PermissionPreview> {
    await this.rbac.loadRules(role);
    const allTools = this.registry.allToolNames();
    const current = this.rbac.buildAllowedSet(role, allTools, this.registry.currentVersion);
    const next = this.rbac.computeWithRules(normalizeSort(input), allTools);
    const gained = [...next].filter((name) => !current.has(name));
    const lost = [...current].filter((name) => !next.has(name));
    const affected = new Set([...gained, ...lost]);
    const since = Date.now() - 7 * 86_400_000;
    const samples = await this.audit.toolCallsSince(since);
    const hits = new Map<string, number>();
    for (const sample of samples) {
      if (sample.event !== "tool_call" || sample.tool === null || !affected.has(sample.tool))
        continue;
      hits.set(sample.tool, (hits.get(sample.tool) ?? 0) + 1);
    }
    const lostCalls7d = lost.reduce((sum, name) => sum + (hits.get(name) ?? 0), 0);
    const gainedCalls7d = gained.reduce((sum, name) => sum + (hits.get(name) ?? 0), 0);
    const affectedKeyCount = await this.identities.countActiveKeysByToolRole(role);
    return {
      role,
      currentCount: current.size,
      nextCount: next.size,
      gained,
      lost,
      affectedKeyCount,
      lostCalls7d,
      gainedCalls7d,
      totalImpact7d: lostCalls7d + gainedCalls7d,
    };
  }

  async saveRules(
    role: string,
    input: RuleInput[],
    dryRun: boolean,
    actor: string,
    actorIp: string,
  ): Promise<ServiceResult<{ preview: PermissionPreview; dryRun?: boolean }>> {
    const roles = await this.repo.listRoles();
    if (!roles.some((item) => item.name === role)) return fail("not_found");
    const preview = await this.preview(role, input);
    if (dryRun) return ok({ preview, dryRun: true });

    const before = await this.repo.roleRulesWithMeta(role);
    const normalized = this.normalizeWithMemo(input);
    await this.repo.saveRules(role, normalized);
    this.rbac.bumpRulesVersion();
    await this.rbac.loadRules(role);
    await this.changes.record(
      this.changeRecord(actor, actorIp, role, "update", before, normalized, preview),
    );
    this.notifyListChanged();
    return ok({ preview });
  }

  async rollback(
    role: string,
    changeId: number,
    actor: string,
    actorIp: string,
  ): Promise<ServiceResult<{ preview: PermissionPreview }>> {
    const change = await this.changes.getById(changeId);
    if (!change || change.targetType !== "role_rules" || change.targetId !== role)
      return fail("not_found");
    if (change.action !== "update" && change.action !== "rollback") return fail("invalid");
    if (!Array.isArray(change.before)) return fail("invalid");
    const snapshot = (
      change.before as Array<{ effect?: string; pattern?: string; memo?: string }>
    ).filter(
      (rule) =>
        (rule.effect === "allow" || rule.effect === "deny") && typeof rule.pattern === "string",
    );
    const normalized = this.normalizeWithMemo(
      snapshot.map((rule) => ({
        effect: rule.effect as Rule["effect"],
        pattern: rule.pattern as string,
        memo: rule.memo,
      })),
    );
    const before = await this.repo.roleRulesWithMeta(role);
    await this.repo.saveRules(role, normalized);
    this.rbac.bumpRulesVersion();
    await this.rbac.loadRules(role);
    const preview = await this.preview(role, normalized);
    await this.changes.record(
      this.changeRecord(actor, actorIp, role, "rollback", before, normalized, preview),
    );
    this.notifyListChanged();
    return ok({ preview });
  }

  // deny group first, allow group after, original order inside each group;
  // memo survives the round-trip so a rollback restores the exact rule rows.
  private normalizeWithMemo(rules: RuleInput[]): Rule[] {
    const ordered = [
      ...rules.filter((rule) => rule.effect === "deny"),
      ...rules.filter((rule) => rule.effect === "allow"),
    ];
    return ordered.map((rule, index) => ({
      effect: rule.effect,
      pattern: rule.pattern,
      sort: (index + 1) * 10,
      memo: rule.memo ?? "",
    }));
  }

  private changeRecord(
    actor: string,
    actorIp: string,
    role: string,
    action: string,
    before: Rule[],
    after: Rule[],
    preview: PermissionPreview,
  ): ChangeRecord {
    return {
      ts: Date.now(),
      actor,
      actorIp,
      targetType: "role_rules",
      targetId: role,
      action,
      before,
      after,
      diffSummary: `${action} ${role}: +${preview.gained.length} -${preview.lost.length}`,
    };
  }

  private notifyListChanged(): void {
    this.state.broadcast("message", LIST_CHANGED);
  }
}
