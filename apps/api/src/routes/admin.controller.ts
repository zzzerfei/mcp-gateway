import {
  BadGatewayException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  UseGuards,
} from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { encryptJson } from "../auth/crypto.ts";
import { RequireCapability, RolesGuard } from "../auth/authorization.ts";
import { CurrentUser } from "../auth/decorators.ts";
import { JwtGuard } from "../auth/guards.ts";
import type { TokenPayload } from "../auth/auth.service.ts";
import { RbacService } from "../auth/rbac.service.ts";
import { ErrorCode, GatewayToolError } from "../common/errors.ts";
import { type AppConfig, CONFIG } from "../config.ts";
import type { UpstreamRecord } from "../domain.ts";
import { ToolRegistryService, type ToolDef } from "../gateway/registry.service.ts";
import { UpstreamClientService } from "../gateway/upstream-client.service.ts";
import { ChangeLogService } from "../governance/change-log.service.ts";
import type { GovernanceState } from "../governance/state.ts";
import { GOVERNANCE_STATE } from "../governance/tokens.ts";
import { RegistryRepository } from "../repositories/registry-repository.ts";
import type { OverrideToolDto, PreviewRulesDto, RegisterUpstreamDto } from "../schemas/admin.ts";

const LIST_CHANGED = { jsonrpc: "2.0", method: "notifications/tools/list_changed" };

@ApiTags("Admin")
@UseGuards(JwtGuard, RolesGuard)
@Controller("api")
export class AdminController {
  constructor(
    private readonly registryRepo: RegistryRepository,
    private readonly registry: ToolRegistryService,
    private readonly rbac: RbacService,
    private readonly changes: ChangeLogService,
    private readonly upstreamClient: UpstreamClientService,
    @Inject(CONFIG) private readonly config: AppConfig,
    @Inject(GOVERNANCE_STATE) private readonly state: GovernanceState,
  ) {}

  @Get("tools")
  @RequireCapability("tools:read")
  tools(): Array<{ name: string; description: string; inputSchema: unknown }> {
    return this.registry.listFor(new Set(this.registry.allToolNames()));
  }

  @Post("tools/:name/override")
  @RequireCapability("tools:write")
  @HttpCode(HttpStatus.OK)
  async override(
    @Param("name") name: string,
    @Body() dto: OverrideToolDto,
    @CurrentUser() user: TokenPayload,
  ): Promise<{ ok: boolean }> {
    const before = this.registry.getOverride(name);
    const ok = await this.registry.applyOverride(name, dto);
    if (ok) {
      await this.changes.record({
        ts: Date.now(),
        actor: user.email,
        actorIp: "",
        targetType: "tool_override",
        targetId: name,
        action: "update",
        before: before ?? null,
        after: dto,
        diffSummary: `override ${name}`,
      });
      this.state.broadcast("message", LIST_CHANGED);
    }
    return { ok };
  }

  @Post("rbac/preview")
  @RequireCapability("rbac:read")
  @HttpCode(HttpStatus.OK)
  preview(@Body() dto: PreviewRulesDto): string[] {
    return [...this.rbac.computeWithRules(dto.rules, this.registry.allToolNames())].sort();
  }

  @Get("upstreams")
  @RequireCapability("upstreams:read")
  upstreams(): Promise<UpstreamRecord[]> {
    return this.registryRepo.listUpstreams();
  }

  @Post("upstreams")
  @RequireCapability("upstreams:write")
  @HttpCode(HttpStatus.CREATED)
  async register(
    @Body() dto: RegisterUpstreamDto,
    @CurrentUser() user: TokenPayload,
  ): Promise<{ name: string; tools: number }> {
    let tools: ToolDef[];
    try {
      tools = await this.upstreamClient.listTools(dto.url, dto.headers ?? {});
    } catch (error) {
      if (error instanceof GatewayToolError && error.code === ErrorCode.FORBIDDEN) {
        throw new ForbiddenException(error.safeMessage);
      }
      throw new BadGatewayException("上游不可达或响应非法");
    }

    // undefined keeps existing headers; an explicit empty object clears them.
    const headersEnc =
      dto.headers === undefined
        ? undefined
        : Object.keys(dto.headers).length > 0
          ? encryptJson(this.config.encryptionSecret, dto.headers)
          : null;

    await this.registryRepo.upsertUpstream(dto.name, dto.url, dto.sensitivity, headersEnc);
    await this.upstreamClient.closeUpstream(dto.name);
    await this.registry.refreshUpstream(dto.name, tools, dto.sensitivity);
    await this.changes.record({
      ts: Date.now(),
      actor: user.email,
      actorIp: "",
      targetType: "upstream",
      targetId: dto.name,
      action: "create",
      before: null,
      after: { name: dto.name, url: dto.url, tools: tools.length },
      diffSummary: `register ${dto.name}`,
    });
    this.state.broadcast("message", LIST_CHANGED);
    return { name: dto.name, tools: tools.length };
  }

  @Delete("upstreams/:name")
  @RequireCapability("upstreams:write")
  @HttpCode(HttpStatus.OK)
  async disable(
    @Param("name") name: string,
    @CurrentUser() user: TokenPayload,
  ): Promise<{ ok: boolean }> {
    const existing = await this.registryRepo.upstreamByName(name);
    if (!existing) return { ok: false };
    await this.registryRepo.setUpstreamEnabled(name, false);
    await this.registry.removeUpstream(name);
    await this.upstreamClient.closeUpstream(name);
    await this.changes.record({
      ts: Date.now(),
      actor: user.email,
      actorIp: "",
      targetType: "upstream",
      targetId: name,
      action: "disable",
      before: existing,
      after: { ...existing, enabled: false },
      diffSummary: `disable ${name}`,
    });
    this.state.broadcast("message", LIST_CHANGED);
    return { ok: true };
  }
}
