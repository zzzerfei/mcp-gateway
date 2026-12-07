import { z } from "zod";
import type { Rule } from "../domain.ts";
import { createZodDto } from "./zod-dto.ts";

export const RegisterUpstreamSchema = z.object({
  name: z.string().regex(/^[a-z][a-z0-9_-]{1,31}$/, "命名空间格式非法"),
  url: z.url(),
  sensitivity: z.enum(["normal", "high"]).default("normal"),
  // Write-only: encrypted at rest and never echoed back by the admin API.
  headers: z.record(z.string(), z.string()).optional(),
});

export const OverrideToolSchema = z.object({
  description: z.string().nullable().optional(),
  enabled: z.boolean().optional(),
  rateQpm: z.number().int().positive().nullable().optional(),
});

export const PreviewRulesSchema = z.object({
  rules: z.array(
    z.object({
      effect: z.enum(["allow", "deny"]),
      pattern: z.string().min(1),
      sort: z.number().int(),
    }),
  ),
});

const ruleInput = z.object({
  effect: z.enum(["allow", "deny"]),
  pattern: z.string().min(1).max(200),
  memo: z.string().max(500).optional(),
});

export const SaveRulesSchema = z.object({
  rules: z.array(ruleInput).max(200),
  dryRun: z.boolean().optional().default(false),
});
export const RolePreviewSchema = z.object({
  role: z.string().min(1),
  rules: z.array(ruleInput).max(200),
});
export const RollbackSchema = z.object({
  changeId: z.number().int().positive(),
});
export const SettingsUpdateSchema = z.object({
  value: z.string().min(1),
});

export class RegisterUpstreamDto extends createZodDto(RegisterUpstreamSchema) {}
export class OverrideToolDto extends createZodDto(OverrideToolSchema) {}
export class PreviewRulesDto extends createZodDto(PreviewRulesSchema) {}
export class SaveRulesDto extends createZodDto(SaveRulesSchema) {}
export class RolePreviewDto extends createZodDto(RolePreviewSchema) {}
export class RollbackDto extends createZodDto(RollbackSchema) {}
export class SettingsUpdateDto extends createZodDto(SettingsUpdateSchema) {}

export type PreviewRules = { rules: Rule[] };
