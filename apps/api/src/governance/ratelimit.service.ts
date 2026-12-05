import { Inject, Injectable } from "@nestjs/common";
import { GOVERNANCE_STATE } from "./tokens.ts";
import type { GovernanceState, TokenResult } from "./state.ts";

const DEFAULT_QPM = 30;

// Token bucket rather than fixed window: agents call in bursts, and a bucket
// permits a short burst while still bounding the average rate.
@Injectable()
export class RateLimitService {
  constructor(@Inject(GOVERNANCE_STATE) private readonly state: GovernanceState) {}

  /** `rateQpm` override (from tool_overrides) wins over the default. */
  take(keyId: number, tool: string, rateQpm?: number | null, now?: number): TokenResult {
    const qpm = rateQpm && rateQpm > 0 ? rateQpm : DEFAULT_QPM;
    return this.state.takeToken(`${keyId}|${tool}`, qpm, qpm / 60, now);
  }
}
