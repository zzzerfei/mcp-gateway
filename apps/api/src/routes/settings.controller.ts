import { Body, Controller, Get, Param, Put, UseGuards } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { RequireCapability, RolesGuard } from "../auth/authorization.ts";
import { CurrentUser } from "../auth/decorators.ts";
import { JwtGuard } from "../auth/guards.ts";
import type { TokenPayload } from "../auth/auth.service.ts";
import { SettingsService } from "../governance/settings.service.ts";
import { SettingsUpdateDto } from "../schemas/admin.ts";

@ApiTags("Settings")
@UseGuards(JwtGuard, RolesGuard)
@Controller("api/settings")
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  @RequireCapability("settings:read")
  list() {
    return this.settings.list();
  }

  @Put(":key")
  @RequireCapability("settings:write")
  async set(
    @Param("key") key: string,
    @Body() dto: SettingsUpdateDto,
    @CurrentUser() user: TokenPayload,
  ): Promise<unknown> {
    const result = await this.settings.set(key, dto.value, user.email, "");
    return result.ok ? { ok: true } : { ok: false, reason: result.reason };
  }
}
