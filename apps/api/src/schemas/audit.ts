// Audit ledger query contract.
//
// Query params arrive as strings, so the schema validates their shape here and
// `parseAuditQuery` turns them into the typed filter object the repository
// consumes. Keeping the parse step pure means the clamping rules (limit ≤ 200,
// page ≥ 1) are testable without starting Nest or Postgres.
//
// `event` accepts a comma-separated whitelist because the ledger page needs
// "tool calls + shadow denials" while the table can only render those two
// event types. The event names are validated, not passed through: an unknown
// event would otherwise produce an empty page with no explanation.

import { z } from "zod";
import type { AuditQuery, AuditResultFilter } from "../domain.ts";
import { createZodDto } from "./zod-dto.ts";

export const AUDIT_EVENTS = ["tool_call", "rbac_would_forbid", "rate_limit", "auth_fail"] as const;
export type AuditEventName = (typeof AUDIT_EVENTS)[number];

export const AUDIT_RESULTS = ["success", "forbidden", "busy", "timeout", "observe"] as const;

const digits = z.string().regex(/^\d+$/, "必须是整数");
const eventList = z
  .string()
  .regex(
    /^(tool_call|rbac_would_forbid|rate_limit|auth_fail)(,(tool_call|rbac_would_forbid|rate_limit|auth_fail))*$/,
    "事件类型不合法",
  );

export const AuditQuerySchema = z.object({
  from: digits.optional().describe("起始时间（epoch ms，含）"),
  to: digits.optional().describe("结束时间（epoch ms，含）"),
  user: z.string().max(200).optional().describe("使用者（模糊匹配）"),
  tool: z.string().max(200).optional().describe("工具名（模糊匹配）"),
  event: eventList.optional().describe("事件类型，逗号分隔"),
  result: z.enum(AUDIT_RESULTS).optional().describe("结果分类"),
  q: z.string().max(200).optional().describe("关键词（工具 / 使用者 / 请求 ID）"),
  page: digits.optional().describe("页码，从 1 开始"),
  limit: digits.optional().describe("每页条数，默认 20，上限 200"),
});

export class AuditQueryDto extends createZodDto(AuditQuerySchema) {}

/** The wire shape (all strings) before clamping into `AuditQuery`. */
export type AuditQueryInput = z.input<typeof AuditQuerySchema>;

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 200;

function numberOr(value: string | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function text(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

/**
 * Zod already rejected malformed values; this only clamps the numeric ranges
 * so a caller cannot ask for 10 000 rows per page or page 0.
 */
export function parseAuditQuery(dto: AuditQueryInput): AuditQuery {
  const raw = dto;
  return {
    filters: {
      from: raw.from === undefined ? undefined : numberOr(raw.from, 0),
      to: raw.to === undefined ? undefined : numberOr(raw.to, 0),
      user: text(raw.user),
      tool: text(raw.tool),
      event: raw.event ? (raw.event.split(",").filter(Boolean) as AuditEventName[]) : undefined,
      result: raw.result as AuditResultFilter | undefined,
      keyword: text(raw.q),
    },
    page: Math.max(1, Math.floor(numberOr(raw.page, 1))),
    limit: Math.min(MAX_LIMIT, Math.max(1, Math.floor(numberOr(raw.limit, DEFAULT_LIMIT)))),
  };
}
