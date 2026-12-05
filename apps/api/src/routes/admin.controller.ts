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
import { JwtGuard } from "../auth/guards.ts";
import { RbacService } from "../auth/rbac.service.ts";
import { ErrorCode, GatewayToolError } from "../common/errors.ts";
import type { UpstreamRecord } from "../domain.ts";
import { ToolRegistryService, type ToolDef } from "../gateway/registry.service.ts";
import { checkUpstreamUrlResolved } from "../gateway/ssrf.ts";
import { RegistryRepository } from "../repositories/registry-repository.ts";
import type { OverrideToolDto, PreviewRulesDto, RegisterUpstreamDto } from "../schemas/admin.ts";

@ApiTags("Admin")
@UseGuards(JwtGuard)
@Controller("api")
export class AdminController {
  constructor(
    private readonly registryRepo: RegistryRepository,
    private readonly registry: ToolRegistryService,
    private readonly rbac: RbacService,
  ) {}

  @Get("tools")
  tools(): Array<{ name: string; description: string; inputSchema: unknown }> {
    return this.registry.listFor(new Set(this.registry.allToolNames()));
  }

  @Post("tools/:name/override")
  @HttpCode(HttpStatus.OK)
  async override(
    @Param("name") name: string,
    @Body() dto: OverrideToolDto,
  ): Promise<{ ok: boolean }> {
    return { ok: await this.registry.applyOverride(name, dto) };
  }

  // Preview uses the same first-match decision function as list/call, with a
  // fresh regex cache, so it cannot pollute the live allowedSet cache.
  @Post("rbac/preview")
  @HttpCode(HttpStatus.OK)
  preview(@Body() dto: PreviewRulesDto): string[] {
    return [...this.rbac.computeWithRules(dto.rules, this.registry.allToolNames())].sort();
  }

  @Get("upstreams")
  upstreams(): Promise<UpstreamRecord[]> {
    return this.registryRepo.listUpstreams();
  }

  @Post("upstreams")
  @HttpCode(HttpStatus.CREATED)
  async register(@Body() dto: RegisterUpstreamDto): Promise<{ name: string; tools: number }> {
    const policy = {
      mode:
        ((await this.registryRepo.getSetting("outbound.mode")) ?? "blocklist") === "allowlist"
          ? ("allowlist" as const)
          : ("blocklist" as const),
      allowedCidrs: parseCidrs(await this.registryRepo.getSetting("outbound.allowedCidrs")),
      allowPrivateCidrs: parseCidrs(
        await this.registryRepo.getSetting("outbound.allowPrivateCidrs"),
      ),
    };
    const safe = await checkUpstreamUrlResolved(dto.url, policy);
    if (!safe.ok) throw new GatewayToolError(ErrorCode.FORBIDDEN, safe.reason ?? "出站地址被拒绝");

    const response = await fetch(dto.url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok)
      throw new GatewayToolError(ErrorCode.UPSTREAM_ERROR, `上游 HTTP ${response.status}`);
    const payload = (await response.json()) as { result?: { tools?: ToolDef[] } };

    await this.registryRepo.upsertUpstream(dto.name, dto.url, dto.sensitivity);
    await this.registry.refreshUpstream(dto.name, payload.result?.tools ?? [], dto.sensitivity);
    return { name: dto.name, tools: payload.result?.tools?.length ?? 0 };
  }
}

function parseCidrs(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value)
      ? value.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}
