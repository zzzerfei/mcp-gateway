import { z } from "zod";
import { createZodDto } from "./zod-dto.ts";

export const IssueKeySchema = z.object({
  // Omitted = issue for the current user. Owner/admin may name another user.
  userId: z.number().int().positive().optional().describe("Key 绑定用户，默认当前用户"),
  name: z.string().min(1).max(80).describe("Key 用途命名"),
  toolRole: z.string().min(1).describe("数据面工具角色"),
  expiresInDays: z.number().int().positive().nullable().optional(),
});
export const RotateKeySchema = z.object({
  graceMs: z.number().int().min(0).max(86_400_000).default(0).describe("旧 Key 宽限期（毫秒）"),
});
// The four reasons the revoke dialog offers; "manual" keeps the endpoint
// usable by scripts that do not pick one.
export const RevokeKeySchema = z.object({
  reason: z.enum(["leave", "leak", "rotate", "other", "manual"]).default("manual"),
});

export class IssueKeyDto extends createZodDto(IssueKeySchema) {}
export class RotateKeyDto extends createZodDto(RotateKeySchema) {}
export class RevokeKeyDto extends createZodDto(RevokeKeySchema) {}
