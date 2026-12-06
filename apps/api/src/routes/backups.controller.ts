import {
  Controller,
  Get,
  Post,
  Query,
  ServiceUnavailableException,
  UseGuards,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { RequireCapability, RolesGuard } from "../auth/authorization.ts";
import { CurrentUser } from "../auth/decorators.ts";
import { JwtGuard } from "../auth/guards.ts";
import type { TokenPayload } from "../auth/auth.service.ts";
import { BackupService } from "../governance/backup.service.ts";
import { BackupQueryDto, parseBackupQuery } from "../schemas/backups.ts";

// Manual backup only: the Dec 5 spec puts the backup cron out of scope, so
// there is no schedule field and no "next run" endpoint to promise one.
@ApiTags("Backups")
@UseGuards(JwtGuard, RolesGuard)
@Controller("api/backups")
export class BackupsController {
  constructor(private readonly backups: BackupService) {}

  @Get()
  @RequireCapability("backups:read")
  list(@Query() query: BackupQueryDto) {
    return this.backups.list(parseBackupQuery(query));
  }

  @Post()
  @RequireCapability("backups:write")
  async create(@CurrentUser() user: TokenPayload) {
    const result = await this.backups.createManual(user.email);
    if (!result.ok) {
      // The failed attempt is already recorded; the stderr detail is in the
      // service log because the table has no error column.
      throw new ServiceUnavailableException("备份失败，详见服务日志");
    }
    return result.value;
  }
}
