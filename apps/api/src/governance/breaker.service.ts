import { Inject, Injectable } from "@nestjs/common";
import type { BreakerStateEntry, BreakerStateResponse } from "../domain.ts";
import { RegistryRepository } from "../repositories/registry-repository.ts";
import { BreakerEventsService } from "./breaker-events.service.ts";
import {
  BREAKER_COOLDOWN_MS,
  BREAKER_FAILURE_THRESHOLD,
  type BreakerStateName,
  type GovernanceState,
} from "./state.ts";
import { GOVERNANCE_STATE } from "./tokens.ts";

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

  /**
   * The ops page's read model. One entry per registered upstream — including
   * healthy ones — so the page never has to guess that "missing" means closed.
   * Everything comes from GovernanceState plus the persisted event history;
   * there is no second breaker store.
   */
  async listState(): Promise<BreakerStateResponse> {
    const upstreams = await this.registry.listUpstreams();
    const latest = await this.events.latestByUpstream();
    const now = Date.now();

    const items: BreakerStateEntry[] = upstreams.map((upstream) => {
      const snapshot = this.state.breakerSnapshot(upstream.name);
      const opened = snapshot.openedAt > 0;

      return {
        upstream: upstream.name,
        displayName: upstream.displayName || upstream.name,
        enabled: upstream.enabled,
        state: snapshot.state,
        consecutiveFailures: snapshot.fails,
        failureThreshold: BREAKER_FAILURE_THRESHOLD,
        openedAt: opened ? snapshot.openedAt : null,
        // The countdown only exists while open; half-open means the probe is
        // already allowed, and closed has no wait.
        retryAt:
          snapshot.state === "open" && opened ? snapshot.openedAt + BREAKER_COOLDOWN_MS : null,
        lastProbeAt: snapshot.lastProbeAt > 0 ? snapshot.lastProbeAt : null,
        lastEvent: latest.get(upstream.name) ?? null,
      };
    });

    return {
      threshold: BREAKER_FAILURE_THRESHOLD,
      cooldownMs: BREAKER_COOLDOWN_MS,
      generatedAt: now,
      items,
    };
  }
}
