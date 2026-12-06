import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Patch,
  Post,
  UseGuards,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { TokenPayload } from "../auth/auth.service.ts";
import { RequireCapability, RolesGuard } from "../auth/authorization.ts";
import { CurrentUser } from "../auth/decorators.ts";
import { JwtGuard } from "../auth/guards.ts";
import { UserService } from "../auth/user.service.ts";
import type { FailureReason } from "../common/errors.ts";
import type { UserListItem } from "../domain.ts";
import { ChangeLogService } from "../governance/change-log.service.ts";
import { IdentityRepository } from "../repositories/identity-repository.ts";
import { CreateUserDto, UpdateUserDto } from "../schemas/users.ts";

@ApiTags("Users")
@UseGuards(JwtGuard, RolesGuard)
@Controller("api/users")
export class UsersController {
  constructor(
    private readonly users: UserService,
    private readonly repo: IdentityRepository,
    private readonly changes: ChangeLogService,
  ) {}

  @Get()
  @RequireCapability("users:read")
  async list(@CurrentUser() user: TokenPayload): Promise<UserListItem[]> {
    const result = await this.users.list(user);
    if (!result.ok) throwForFailure(result.reason);
    return result.value;
  }

  @Post()
  @RequireCapability("users:write")
  @HttpCode(HttpStatus.CREATED)
  async invite(
    @CurrentUser() user: TokenPayload,
    @Body() dto: CreateUserDto,
  ): Promise<UserListItem> {
    const result = await this.users.invite(user, dto);
    if (!result.ok) throwForFailure(result.reason);
    await this.changes.record({
      ts: Date.now(),
      actor: user.email,
      actorIp: "",
      targetType: "user",
      targetId: String(result.value.id),
      action: "create",
      before: null,
      after: {
        email: result.value.email,
        adminRole: result.value.adminRole,
        toolRole: result.value.toolRole,
        kind: result.value.kind,
      },
      diffSummary: `invite ${result.value.email}`,
    });
    return result.value;
  }

  @Patch(":id")
  @RequireCapability("users:write")
  @HttpCode(HttpStatus.OK)
  async update(
    @Param("id") id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() user: TokenPayload,
  ): Promise<UserListItem> {
    const before = await this.repo.findUserById(Number(id));
    const result = await this.users.update(user, Number(id), dto);
    if (!result.ok) throwForFailure(result.reason);
    await this.changes.record({
      ts: Date.now(),
      actor: user.email,
      actorIp: "",
      targetType: "user",
      targetId: id,
      action: "update",
      before: before
        ? {
            adminRole: before.adminRole,
            toolRole: before.toolRole,
            status: before.status,
          }
        : null,
      after: {
        adminRole: result.value.adminRole,
        toolRole: result.value.toolRole,
        status: result.value.status,
      },
      diffSummary: `update user ${result.value.email}`,
    });
    return result.value;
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
