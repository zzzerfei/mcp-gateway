import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { JwtGuard } from "../auth/guards.ts";
import { AuditRepository } from "../repositories/audit-repository.ts";
import { BreakerEventsService } from "../governance/breaker-events.service.ts";
import { ChangeLogService } from "../governance/change-log.service.ts";

@ApiTags("Audit")
@UseGuards(JwtGuard)
@Controller("api")
export class AuditController {
  constructor(
    private readonly audit: AuditRepository,
    private readonly changes: ChangeLogService,
    private readonly breakerEvents: BreakerEventsService,
  ) {}

  @Get("audit")
  list(@Query("limit") limit?: string) {
    return this.audit.recent(Number(limit) || 50);
  }

  @Get("changes")
  listChanges(@Query("targetType") targetType?: string, @Query("limit") limit?: string) {
    return this.changes.list({ targetType, limit: Number(limit) || 50 });
  }

  @Get("breaker-events")
  listBreakerEvents(@Query("limit") limit?: string) {
    return this.breakerEvents.list(Number(limit) || 50);
  }
}
