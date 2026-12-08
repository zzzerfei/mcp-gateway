import { describe, expect, it } from "vitest";
import { formatJson, parseArguments } from "./arguments.ts";

describe("parseArguments", () => {
  it("空输入等同于 {}", () => {
    expect(parseArguments("")).toEqual({ ok: true, arguments: {} });
    expect(parseArguments("   \n")).toEqual({ ok: true, arguments: {} });
  });

  it("接受 JSON 对象", () => {
    expect(parseArguments('{"text":"hello","n":2}')).toEqual({
      ok: true,
      arguments: { text: "hello", n: 2 },
    });
  });

  it("拒绝非法 JSON", () => {
    expect(parseArguments("{oops")).toEqual({ ok: false, error: "参数不是合法 JSON" });
  });

  it("拒绝数组和 null", () => {
    expect(parseArguments("[]")).toEqual({
      ok: false,
      error: "参数必须是 JSON 对象（不能是数组或 null）",
    });
    expect(parseArguments("null")).toEqual({
      ok: false,
      error: "参数必须是 JSON 对象（不能是数组或 null）",
    });
  });
});

describe("formatJson", () => {
  it("字符串原样显示，对象格式化", () => {
    expect(formatJson("already text")).toBe("already text");
    expect(formatJson({ a: 1 })).toBe('{\n  "a": 1\n}');
  });
});
