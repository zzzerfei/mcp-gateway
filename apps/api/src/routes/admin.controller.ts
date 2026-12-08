import {
  BadGatewayException,
  BadRequestException,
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
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { RequireCapability, RolesGuard } from "../auth/authorization.ts";
import { CurrentUser } from "../auth/decorators.ts";
import { JwtGuard } from "../auth/guards.ts";
import type { TokenPayload } from "../auth/auth.service.ts";
import { RbacService } from "../auth/rbac.service.ts";
import type { ServiceResult } from "../common/errors.ts";
import type { Caller, UpstreamRecord } from "../domain.ts";
import { ToolRegistryService } from "../gateway/registry.service.ts";
import { GatewayRouterService } from "../gateway/router.service.ts";
import { AuditService } from "../governance/audit.service.ts";
import {
  type RegisterUpstreamResult,
  type TestUpstreamResult,
  UpstreamAdminService,
} from "../gateway/upstream-admin.service.ts";
import { ChangeLogService } from "../governance/change-log.service.ts";
import type { GovernanceState } from "../governance/state.ts";
import { GOVERNANCE_STATE } from "../governance/tokens.ts";
import {
  CallToolDto,
  CallToolResultDto,
  OverrideToolDto,
  PreviewRulesDto,
  RegisterUpstreamDto,
  RegisterUpstreamResultDto,
  TestUpstreamDto,
  TestUpstreamResultDto,
  UpstreamSummaryDto,
} from "../schemas/admin.ts";

const LIST_CHANGED = { jsonrpc: "2.0", method: "notifications/tools/list_changed" };

@ApiTags("Admin")
@UseGuards(JwtGuard, RolesGuard)
@Controller("api")
export class AdminController {
  constructor(
    private readonly registry: ToolRegistryService,
    private readonly rbac: RbacService,
    private readonly changes: ChangeLogService,
    private readonly upstreamAdmin: UpstreamAdminService,
    private readonly router: GatewayRouterService,
    private readonly audit: AuditService,
    @Inject(GOVERNANCE_STATE) private readonly state: GovernanceState,
  ) {}

  @Get("tools")
  @RequireCapability("tools:read")
  tools(): Array<{ name: string; description: string; inputSchema: unknown }> {
    return this.registry.listFor(new Set(this.registry.allToolNames()));
  }

  // The console's tool playground. It goes through the same governance chain as
  // /mcp, but the identity comes from the console JWT instead of an API key;
  // a negative keyId keeps the rate-limit bucket from colliding with real keys.
  @Post("tools/:name/call")
  @RequireCapability("tools:call")
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({
    type: CallToolResultDto,
    description: "工具调用结果；错误以 isError + errorCode 返回",
  })
  async callTool(
    @Param("name") name: string,
    @Body() dto: CallToolDto,
    @CurrentUser() user: TokenPayload,
  ): Promise<{
    content: unknown;
    isError: boolean;
    errorCode: string | null;
    requestId: string;
    durationMs: number;
  }> {
    const requestId = this.audit.newRequestId();
    const startedAt = Date.now();
    // /mcp loads rules during initialize; a console call can be the first
    // request for this role, so warm the same cache before routeCall.
    await this.rbac.loadRules(user.toolRole);
    const caller: Caller = {
      keyId: -user.sub,
      userId: user.sub,
      keyPrefix: "console",
      userName: user.email,
      toolRole: user.toolRole,
      profile: "console",
    };
    const result = await this.router.routeCall(name, dto.arguments, caller, {
      requestId,
      channel: "console",
      clientInfo: `console:${user.email}`,
    });
    return {
      content: result.content ?? [],
      isError: result.isError ?? false,
      errorCode: result.errorCode ?? null,
      requestId,
      durationMs: Date.now() - startedAt,
    };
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
  @ApiOkResponse({
    type: UpstreamSummaryDto,
    isArray: true,
    description: "上游读模型：健康三轴中的 lastStatus / lastError / lastCheckedAt 与 hasHeaders",
  })
  upstreams(): Promise<UpstreamRecord[]> {
    return this.upstreamAdmin.list();
  }

  @Post("upstreams")
  @RequireCapability("upstreams:write")
  @HttpCode(HttpStatus.CREATED)
  @ApiCreatedResponse({ type: RegisterUpstreamResultDto, description: "注册或编辑上游并同步工具" })
  async register(
    @Body() dto: RegisterUpstreamDto,
    @CurrentUser() user: TokenPayload,
  ): Promise<RegisterUpstreamResult> {
    const result = await this.upstreamAdmin.register(
      { name: dto.name, url: dto.url, sensitivity: dto.sensitivity, headers: dto.headers },
      user.email,
    );
    if (!result.ok) throw upstreamFailure(result, "上游不可达或响应非法");
    this.state.broadcast("message", LIST_CHANGED);
    return result.value;
  }

  /** Validates a candidate upstream without replacing the snapshot or logging a change. */
  @Post("upstreams/test")
  @RequireCapability("upstreams:write")
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: TestUpstreamResultDto, description: "测试连接：工具数与耗时" })
  async testConnection(@Body() dto: TestUpstreamDto): Promise<TestUpstreamResult> {
    const result = await this.upstreamAdmin.testConnection({
      name: dto.name,
      url: dto.url,
      headers: dto.headers,
    });
    if (!result.ok) throw upstreamFailure(result, "上游不可达或响应非法");
    return result.value;
  }

  @Delete("upstreams/:name")
  @RequireCapability("upstreams:write")
  @HttpCode(HttpStatus.OK)
  async disable(
    @Param("name") name: string,
    @CurrentUser() user: TokenPayload,
  ): Promise<{ ok: boolean }> {
    const result = await this.upstreamAdmin.disable(name, user.email);
    if (result.ok) this.state.broadcast("message", LIST_CHANGED);
    return { ok: result.ok };
  }
}

/** The controller is the only layer that turns a service reason into a status. */
function upstreamFailure(
  result: Extract<ServiceResult<unknown>, { ok: false }>,
  unavailableText: string,
): Error {
  if (result.reason === "forbidden") {
    return new ForbiddenException(result.message ?? "出站地址被拒绝");
  }
  if (result.reason === "invalid") {
    return new BadRequestException(result.message ?? "配置不合法");
  }
  return new BadGatewayException(unavailableText);
}
