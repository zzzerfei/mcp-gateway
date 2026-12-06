import { describe, expect, it } from "vitest";
import { redactValue } from "./redact.ts";

describe("PII 脱敏", () => {
  it("递归替换手机号 / 邮箱 / 身份证 / 银行卡并打 redacted 标记", () => {
    const input = {
      phone: "13800000000",
      contact: "zhang@example.com",
      deep: [{ id: "110101199001011234", card: "622202123456781234" }],
    };
    const result = redactValue(input);
    expect(result.redacted).toBe(true);
    expect(result.value).toEqual({
      phone: "138****0000",
      contact: "z***@example.com",
      deep: [{ id: "110****1234", card: "622****1234" }],
    });
  });

  it("没有命中任何 PII 时不打标记，原样返回", () => {
    const result = redactValue({ tool: "crm__customer.get", n: 7, ok: true });
    expect(result.redacted).toBe(false);
    expect(result.value).toEqual({ tool: "crm__customer.get", n: 7, ok: true });
  });

  it("数组与非字符串标量安全通过", () => {
    expect(redactValue(["a@b.com", 42, null]).value).toEqual(["a***@b.com", 42, null]);
  });
});
