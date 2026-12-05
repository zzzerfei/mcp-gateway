import { describe, expect, it } from "vitest";
import type { ApiKeyDto } from "../../../api/types.ts";
import {
  formatDate,
  formatLastUsed,
  keyStatus,
  keyStatusLabel,
  summarizeKeys,
  toKeyRow,
} from "./map.ts";

const NOW = new Date(2026, 11, 5, 10, 30, 0).getTime();

function key(patch: Partial<ApiKeyDto> = {}): ApiKeyDto {
  return {
    id: 7,
    userId: 1,
    keyPrefix: "mgw_7f3a",
    name: "客服中台",
    team: "platform",
    toolRole: "intern",
    profile: "",
    expiresAt: new Date(2027, 0, 1).getTime(),
    revoked: false,
    revokedAt: null,
    lastUsedAt: new Date(2026, 11, 5, 9, 7, 3).getTime(),
    createdAt: NOW - 86_400_000,
    ...patch,
  };
}

describe("key status", () => {
  it("有效 / 已吊销 / 已过期，吊销优先于过期", () => {
    expect(keyStatus(key(), NOW)).toBe("active");
    expect(keyStatus(key({ revoked: true }), NOW)).toBe("revoked");
    expect(keyStatus(key({ expiresAt: NOW - 1 }), NOW)).toBe("expired");
    expect(keyStatus(key({ revoked: true, expiresAt: NOW - 1 }), NOW)).toBe("revoked");
    expect(keyStatus(key({ expiresAt: null }), NOW)).toBe("active");
  });

  it("状态文案是文字而不是只有颜色", () => {
    expect(keyStatusLabel("active")).toBe("有效");
    expect(keyStatusLabel("revoked")).toBe("已吊销");
    expect(keyStatusLabel("expired")).toBe("已过期");
  });
});

describe("key formatting", () => {
  it("到期日 / 永不过期", () => {
    expect(formatDate(new Date(2027, 0, 1).getTime())).toBe("2027-01-01");
    expect(formatDate(null)).toBe("永不过期");
  });

  it("最近使用时间，从未使用不编造日期", () => {
    expect(formatLastUsed(new Date(2026, 11, 5, 9, 7, 3).getTime())).toBe("2026-12-05 09:07");
    expect(formatLastUsed(null)).toBe("从未使用");
  });
});

describe("row mapping and summary", () => {
  it("把登录用户填进使用者列（Key 是每用户资产）", () => {
    expect(toKeyRow(key(), "owner@example.com", NOW)).toMatchObject({
      id: 7,
      prefix: "mgw_7f3a",
      name: "客服中台",
      owner: "owner@example.com",
      toolRole: "intern",
      status: "active",
    });
  });

  it("汇总各状态数量", () => {
    const rows = [
      toKeyRow(key({ id: 1 }), "o@example.com", NOW),
      toKeyRow(key({ id: 2, revoked: true }), "o@example.com", NOW),
      toKeyRow(key({ id: 3, expiresAt: NOW - 1 }), "o@example.com", NOW),
    ];
    expect(summarizeKeys(rows)).toEqual({ total: 3, active: 1, revoked: 1, expired: 1 });
  });
});
