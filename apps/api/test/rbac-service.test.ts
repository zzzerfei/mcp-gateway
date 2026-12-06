import { Test } from "@nestjs/testing";
import { beforeEach, describe, expect, it } from "vitest";
import { RbacService } from "../src/auth/rbac.service.ts";
import type { Rule } from "../src/domain.ts";
import { RegistryRepository } from "../src/repositories/registry-repository.ts";

const ALL_TOOLS = ["crm__customer.get", "crm__customer.list", "crm__secret.token", "wiki__search"];
const rulesByRole = new Map<string, Rule[]>();

const registryRepository = {
  rulesForRole: async (role: string) => rulesByRole.get(role) ?? [],
  allRules: async () => rulesByRole,
};

describe("RbacService · 服务层（无 HTTP / 无数据库）", () => {
  let service: RbacService;

  beforeEach(async () => {
    rulesByRole.clear();
    rulesByRole.set("restricted", [{ effect: "allow", pattern: "crm__customer.*", sort: 10 }]);
    const module = await Test.createTestingModule({
      providers: [RbacService, { provide: RegistryRepository, useValue: registryRepository }],
    }).compile();
    service = module.get(RbacService);
  });

  it("规则未预热时默认拒绝", () => {
    expect(service.buildAllowedSet("restricted", ALL_TOOLS, 1).size).toBe(0);
  });

  it("加载规则后首条命中决定，crm__secret.* 不在放行集", async () => {
    await service.loadRules("restricted");
    const allowed = service.buildAllowedSet("restricted", ALL_TOOLS, 1);
    expect([...allowed].sort()).toEqual(["crm__customer.get", "crm__customer.list"]);
    expect(service.canCall("restricted", "crm__secret.token", ALL_TOOLS, 1)).toBe(false);
  });

  it("先算过默认拒绝再加载规则时，加载必须让该角色的缓存失效", async () => {
    // The process-start order a real client can produce: tools/call arrives
    // before the first tools/list, so an empty allowed-set is cached, and the
    // rules load afterwards. Without invalidation that deny survives the TTL.
    expect(service.buildAllowedSet("restricted", ALL_TOOLS, 1).size).toBe(0);

    await service.loadRules("restricted");
    expect([...service.buildAllowedSet("restricted", ALL_TOOLS, 1)].sort()).toEqual([
      "crm__customer.get",
      "crm__customer.list",
    ]);
  });

  it("deny 前置：后置 allow 不能救回被 deny 的工具", async () => {
    rulesByRole.set("restricted", [
      { effect: "deny", pattern: "crm__secret.token", sort: 10 },
      { effect: "allow", pattern: "crm__*", sort: 20 },
    ]);
    await service.loadRules("restricted");
    expect(service.canCall("restricted", "crm__secret.token", ALL_TOOLS, 1)).toBe(false);
    expect(service.canCall("restricted", "crm__customer.get", ALL_TOOLS, 1)).toBe(true);
  });

  it("规则版本或注册表版本变化后缓存整体失效", async () => {
    await service.loadRules("restricted");
    expect(service.buildAllowedSet("restricted", ALL_TOOLS, 1).size).toBe(2);

    rulesByRole.set("restricted", [{ effect: "allow", pattern: "*", sort: 10 }]);
    service.bumpRulesVersion();
    await service.loadRules("restricted");
    expect(service.buildAllowedSet("restricted", ALL_TOOLS, 1).size).toBe(ALL_TOOLS.length);

    rulesByRole.set("restricted", [{ effect: "allow", pattern: "wiki__*", sort: 10 }]);
    service.bumpRulesVersion();
    await service.loadRules("restricted");
    expect([...service.buildAllowedSet("restricted", ALL_TOOLS, 2)]).toEqual(["wiki__search"]);
  });

  it("computeWithRules 预览与线上同源，且不污染线上缓存", async () => {
    await service.loadRules("restricted");
    const before = [...service.buildAllowedSet("restricted", ALL_TOOLS, 1)].sort();
    const preview = service.computeWithRules(
      [{ effect: "allow", pattern: "*", sort: 10 }],
      ALL_TOOLS,
    );
    expect(preview.size).toBe(ALL_TOOLS.length);
    expect([...service.buildAllowedSet("restricted", ALL_TOOLS, 1)].sort()).toEqual(before);
  });

  it("observe 影子模式只改 mode，不改放行集合", async () => {
    await service.loadRules("restricted");
    const enforce = service.buildAllowedSet("restricted", ALL_TOOLS, 1);
    service.setMode("observe");
    expect(service.getMode()).toBe("observe");
    service.setMode("bogus" as "observe");
    expect(service.getMode()).toBe("observe");
    expect(service.buildAllowedSet("restricted", ALL_TOOLS, 1)).toEqual(enforce);
  });
});
