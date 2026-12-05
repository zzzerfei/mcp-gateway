import { createTransport } from "nodemailer";
import type { AppConfig } from "../config.ts";

// SMTP with an authorization code: no paid email service, no card binding.
// In test mode nothing leaves the process and the code is returned to the
// caller instead, so the login flow can be asserted end to end offline.
export async function sendEmailCode(config: AppConfig, email: string, code: string): Promise<void> {
  if (config.testModeEmailCode || !config.smtpHost) return;
  const transport = createTransport({
    host: config.smtpHost,
    port: config.smtpPort,
    secure: config.smtpPort === 465,
    auth: { user: config.smtpUser, pass: config.smtpPassword },
  });
  await transport.sendMail({
    from: config.smtpFrom,
    to: email,
    subject: "MCP 工具治理网关 · 登录验证码",
    text: `验证码：${code}，5 分钟内有效，仅可使用一次。`,
  });
}
