// Breaker query contracts.
//
// `GET /api/breaker-state` has no input. The event history is paged and
// filtered, so its parameters are validated here and clamped by the pure
// `parseBreakerEventQuery` — that split keeps the range rules testable without
// Nest or Postgres, the same shape audit/changes use.
//
// `state` filters the transition's TARGET state (`to_state`), which is what the
// table column shows: an `open` event is "熔断", a `closed` event is a recovery.

import { z } from "zod";
import type { BreakerEventQuery } from "../domain.ts";
import { createZodDto } from "./zod-dto.ts";

const digits = z.string().regex(/^\d+$/, "必须是整数");

export const BreakerEventQuerySchema = z.object({
  upstream: z.string().max(200).optional().describe("上游名（精确匹配）"),
  state: z
    .enum(["closed", "half-open", "open"])
    .optional()
    .describe("目标状态（事件迁移的 to_state）"),
  from: digits.optional().describe("起始时间（epoch ms，含）"),
  to: digits.optional().describe("结束时间（epoch ms，含）"),
  page: digits.optional().describe("页码，从 1 开始"),
  limit: digits.optional().describe("每页条数，默认 20，上限 200"),
});

export class BreakerEventQueryDto extends createZodDto(BreakerEventQuerySchema) {}

/** The wire shape (all strings) before clamping into `BreakerEventQuery`. */
export type BreakerEventQueryInput = z.input<typeof BreakerEventQuerySchema>;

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

/** Zod already rejected malformed values; this only clamps numeric ranges. */
export function parseBreakerEventQuery(dto: BreakerEventQueryInput): BreakerEventQuery {
  return {
    filters: {
      upstream: text(dto.upstream),
      state: dto.state,
      from: dto.from === undefined ? undefined : numberOr(dto.from, 0),
      to: dto.to === undefined ? undefined : numberOr(dto.to, 0),
    },
    page: Math.max(1, Math.floor(numberOr(dto.page, 1))),
    limit: Math.min(MAX_LIMIT, Math.max(1, Math.floor(numberOr(dto.limit, DEFAULT_LIMIT)))),
  };
}
