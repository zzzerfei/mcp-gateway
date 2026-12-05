import { Injectable } from "@nestjs/common";
import type { BreakerEventRecord } from "../domain.ts";
import { GovernanceRepository } from "../repositories/governance-repository.ts";

export interface BreakerTransition {
  from: string;
  to: string;
  reason: string;
}

@Injectable()
export class BreakerEventsService {
  constructor(private readonly repo: GovernanceRepository) {}

  async record(upstream: string, transition: BreakerTransition): Promise<void> {
    await this.repo.insertBreakerEvent({
      ts: Date.now(),
      upstream,
      from: transition.from,
      to: transition.to,
      reason: transition.reason,
    });
  }

  list(limit = 50): Promise<BreakerEventRecord[]> {
    return this.repo.listBreakerEvents(limit);
  }
}
