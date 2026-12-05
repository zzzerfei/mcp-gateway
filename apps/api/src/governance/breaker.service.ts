import { Inject, Injectable } from "@nestjs/common";
import { RegistryRepository } from "../repositories/registry-repository.ts";
import { BreakerEventsService } from "./breaker-events.service.ts";
import { GOVERNANCE_STATE } from "./tokens.ts";
import type { BreakerStateName, GovernanceState } from "./state.ts";

export type FailureKind = "client-error" | "upstream-error";

@Injectable()
export class BreakerService {
  constructor(
    @Inject(GOVERNANCE_STATE) private readonly state: GovernanceState,
    private readonly events: BreakerEventsService,
    private readonly registry: RegistryRepository,
  ) {}

  isOpen(upstream: string): boolean {
    return this.state.isBreakerOpen(upstream);
  }

  snapshot(upstream: string): { state: BreakerStateName } {
    return { state: this.state.breakerState(upstream) };
  }

  async onFailure(
    upstream: string,
    reason: string,
    kind: FailureKind = "upstream-error",
  ): Promise<boolean> {
    const from = this.state.breakerState(upstream);
    const opened = this.state.onBreakerFailure(
      upstream,
      kind === "client-error" ? "client-error" : reason,
    );
    if (opened) await this.events.record(upstream, { from, to: "open", reason });
    return opened;
  }

  async onSuccess(upstream: string): Promise<boolean> {
    const from = this.state.breakerState(upstream);
    const recovered = this.state.onBreakerSuccess(upstream);
    if (recovered)
      await this.events.record(upstream, { from, to: "closed", reason: "tool_call_ok" });
    return recovered;
  }

  async snapshotAll(): Promise<Array<{ upstream: string; state: BreakerStateName }>> {
    const upstreams = await this.registry.listUpstreams();
    return upstreams.map((upstream) => ({
      upstream: upstream.name,
      state: this.state.breakerState(upstream.name),
    }));
  }
}
