import { validateUpstreamHeaders } from "@app/shared";
import { z } from "zod";
import type { Rule } from "../domain.ts";
import { createZodDto } from "./zod-dto.ts";

// The transport owns accept / content-type / mcp-session-id / host. Rejecting
// them here (instead of silently filtering in the client) is what makes a
// failing connection explainable; the same list drives the console form.
const UpstreamHeadersSchema = z.record(z.string(), z.string()).superRefine((headers, ctx) => {
  const result = validateUpstreamHeaders(headers);
  if (result.ok) return;
  for (const issue of result.issues) {
    ctx.addIssue({
      code: "custom",
      message: issue.message,
      path: issue.key ? [issue.key] : [],
    });
  }
});

export const RegisterUpstreamSchema = z.object({
  name: z.string().regex(/^[a-z][a-z0-9_-]{1,31}$/, "命名空间格式非法"),
  url: z.url(),
  sensitivity: z.enum(["normal", "high"]).default("normal"),
  // Write-only: encrypted at rest and never echoed back by the admin API.
  headers: UpstreamHeadersSchema.optional(),
});

export const TestUpstreamSchema = z.object({
  // Optional: a form may test a not-yet-saved upstream. When it names an
  // existing upstream, stored headers are reused under the origin guard.
  name: z
    .string()
    .regex(/^[a-z][a-z0-9_-]{1,31}$/, "命名空间格式非法")
    .optional(),
  url: z.url(),
  headers: UpstreamHeadersSchema.optional(),
});

export const RegisterUpstreamResultSchema = z.object({
  name: z.string(),
  tools: z.number().int(),
  warning: z.string().optional(),
});

export const TestUpstreamResultSchema = z.object({
  ok: z.boolean(),
  tools: z.number().int(),
  latencyMs: z.number(),
});

export const UpstreamSummarySchema = z.object({
  id: z.number().int(),
  name: z.string(),
  displayName: z.string(),
  transport: z.string(),
  url: z.string().nullable(),
  enabled: z.boolean(),
  sensitivity: z.enum(["normal", "high"]),
  timeoutMs: z.number().int(),
  concurrency: z.number().int(),
  lastStatus: z.enum(["unknown", "up", "down"]),
  lastError: z.string(),
  lastCheckedAt: z.number().nullable(),
  hasHeaders: z.boolean(),
});

export const OverrideToolSchema = z.object({
  description: z.string().nullable().optional(),
  enabled: z.boolean().optional(),
  rateQpm: z.number().int().positive().nullable().optional(),
});

export const CallToolSchema = z.object({
  // The console owns JSON parsing; the route still validates the wire shape.
  arguments: z.record(z.string(), z.unknown()).default({}),
});

export const CallToolResultSchema = z.object({
  content: z.unknown(),
  isError: z.boolean(),
  errorCode: z.string().nullable(),
  requestId: z.string(),
  durationMs: z.number().int().nonnegative(),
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
export class TestUpstreamDto extends createZodDto(TestUpstreamSchema) {}
export class RegisterUpstreamResultDto extends createZodDto(RegisterUpstreamResultSchema) {}
export class TestUpstreamResultDto extends createZodDto(TestUpstreamResultSchema) {}
export class UpstreamSummaryDto extends createZodDto(UpstreamSummarySchema) {}
export class OverrideToolDto extends createZodDto(OverrideToolSchema) {}
export class CallToolDto extends createZodDto(CallToolSchema) {}
export class CallToolResultDto extends createZodDto(CallToolResultSchema) {}
export class PreviewRulesDto extends createZodDto(PreviewRulesSchema) {}
export class SaveRulesDto extends createZodDto(SaveRulesSchema) {}
export class RolePreviewDto extends createZodDto(RolePreviewSchema) {}
export class RollbackDto extends createZodDto(RollbackSchema) {}
export class SettingsUpdateDto extends createZodDto(SettingsUpdateSchema) {}

export type PreviewRules = { rules: Rule[] };
