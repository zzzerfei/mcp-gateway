import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { RequireCapability, RolesGuard } from "../auth/authorization.ts";
import { JwtGuard } from "../auth/guards.ts";
import { StatisticsService } from "../governance/statistics.service.ts";

@ApiTags("Stats")
@UseGuards(JwtGuard, RolesGuard)
@Controller("api/stats")
export class StatsController {
  constructor(private readonly stats: StatisticsService) {}

  @Get("overview")
  @RequireCapability("stats:read")
  overview(@Query("days") days?: string) {
    return this.stats.overview(Number(days) || 7);
  }

  @Get("timeseries")
  @RequireCapability("stats:read")
  timeseries(@Query("days") days?: string, @Query("bucket") bucket?: string) {
    return this.stats.timeseries(Number(days) || 7, bucket === "day" ? "day" : "hour");
  }
}
