import { describe, expect, it } from "vitest";
import { headerRowsToRecord, validateHeaderRows, type HeaderRow } from "./headers.ts";

let nextId = 0;
function row(name: string, value = ""): HeaderRow {
  nextId += 1;
  return { id: `row-${nextId}`, name, value };
}

describe("validateHeaderRows · AC-5 / AC-6 行内校验", () => {
  it("空白行不算错误，也不计入提交", () => {
    const result = validateHeaderRows([row(""), row("Authorization", "Bearer t")]);
    expect(result.rowErrors.size).toBe(0);
    expect(result.sectionErrors).toEqual([]);
    expect(result.headerCount).toBe(1);
  });

  it("有值但没名字的行提示补名字", () => {
    const target = row("", "value-only");
    const result = validateHeaderRows([target]);
    expect(result.rowErrors.get(target.id)).toEqual({ name: "请输入 header 名" });
  });

  it("reserved header 使用共享名单的原文", () => {
    const target = row("Accept", "application/json");
    const result = validateHeaderRows([target]);
    expect(result.rowErrors.get(target.id)).toEqual({ name: "该 header 由传输层管理" });
  });

  it("header 名只接受 RFC token 字符", () => {
    const target = row("Bad Header", "v");
    const result = validateHeaderRows([target]);
    expect(result.rowErrors.get(target.id)).toEqual({
      name: "header 名只允许 RFC token 字符",
    });
  });

  it("值里的 CR/LF 显示在值输入框上", () => {
    const target = row("X-Test", "a\r\nb");
    const result = validateHeaderRows([target]);
    expect(result.rowErrors.get(target.id)).toEqual({ value: "header 值不能包含换行" });
  });

  it("大小写不同的重复名报到后一行", () => {
    const first = row("Authorization", "a");
    const second = row("authorization", "b");
    const result = validateHeaderRows([first, second]);
    expect(result.rowErrors.get(first.id)).toBeUndefined();
    expect(result.rowErrors.get(second.id)).toEqual({ name: "header 名重复" });
  });

  it("完全相同的重复名也报到后一行（Record 无法承载重名）", () => {
    const first = row("Authorization", "a");
    const second = row("Authorization", "b");
    const result = validateHeaderRows([first, second]);
    expect(result.rowErrors.get(first.id)).toBeUndefined();
    expect(result.rowErrors.get(second.id)).toEqual({ name: "header 名重复" });
  });

  it("空 value 是合法的", () => {
    const result = validateHeaderRows([row("X-Empty", "")]);
    expect(result.rowErrors.size).toBe(0);
    expect(result.sectionErrors).toEqual([]);
  });

  it("超过 20 条是整组错误", () => {
    const rows = Array.from({ length: 21 }, (_, index) => row(`X-Test-${index}`, "v"));
    const result = validateHeaderRows(rows);
    expect(result.sectionErrors).toEqual(["header 最多 20 条"]);
  });

  it("总值超过 16KB 是整组错误", () => {
    const result = validateHeaderRows([row("X-Big", "a".repeat(16 * 1024 + 1))]);
    expect(result.sectionErrors).toEqual(["header 总值不能超过 16KB"]);
  });
});

describe("headerRowsToRecord", () => {
  it("去掉空白行并保留先出现的重名键", () => {
    expect(headerRowsToRecord([row(""), row("X-A", "1"), row("X-A", "2")])).toEqual({
      "X-A": "1",
    });
  });
});
