import { Injectable } from "@nestjs/common";

const MAX_SAMPLES_PER_UPSTREAM = 1000;

// A bounded in-memory metric sink for the governance chain. The point of the
// service is the p95 contract: a sorted quantile, never an AVG standing in for
// one (an average hides exactly the long tail we care about).
@Injectable()
export class MetricsService {
  private total = 0;
  private fails = 0;
  private readonly samples = new Map<string, number[]>();

  recordToolCall(upstream: string, ok: boolean, durationMs: number): void {
    this.total++;
    if (!ok) this.fails++;
    const list = this.samples.get(upstream) ?? [];
    list.push(Math.max(0, durationMs));
    if (list.length > MAX_SAMPLES_PER_UPSTREAM) list.shift();
    this.samples.set(upstream, list);
  }

  snapshot(): {
    total: number;
    fails: number;
    byUpstream: Array<{ upstream: string; count: number; p95Ms: number }>;
  } {
    const byUpstream = [...this.samples.entries()].map(([upstream, samples]) => {
      const sorted = [...samples].sort((a, b) => a - b);
      const index = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
      return { upstream, count: samples.length, p95Ms: sorted[index] ?? 0 };
    });
    return { total: this.total, fails: this.fails, byUpstream };
  }

  reset(): void {
    this.total = 0;
    this.fails = 0;
    this.samples.clear();
  }
}
