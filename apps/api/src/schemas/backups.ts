// Backup history query contract.
//
// The list is paginated; there is deliberately no schedule parameter because
// the Dec 5 spec puts the backup cron out of scope. A manual POST takes no body.

import { z } from "zod";
import type { BackupQuery } from "../domain.ts";
import { createZodDto } from "./zod-dto.ts";

const digits = z.string().regex(/^\d+$/, "必须是整数");

export const BackupQuerySchema = z.object({
  page: digits.optional().describe("页码，从 1 开始"),
  limit: digits.optional().describe("每页条数，默认 20，上限 200"),
});

export class BackupQueryDto extends createZodDto(BackupQuerySchema) {}

export type BackupQueryInput = z.input<typeof BackupQuerySchema>;

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 200;

function numberOr(value: string | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function parseBackupQuery(dto: BackupQueryInput): BackupQuery {
  return {
    page: Math.max(1, Math.floor(numberOr(dto.page, 1))),
    limit: Math.min(MAX_LIMIT, Math.max(1, Math.floor(numberOr(dto.limit, DEFAULT_LIMIT)))),
  };
}
