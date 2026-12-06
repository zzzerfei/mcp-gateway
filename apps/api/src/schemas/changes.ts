// Change-log query contract.
//
// The ops page filters the ledger and needs an exact total for its pager, so
// GET /api/changes now answers with { items, total, page, limit } instead of a
// bare array. `targetType` keeps the column name the rest of the backend uses;
// the page maps its object-type vocabulary onto it.
//
// Validation lives in the schema (400 for malformed digits) and the clamping
// rules live in `parseChangeQuery`, which is pure so it can be tested without
// Nest or Postgres. `pageSize` is accepted as an alias because the page's
// wording uses it; an explicit `limit` wins when both arrive.

import { z } from "zod";
import type { ChangeQuery } from "../domain.ts";
import { createZodDto } from "./zod-dto.ts";

const digits = z.string().regex(/^\d+$/, "必须是整数");

export const ChangeQuerySchema = z.object({
  actor: z.string().max(200).optional().describe("操作人（模糊匹配）"),
  targetType: z.string().max(64).optional().describe("对象类型，如 role_rules"),
  action: z.string().max(32).optional().describe("动作，如 update / revoke"),
  from: digits.optional().describe("起始时间（epoch ms，含）"),
  to: digits.optional().describe("结束时间（epoch ms，含）"),
  page: digits.optional().describe("页码，从 1 开始"),
  limit: digits.optional().describe("每页条数，默认 20，上限 200"),
  pageSize: digits.optional().describe("limit 的别名"),
});

export class ChangeQueryDto extends createZodDto(ChangeQuerySchema) {}

/** The wire shape (all strings) before clamping into `ChangeQuery`. */
export type ChangeQueryInput = z.input<typeof ChangeQuerySchema>;

const DEFAULT_LIMIT = 20;
// 200 matches the old endpoint's ceiling and the tool catalog's override
// lookup (`useChanges("tool_override", 200)`); lowering it would silently
// truncate the set the catalog derives overrides from.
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
 * Zod already rejected malformed values; this clamps the numbers so a caller
 * cannot request 10 000 rows or page 0, and normalises whitespace-only filters
 * to "unset" (an empty string would otherwise match every actor).
 */
export function parseChangeQuery(dto: ChangeQueryInput): ChangeQuery {
  const limit = dto.limit ?? dto.pageSize;
  return {
    filters: {
      actor: text(dto.actor),
      targetType: text(dto.targetType),
      action: text(dto.action),
      from: dto.from === undefined ? undefined : numberOr(dto.from, 0),
      to: dto.to === undefined ? undefined : numberOr(dto.to, 0),
    },
    page: Math.max(1, Math.floor(numberOr(dto.page, 1))),
    limit: Math.min(MAX_LIMIT, Math.max(1, Math.floor(numberOr(limit, DEFAULT_LIMIT)))),
  };
}
