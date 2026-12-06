import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { TokenPayload } from "../auth/auth.service.ts";
import { RequireCapability, RolesGuard } from "../auth/authorization.ts";
import { CurrentUser } from "../auth/decorators.ts";
import { JwtGuard } from "../auth/guards.ts";
import { RoleService } from "../auth/role.service.ts";
import type { FailureReason } from "../common/errors.ts";
import type { RoleRecord } from "../domain.ts";
import { ChangeLogService } from "../governance/change-log.service.ts";
import { PermissionService } from "../governance/permission.service.ts";
import { RegistryRepository } from "../repositories/registry-repository.ts";
import { RolePreviewDto, SaveRulesDto, RollbackDto } from "../schemas/admin.ts";
import { CreateRoleDto } from "../schemas/roles.ts";

@ApiTags("Permissions")
@UseGuards(JwtGuard, RolesGuard)
@Controller("api")
export class PermissionController {
  constructor(
    private readonly permissions: PermissionService,
    private readonly roleService: RoleService,
    private readonly repo: RegistryRepository,
    private readonly changes: ChangeLogService,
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

  @Post("roles")
  @RequireCapability("roles:write")
  @HttpCode(HttpStatus.CREATED)
  async createRole(
    @Body() dto: CreateRoleDto,
    @CurrentUser() user: TokenPayload,
  ): Promise<RoleRecord> {
    const result = await this.roleService.create(user, dto);
    if (!result.ok) throwForFailure(result.reason);
    await this.changes.record({
      ts: Date.now(),
      actor: user.email,
      actorIp: "",
      targetType: "role",
      targetId: result.value.name,
      action: "create",
      before: null,
      after: { name: result.value.name, description: result.value.description },
      diffSummary: `create role ${result.value.name}`,
    });
    return result.value;
  }

  @Delete("roles/:name")
  @RequireCapability("roles:write")
  @HttpCode(HttpStatus.OK)
  async deleteRole(
    @Param("name") name: string,
    @CurrentUser() user: TokenPayload,
  ): Promise<{ ok: true }> {
    const result = await this.roleService.remove(user, name);
    if (!result.ok) throwForFailure(result.reason);
    await this.changes.record({
      ts: Date.now(),
      actor: user.email,
      actorIp: "",
      targetType: "role",
      targetId: name,
      action: "delete",
      before: { name },
      after: null,
      diffSummary: `delete role ${name}`,
    });
    return { ok: true };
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

function throwForFailure(reason: FailureReason): never {
  switch (reason) {
    case "forbidden":
      throw new ForbiddenException("无权限");
    case "not_found":
      throw new NotFoundException("不存在");
    case "conflict":
      throw new ConflictException("冲突");
    default:
      throw new BadRequestException("请求不合法");
  }
}
