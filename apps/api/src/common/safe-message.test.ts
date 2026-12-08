import { describe, expect, it } from "vitest";
import { safeMessage } from "./safe-message.ts";

describe("错误净化", () => {
  it("lastError 入库前截到 300 字（AC-22）", () => {
    const message = safeMessage(new Error("x".repeat(1_000)));
    expect(message).toHaveLength(300);
  });

  it("剥离内网 IP、SQL、Bearer 凭据、堆栈路径，只留安全摘要", () => {
    const err = new Error(
      "connect 10.0.0.1 failed: SELECT * FROM users WHERE id=1 Bearer mgw_live_secret123 at /srv/app/src/db.ts:42:9",
    );
    const message = safeMessage(err);
    expect(message).not.toContain("10.0.0.1");
    expect(message).not.toContain("SELECT");
    expect(message).not.toContain("mgw_live_secret123");
    expect(message).not.toContain("/srv/app");
    expect(message).not.toContain("at ");
  });
});
