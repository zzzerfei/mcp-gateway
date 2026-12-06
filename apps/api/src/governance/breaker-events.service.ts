import { Injectable } from "@nestjs/common";
import type { BreakerEventPage, BreakerEventQuery, BreakerEventRecord } from "../domain.ts";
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

  /**
   * List and count share one filter object, so the pager's total can never
   * describe a different set than the rows on screen.
   */
  async list(query: BreakerEventQuery): Promise<BreakerEventPage> {
    const [items, total] = await Promise.all([
      this.repo.listBreakerEvents(query),
      this.repo.countBreakerEvents(query.filters),
    ]);
    return { items, total, page: query.page, limit: query.limit };
  }

  latestByUpstream(): Promise<Map<string, BreakerEventRecord>> {
    return this.repo.latestBreakerEvents();
  }
}
