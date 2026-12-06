import { Controller, Get, HttpCode, HttpStatus, Inject, Res } from "@nestjs/common";
import { ApiOkResponse, ApiServiceUnavailableResponse, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { eventLoopStats } from "../common/event-loop.ts";
import type { GovernanceState } from "../governance/state.ts";
import { GOVERNANCE_STATE } from "../governance/tokens.ts";
import { HealthRepository } from "../repositories/health-repository.ts";

@ApiTags("Health")
@Controller("api")
export class HealthController {
  constructor(
    private readonly health: HealthRepository,
    @Inject(GOVERNANCE_STATE) private readonly state: GovernanceState,
  ) {}

  // Uptime probes carry no credential and reveal nothing sensitive, so this
  // route is deliberately unguarded.
  @Get("health")
  @ApiOkResponse({ description: "数据库可查询" })
  @ApiServiceUnavailableResponse({ description: "数据库不可查询" })
  async healthz(@Res() res: Response): Promise<void> {
    const ok = await this.health.ping();
    res
      .status(ok ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE)
      .json({ ok, db: ok ? "ok" : "error" });
  }

  @Get("metrics")
  @HttpCode(HttpStatus.OK)
  metrics(): Record<string, unknown> {
    return {
      ok: true,
      uptimeS: Math.round(process.uptime()),
      eventLoop: eventLoopStats(),
      sessions: this.state.activeSessions(),
      timestamp: Date.now(),
    };
  }
}
