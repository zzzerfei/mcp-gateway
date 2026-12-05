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
import type { IssueKeyDto, RotateKeyDto } from "../schemas/keys.ts";

@ApiTags("Keys")
@UseGuards(JwtGuard)
@Controller("api/keys")
export class KeysController {
  constructor(private readonly keys: ApiKeyService) {}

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
    return this.keys.issue({
      userId: user.sub,
      userName: user.email,
      name: dto.name,
      toolRole: dto.toolRole,
      expiresAt: dto.expiresInDays ? Date.now() + dto.expiresInDays * 86_400_000 : null,
      createdBy: user.email,
    });
  }

  @Post(":id/revoke")
  @HttpCode(HttpStatus.OK)
  async revoke(@Param("id") id: string): Promise<{ ok: boolean }> {
    const result = await this.keys.revoke(Number(id), "manual");
    return { ok: result.ok };
  }

  @Post(":id/rotate")
  @HttpCode(HttpStatus.OK)
  async rotate(
    @Param("id") id: string,
    @Body() dto: RotateKeyDto,
  ): Promise<{ raw: string; key: ApiKeyRecord } | null> {
    return this.keys.rotate(Number(id), dto.graceMs);
  }
}
