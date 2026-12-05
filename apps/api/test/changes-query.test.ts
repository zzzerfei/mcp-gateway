import { describe, expect, it } from "vitest";
import { parseChangeQuery } from "../src/schemas/changes.ts";

// The query string is the only place the changes page can get filters wrong, so
// the clamping rules are pinned here rather than through HTTP. Validation of
// malformed digits belongs to Zod and is exercised by changes-api.test.ts; this
// suite covers the values Zod lets through.
describe("parseChangeQuery · 钳制与清洗", () => {
  it("默认 page=1 limit=20，并去掉空白筛选值", () => {
    const query = parseChangeQuery({ actor: "  admin  ", targetType: "  ", action: " " });
    expect(query.page).toBe(1);
    expect(query.limit).toBe(20);
    expect(query.filters.actor).toBe("admin");
    expect(query.filters.targetType).toBeUndefined();
    expect(query.filters.action).toBeUndefined();
  });

  it("limit 上限 200（与旧接口和工具目录的 200 条查询一致），page 不小于 1", () => {
    expect(parseChangeQuery({ limit: "1000", page: "0" })).toMatchObject({
      page: 1,
      limit: 200,
    });
    expect(parseChangeQuery({ limit: "0" }).limit).toBe(1);
  });

  it("pageSize 是 limit 的别名，显式 limit 优先", () => {
    expect(parseChangeQuery({ pageSize: "50" }).limit).toBe(50);
    expect(parseChangeQuery({ limit: "10", pageSize: "50" }).limit).toBe(10);
  });

  it("from/to 转成 epoch 毫秒，targetType/action 原样保留", () => {
    const query = parseChangeQuery({
      from: "1000",
      to: "2000",
      targetType: "role_rules",
      action: "rollback",
    });
    expect(query.filters.from).toBe(1000);
    expect(query.filters.to).toBe(2000);
    expect(query.filters.targetType).toBe("role_rules");
    expect(query.filters.action).toBe("rollback");
  });

  it("page 只做下限钳制，不设上限（Zod 已拦下非数字字符串）", () => {
    // A deep page is legitimate; it must produce a positive offset, never NaN.
    expect(parseChangeQuery({ page: "999999999" }).page).toBe(999999999);
  });
});
