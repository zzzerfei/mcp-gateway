import { describe, expect, it } from "vitest";
import type { ChangeDto } from "../../../api/types.ts";
import {
  DEFAULT_CHANGE_FILTER,
  detailEntries,
  isRollbackable,
  objectLabel,
  pageCount,
  rangeToFrom,
  rulesFromSnapshot,
  shortActor,
  summarizeChange,
  summaryText,
  toChangeObjectType,
  toChangeRecord,
} from "./map.ts";

function change(patch: Partial<ChangeDto> = {}): ChangeDto {
  return {
    id: 1,
    ts: new Date(2026, 11, 5, 10, 42).getTime(),
    actor: "admin",
    actorIp: "10.0.0.1",
    targetType: "role_rules",
    targetId: "intern",
    action: "update",
    before: [
      { effect: "allow", pattern: "wiki__*", sort: 10 },
      { effect: "allow", pattern: "crm__customer.get", sort: 20 },
    ],
    after: [
      { effect: "deny", pattern: "crm__secret.*", sort: 10 },
      { effect: "allow", pattern: "wiki__*", sort: 20 },
    ],
    diffSummary: "update intern: +1 -1",
    ...patch,
  };
}

describe("filter helpers", () => {
  it("turns the range into a frozen lower bound with an injectable clock", () => {
    const now = 10_000_000_000;
    expect(rangeToFrom("7d", now)).toBe(now - 7 * 86_400_000);
    expect(rangeToFrom("all", now)).toBeUndefined();
  });

  it("maps backend target types onto the frozen table vocabulary", () => {
    expect(toChangeObjectType("role_rules")).toBe("role-rule");
    expect(toChangeObjectType("api_key")).toBe("key");
    expect(toChangeObjectType("something_new")).toBe("setting");
  });

  it("summarises the filtered set with a count", () => {
    expect(summaryText({ total: 1321 }, DEFAULT_CHANGE_FILTER)).toBe("近 7 天 · 共 1,321 条变更");
    expect(summaryText({ total: 3 }, { ...DEFAULT_CHANGE_FILTER, actor: "admin", page: 1 })).toBe(
      "近 7 天 · 筛选后 3 条变更",
    );
  });

  it("never produces a zero-page pager", () => {
    expect(pageCount(0, 20)).toBe(1);
    expect(pageCount(21, 20)).toBe(2);
  });
});

describe("rule snapshots", () => {
  it("keeps only well-formed rules", () => {
    expect(
      rulesFromSnapshot([
        { effect: "allow", pattern: "wiki__*", memo: "read" },
        { effect: "nope", pattern: "x" },
        { effect: "deny" },
        null,
      ]),
    ).toEqual([{ effect: "allow", pattern: "wiki__*", memo: "read" }]);
    expect(rulesFromSnapshot(null)).toEqual([]);
  });
});

describe("summary column", () => {
  it("names gained and lost role rules instead of the raw diff string", () => {
    expect(summarizeChange(change())).toBe("新增 deny crm__secret.*；移除 allow crm__customer.get");
  });

  it("phrases key issue/revoke/rotate", () => {
    expect(
      summarizeChange(
        change({
          targetType: "api_key",
          targetId: "7",
          action: "create",
          before: null,
          after: { name: "ci", toolRole: "restricted" },
        }),
      ),
    ).toBe("签发 Key · ci（角色 restricted）");
    expect(
      summarizeChange(
        change({
          targetType: "api_key",
          targetId: "7",
          action: "revoke",
          before: null,
          after: { revoked: true, reason: "离职" },
        }),
      ),
    ).toBe("吊销原因：离职");
    expect(
      summarizeChange(
        change({
          targetType: "api_key",
          targetId: "7",
          action: "update",
          before: null,
          after: { graceMs: 7_200_000 },
        }),
      ),
    ).toBe("轮换 Key，宽限期 2 小时");
  });

  it("phrases upstream create/disable and settings diffs", () => {
    expect(
      summarizeChange(
        change({
          targetType: "upstream",
          targetId: "crm",
          action: "create",
          before: null,
          after: { name: "crm", url: "http://127.0.0.1:8788/mcp", tools: 4 },
        }),
      ),
    ).toBe("注册上游（http://127.0.0.1:8788/mcp，4 个工具）");
    expect(
      summarizeChange(
        change({
          targetType: "upstream",
          targetId: "crm",
          action: "disable",
          before: { enabled: true },
          after: { enabled: false },
        }),
      ),
    ).toBe("下线上游");
    expect(
      summarizeChange(
        change({
          targetType: "settings",
          targetId: "rbac.mode",
          action: "update",
          before: "enforce",
          after: "observe",
        }),
      ),
    ).toBe("rbac.mode：enforce → observe");
  });
});

describe("detail diff", () => {
  it("shows rule count plus gained and lost groups for role rules", () => {
    expect(detailEntries(change())).toEqual([
      { label: "规则数", before: "2", after: "2", changed: false },
      {
        label: "新增规则",
        before: "—",
        after: "deny crm__secret.*",
        changed: true,
      },
      {
        label: "移除规则",
        before: "allow crm__customer.get",
        after: "—",
        changed: true,
      },
    ]);
  });

  it("flattens object snapshots key by key and marks changed keys", () => {
    const entries = detailEntries(
      change({
        targetType: "upstream",
        targetId: "crm",
        action: "disable",
        before: { enabled: true, url: "http://crm" },
        after: { enabled: false, url: "http://crm" },
      }),
    );
    expect(entries).toEqual([
      { label: "enabled", before: "true", after: "false", changed: true },
      { label: "url", before: "http://crm", after: "http://crm", changed: false },
    ]);
  });

  it("renders a single value row for primitive settings snapshots", () => {
    expect(
      detailEntries(
        change({
          targetType: "settings",
          targetId: "gateway.timeoutMs",
          before: "20000",
          after: "25000",
        }),
      ),
    ).toEqual([{ label: "值", before: "20000", after: "25000", changed: true }]);
  });
});

describe("table row mapping", () => {
  it("formats the time, labels the object and maps the action", () => {
    expect(toChangeRecord(change())).toMatchObject({
      id: "1",
      time: "12-05 10:42",
      actor: "admin",
      objectType: "role-rule",
      objectLabel: "权限规则 · intern",
      action: "update",
    });
    expect(toChangeRecord(change({ action: "revoke", targetType: "api_key" })).action).toBe(
      "revoke",
    );
    expect(toChangeRecord(change({ action: "rollback" })).action).toBe("rollback");
    // create/disable have no table variant; they read as an update and the
    // summary carries the verb.
    expect(toChangeRecord(change({ action: "create" })).action).toBe("update");
  });

  it("offers rollback only to role-rule update/rollback records", () => {
    expect(isRollbackable(change())).toBe(true);
    expect(isRollbackable(change({ action: "rollback" }))).toBe(true);
    expect(isRollbackable(change({ targetType: "api_key" }))).toBe(false);
  });

  it("shortens an email actor for the narrow column but not other labels", () => {
    expect(shortActor("owner@example.com")).toBe("owner");
    expect(shortActor("ops")).toBe("ops");
    expect(toChangeRecord(change({ actor: "owner@example.com" })).actor).toBe("owner");
  });

  it("identifies an issued key by its prefix and a revoke by its row id", () => {
    expect(
      objectLabel(
        change({
          targetType: "api_key",
          action: "create",
          before: null,
          after: { name: "ci", toolRole: "restricted", keyPrefix: "mgw_7f3a" },
        }),
      ),
    ).toBe("API Key · mgw_7f3a");
    expect(objectLabel(change({ targetType: "api_key", targetId: "6", action: "revoke" }))).toBe(
      "API Key · #6",
    );
  });
});
