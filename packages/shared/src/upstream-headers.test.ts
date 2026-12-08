import { describe, expect, it } from "vitest";
import {
  MAX_UPSTREAM_HEADER_BYTES,
  MAX_UPSTREAM_HEADERS,
  RESERVED_UPSTREAM_HEADERS,
  isReservedUpstreamHeader,
  validateUpstreamHeaders,
} from "./upstream-headers.ts";

describe("reserved upstream headers · 唯一名单", () => {
  it("名单固定为传输层管理的四个 header", () => {
    expect([...RESERVED_UPSTREAM_HEADERS]).toEqual([
      "accept",
      "content-type",
      "mcp-session-id",
      "host",
    ]);
  });

  it("大小写不敏感地识别 reserved", () => {
    expect(isReservedUpstreamHeader("Accept")).toBe(true);
    expect(isReservedUpstreamHeader("Content-Type")).toBe(true);
    expect(isReservedUpstreamHeader("MCP-Session-Id")).toBe(true);
    expect(isReservedUpstreamHeader("HOST")).toBe(true);
    expect(isReservedUpstreamHeader("Authorization")).toBe(false);
  });
});

describe("validateUpstreamHeaders · 注册与测试共用的校验", () => {
  it("普通 header、空值与大小写不同的 key 都合法", () => {
    expect(
      validateUpstreamHeaders({
        Authorization: "Bearer token",
        "X-Api-Key": "abc",
        "x-empty": "",
      }),
    ).toEqual({ ok: true });
  });

  it("reserved header 被拒绝，文案说明它由传输层管理", () => {
    const result = validateUpstreamHeaders({ Accept: "application/json" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues).toContainEqual({
        key: "Accept",
        message: "该 header 由传输层管理",
      });
    }
  });

  it("key 只接受 RFC token 字符", () => {
    for (const key of ["Bad Header", "x@y", "空", ""]) {
      const result = validateUpstreamHeaders({ [key]: "v" });
      expect(result.ok, key).toBe(false);
      if (!result.ok) {
        expect(result.issues[0]?.message).toBe("header 名只允许 RFC token 字符");
      }
    }
  });

  it("value 拒绝 CR/LF（header 注入）", () => {
    for (const value of ["a\r\nX-Injected: 1", "line\nbreak", "carriage\rreturn"]) {
      const result = validateUpstreamHeaders({ "X-Test": value });
      expect(result.ok, JSON.stringify(value)).toBe(false);
      if (!result.ok) expect(result.issues[0]?.message).toBe("header 值不能包含换行");
    }
  });

  it("key 大小写不敏感去重，报出后一个 key", () => {
    const result = validateUpstreamHeaders({ Authorization: "a", authorization: "b" });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues).toEqual([{ key: "authorization", message: "header 名重复" }]);
    }
  });

  it(`最多 ${MAX_UPSTREAM_HEADERS} 条，第 ${MAX_UPSTREAM_HEADERS + 1} 条被拒绝`, () => {
    const atLimit: Record<string, string> = {};
    for (let i = 0; i < MAX_UPSTREAM_HEADERS; i++) atLimit[`x-h-${i}`] = "v";
    expect(validateUpstreamHeaders(atLimit)).toEqual({ ok: true });

    const overLimit = { ...atLimit, "x-h-over": "v" };
    const result = validateUpstreamHeaders(overLimit);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues).toContainEqual({
        key: "",
        message: "header 最多 20 条",
      });
    }
  });

  it("总值上限 16KB，按 UTF-8 字节计算", () => {
    const atLimit = { "x-big": "a".repeat(MAX_UPSTREAM_HEADER_BYTES) };
    expect(validateUpstreamHeaders(atLimit)).toEqual({ ok: true });

    const overLimit = { "x-big": "a".repeat(MAX_UPSTREAM_HEADER_BYTES + 1) };
    const result = validateUpstreamHeaders(overLimit);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues).toContainEqual({
        key: "",
        message: "header 总值不能超过 16KB",
      });
    }
  });

  it("一次返回多行错误，UI 可以逐行标记", () => {
    const result = validateUpstreamHeaders({
      Accept: "application/json",
      "Bad Key": "v",
      Authorization: "a",
      authorization: "b",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issues.map((issue) => issue.key)).toEqual([
        "Accept",
        "Bad Key",
        "authorization",
      ]);
    }
  });
});
