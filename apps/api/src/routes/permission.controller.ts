import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { RequireCapability, RolesGuard } from "../auth/authorization.ts";
import { CurrentUser } from "../auth/decorators.ts";
import { JwtGuard } from "../auth/guards.ts";
import type { TokenPayload } from "../auth/auth.service.ts";
import { RegistryRepository } from "../repositories/registry-repository.ts";
import { PermissionService } from "../governance/permission.service.ts";
import { RolePreviewDto, SaveRulesDto, RollbackDto } from "../schemas/admin.ts";

@ApiTags("Permissions")
@UseGuards(JwtGuard, RolesGuard)
@Controller("api")
export class PermissionController {
  constructor(
    private readonly permissions: PermissionService,
    private readonly repo: RegistryRepository,
  ) {}

  @Get("permissions/matrix")
  @RequireCapability("rbac:read")
  matrix(@Query("upstream") upstream?: string) {
    return this.permissions.matrix(upstream);
  }

  @Get("roles")
  @RequireCapability("roles:read")
  roles() {
    return this.repo.listRoles();
  }

  @Get("roles/:name/rules")
  @RequireCapability("rbac:read")
  rules(@Param("name") name: string) {
    return this.repo.roleRulesWithMeta(name);
  }

  // dryRun never writes: the preview uses computeWithRules, the same
  // first-match function as list/call, so "preview is what you get" holds.
  @Put("roles/:name/rules")
  @RequireCapability("rbac:write")
  @HttpCode(HttpStatus.OK)
  async saveRules(
    @Param("name") name: string,
    @Body() dto: SaveRulesDto,
    @CurrentUser() user: TokenPayload,
  ): Promise<unknown> {
    const result = await this.permissions.saveRules(name, dto.rules, dto.dryRun, user.email, "");
    return result.ok ? { ok: true, ...result.value } : { ok: false, reason: result.reason };
  }

  @Post("permissions/preview")
  @RequireCapability("rbac:read")
  @HttpCode(HttpStatus.OK)
  preview(@Body() dto: RolePreviewDto) {
    return this.permissions.preview(dto.role, dto.rules);
  }

  @Post("roles/:name/rules/rollback")
  @RequireCapability("rbac:write")
  @HttpCode(HttpStatus.OK)
  async rollback(
    @Param("name") name: string,
    @Body() dto: RollbackDto,
    @CurrentUser() user: TokenPayload,
  ): Promise<unknown> {
    const result = await this.permissions.rollback(name, dto.changeId, user.email, "");
    return result.ok ? { ok: true, ...result.value } : { ok: false, reason: result.reason };
  }
}
