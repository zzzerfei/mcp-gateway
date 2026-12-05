import { z } from "zod";
import type { Rule } from "../domain.ts";
import { createZodDto } from "./zod-dto.ts";

export const RegisterUpstreamSchema = z.object({
  name: z.string().regex(/^[a-z][a-z0-9_-]{1,31}$/, "命名空间格式非法"),
  url: z.url(),
  sensitivity: z.enum(["normal", "high"]).default("normal"),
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

export class RegisterUpstreamDto extends createZodDto(RegisterUpstreamSchema) {}
export class OverrideToolDto extends createZodDto(OverrideToolSchema) {}
export class PreviewRulesDto extends createZodDto(PreviewRulesSchema) {}

export type PreviewRules = { rules: Rule[] };
