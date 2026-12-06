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
  Post,
  UseGuards,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { ApiKeyService } from "../auth/apikey.service.ts";
import type { TokenPayload } from "../auth/auth.service.ts";
import { RequireCapability, RolesGuard } from "../auth/authorization.ts";
import { CurrentUser } from "../auth/decorators.ts";
import { JwtGuard } from "../auth/guards.ts";
import type { FailureReason } from "../common/errors.ts";
import type { ApiKeyRecord, ManagedApiKeyRecord } from "../domain.ts";
import { ChangeLogService } from "../governance/change-log.service.ts";
import { IssueKeyDto, RevokeKeyDto, RotateKeyDto } from "../schemas/keys.ts";

@ApiTags("Keys")
@UseGuards(JwtGuard, RolesGuard)
@Controller("api/keys")
export class KeysController {
  constructor(
    private readonly keys: ApiKeyService,
    private readonly changes: ChangeLogService,
  ) {}

  // The list returned by the repository never contains a keyHash: the admin
  // console cannot echo a credential back even by mistake.
  @Get()
  @RequireCapability("keys:read")
  async list(@CurrentUser() user: TokenPayload): Promise<ManagedApiKeyRecord[]> {
    const result = await this.keys.listKeys(user);
    if (!result.ok) throwForFailure(result.reason);
    return result.value;
  }

  @Post()
  @RequireCapability("keys:issue")
  @HttpCode(HttpStatus.CREATED)
  async issue(
    @CurrentUser() user: TokenPayload,
    @Body() dto: IssueKeyDto,
  ): Promise<{ raw: string; key: ApiKeyRecord }> {
    const result = await this.keys.issueKey(user, {
      userId: dto.userId,
      name: dto.name,
      toolRole: dto.toolRole,
      expiresAt: dto.expiresInDays ? Date.now() + dto.expiresInDays * 86_400_000 : null,
    });
    if (!result.ok) throwForFailure(result.reason);
    const issued = result.value;
    await this.changes.record({
      ts: Date.now(),
      actor: user.email,
      actorIp: "",
      targetType: "api_key",
      targetId: String(issued.key.id),
      action: "create",
      before: null,
      after: { name: dto.name, toolRole: dto.toolRole, keyPrefix: issued.key.keyPrefix },
      diffSummary: `issue ${dto.name}`,
    });
    return issued;
  }

  @Post(":id/revoke")
  @RequireCapability("keys:revoke")
  @HttpCode(HttpStatus.OK)
  async revoke(
    @Param("id") id: string,
    @Body() dto: RevokeKeyDto,
    @CurrentUser() user: TokenPayload,
  ): Promise<{ ok: true }> {
    const result = await this.keys.revokeKey(user, Number(id), dto.reason);
    if (!result.ok) throwForFailure(result.reason);
    await this.changes.record({
      ts: Date.now(),
      actor: user.email,
      actorIp: "",
      targetType: "api_key",
      targetId: id,
      action: "revoke",
      before: null,
      after: { revoked: true, reason: dto.reason },
      diffSummary: `revoke key #${id} (${dto.reason})`,
    });
    return { ok: true };
  }

  @Post(":id/rotate")
  @RequireCapability("keys:rotate")
  @HttpCode(HttpStatus.OK)
  async rotate(
    @Param("id") id: string,
    @Body() dto: RotateKeyDto,
    @CurrentUser() user: TokenPayload,
  ): Promise<{ raw: string; key: ApiKeyRecord }> {
    const result = await this.keys.rotateKey(user, Number(id), dto.graceMs);
    if (!result.ok) throwForFailure(result.reason);
    await this.changes.record({
      ts: Date.now(),
      actor: user.email,
      actorIp: "",
      targetType: "api_key",
      targetId: id,
      action: "update",
      before: null,
      after: { graceMs: dto.graceMs },
      diffSummary: `rotate key #${id}`,
    });
    return result.value;
  }
}

/**
 * The service expresses "not found / forbidden / conflict" as normal results;
 * only this HTTP layer knows what status each one means.
 */
function throwForFailure(reason: FailureReason): never {
  switch (reason) {
    case "forbidden":
      throw new ForbiddenException("无权限");
    case "not_found":
      throw new NotFoundException("不存在");
    case "conflict":
      throw new ConflictException("目标用户不可用");
    default:
      throw new BadRequestException("请求不合法");
  }
}
