import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { ApiKeyService } from "../auth/apikey.service.ts";
import type { TokenPayload } from "../auth/auth.service.ts";
import { CurrentUser } from "../auth/decorators.ts";
import { JwtGuard } from "../auth/guards.ts";
import type { ApiKeyRecord } from "../domain.ts";
import { ChangeLogService } from "../governance/change-log.service.ts";
import { IssueKeyDto, RevokeKeyDto, RotateKeyDto } from "../schemas/keys.ts";

@ApiTags("Keys")
@UseGuards(JwtGuard)
@Controller("api/keys")
export class KeysController {
  constructor(
    private readonly keys: ApiKeyService,
    private readonly changes: ChangeLogService,
  ) {}

  // The list returned by the repository never contains a keyHash: the admin
  // console cannot echo a credential back even by mistake.
  @Get()
  list(@CurrentUser() user: TokenPayload): Promise<ApiKeyRecord[]> {
    return this.keys.listForUser(user.sub);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async issue(
    @CurrentUser() user: TokenPayload,
    @Body() dto: IssueKeyDto,
  ): Promise<{ raw: string; key: ApiKeyRecord }> {
    const issued = await this.keys.issue({
      userId: user.sub,
      userName: user.email,
      name: dto.name,
      toolRole: dto.toolRole,
      expiresAt: dto.expiresInDays ? Date.now() + dto.expiresInDays * 86_400_000 : null,
      createdBy: user.email,
    });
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
  @HttpCode(HttpStatus.OK)
  async revoke(
    @Param("id") id: string,
    @Body() dto: RevokeKeyDto,
    @CurrentUser() user: TokenPayload,
  ): Promise<{ ok: boolean }> {
    const result = await this.keys.revoke(Number(id), dto.reason);
    if (result.ok) {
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
    }
    return { ok: result.ok };
  }

  @Post(":id/rotate")
  @HttpCode(HttpStatus.OK)
  async rotate(
    @Param("id") id: string,
    @Body() dto: RotateKeyDto,
    @CurrentUser() user: TokenPayload,
  ): Promise<{ raw: string; key: ApiKeyRecord } | null> {
    const rotated = await this.keys.rotate(Number(id), dto.graceMs);
    if (rotated) {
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
    }
    return rotated;
  }
}
