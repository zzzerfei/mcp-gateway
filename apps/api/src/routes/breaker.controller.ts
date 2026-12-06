import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { JwtGuard } from "../auth/guards.ts";
import { BreakerEventsService } from "../governance/breaker-events.service.ts";
import { BreakerService } from "../governance/breaker.service.ts";
import { BreakerEventQueryDto, parseBreakerEventQuery } from "../schemas/breaker.ts";

// The ops page reads breaker runtime state here and paged history next to it.
// Both live on one controller because they describe the same object; the write
// path is the router chain, not this controller.
@ApiTags("Breaker")
@UseGuards(JwtGuard)
@Controller("api")
export class BreakerController {
  constructor(
    private readonly breaker: BreakerService,
    private readonly events: BreakerEventsService,
  ) {}

  @Get("breaker-state")
  state() {
    return this.breaker.listState();
  }

  @Get("breaker-events")
  listEvents(@Query() query: BreakerEventQueryDto) {
    return this.events.list(parseBreakerEventQuery(query));
  }
}
