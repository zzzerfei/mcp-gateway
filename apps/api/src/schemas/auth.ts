import { z } from "zod";
import { createZodDto } from "./zod-dto.ts";

export const SendCodeSchema = z.object({
  email: z.email().describe("登录邮箱"),
});
export const CodeLoginSchema = z.object({
  email: z.email(),
  code: z.string().length(6).describe("6 位验证码"),
});
export const PasswordLoginSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});
export const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(10).describe("至少 10 位"),
});

export class SendCodeDto extends createZodDto(SendCodeSchema) {}
export class CodeLoginDto extends createZodDto(CodeLoginSchema) {}
export class PasswordLoginDto extends createZodDto(PasswordLoginSchema) {}
export class ChangePasswordDto extends createZodDto(ChangePasswordSchema) {}
