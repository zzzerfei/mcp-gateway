import { Controller, Get, Query, Res, UseGuards } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { JwtGuard } from "../auth/guards.ts";
import { EXPORT_ROW_LIMIT, AuditQueryService } from "../governance/audit-query.service.ts";
import { BreakerEventsService } from "../governance/breaker-events.service.ts";
import { ChangeLogService } from "../governance/change-log.service.ts";
import { AuditQueryDto, parseAuditQuery } from "../schemas/audit.ts";
import { ChangeQueryDto, parseChangeQuery } from "../schemas/changes.ts";

@ApiTags("Audit")
@UseGuards(JwtGuard)
@Controller("api")
export class AuditController {
  constructor(
    private readonly auditQuery: AuditQueryService,
    private readonly changes: ChangeLogService,
    private readonly breakerEvents: BreakerEventsService,
  ) {}

  @Get("audit")
  list(@Query() query: AuditQueryDto) {
    return this.auditQuery.list(parseAuditQuery(query));
  }

  // Same filters as GET /api/audit, no pagination. Declared next to the list so
  // a future /audit/:id route cannot shadow it.
  @Get("audit/export")
  async export(@Query() query: AuditQueryDto, @Res() res: Response): Promise<void> {
    const result = await this.auditQuery.exportCsv(parseAuditQuery(query));
    if (!result.ok) {
      res.status(400).json({
        error: `导出超过 ${EXPORT_ROW_LIMIT} 行，请缩小时间范围`,
        reason: result.reason,
      });
      return;
    }

    res.setHeader("content-type", "text/csv; charset=utf-8");
    res.setHeader("content-disposition", `attachment; filename="${result.value.filename}"`);
    // Excel assumes the platform code page without a BOM; the header row and
    // the Chinese values would otherwise arrive as mojibake.
    res.status(200).send(`\uFEFF${result.value.csv}`);
  }

  // The ops page needs filters, an exact total and paging. Old callers (the
  // permissions save/rollback lookup and the tool catalog) keep working through
  // the `targetType` + `limit` subset they already send.
  @Get("changes")
  listChanges(@Query() query: ChangeQueryDto) {
    return this.changes.list(parseChangeQuery(query));
  }

  @Get("breaker-events")
  listBreakerEvents(@Query("limit") limit?: string) {
    return this.breakerEvents.list(Number(limit) || 50);
  }
}
