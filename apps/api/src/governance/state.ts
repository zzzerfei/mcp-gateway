import { randomUUID } from "node:crypto";
import type { Caller } from "../domain.ts";

export interface GovernanceSession {
  id: string;
  caller: Caller;
  protocolVersion: string;
  clientInfo: string;
  createdAt: number;
  lastSeenAt: number;
  sse?: { write: (event: string, data: unknown) => boolean; close: () => void } | null;
}

export interface TokenResult {
  ok: boolean;
  retryAfterMs: number;
}

export type BreakerStateName = "closed" | "open" | "half-open";

/**
 * The single seam through which business code touches mutable runtime state.
 * The phase-1 implementation is process-local Maps (same semantics as the
 * reference project); swapping in Redis later must not change any caller.
 */
export interface GovernanceState {
  createSession(
    caller: Caller,
    protocolVersion: string,
    clientInfo: string,
  ): GovernanceSession | null;
  getSession(id: string): GovernanceSession | undefined;
  deleteSession(id: string): void;
  notifySession(id: string, event: string, data: unknown): boolean;
  broadcast(event: string, data: unknown): number;
  activeSessions(): number;
  sweepSessions(idleMs: number, now?: number): number;
  drainSessions(): void;

  takeToken(key: string, capacity: number, refillPerSecond: number, now?: number): TokenResult;
  breakerState(upstream: string): BreakerStateName;
  isBreakerOpen(upstream: string): boolean;
  onBreakerSuccess(upstream: string): boolean;
  onBreakerFailure(upstream: string, reason: string): boolean;

  acquire(
    slot: string,
    limit: number,
    maxQueueMs: number,
  ): Promise<{ ok: boolean; queueMs: number }>;
  release(slot: string): void;
  activeSlots(slot: string): number;
}

interface Bucket {
  tokens: number;
  lastRefill: number;
}

interface Breaker {
  state: BreakerStateName;
  failures: number;
  openedAt: number;
  windowStart: number;
  probing: boolean;
  reason: string;
}

interface Slot {
  active: number;
  waiters: Array<{
    resolve: (result: { ok: boolean; queueMs: number }) => void;
    timer: NodeJS.Timeout;
    enqueuedAt: number;
  }>;
}

const FAILURE_THRESHOLD = 5;
const COOLDOWN_MS = 30_000;
const FAILURE_WINDOW_MS = 60_000;
// Queue length bound. B1's `maxQueueMs` bounds how long a caller waits; this
// bounds how many callers may wait at all, so a flood cannot grow memory.
const MAX_WAITERS = 50;

export class InMemoryGovernanceState implements GovernanceState {
  private readonly sessions = new Map<string, GovernanceSession>();
  private readonly buckets = new Map<string, Bucket>();
  private readonly breakers = new Map<string, Breaker>();
  private readonly slots = new Map<string, Slot>();

  constructor(private readonly maxSessions = 5000) {
    // Buckets are key × tool (500 × 600 is possible); a periodic internal
    // sweep keeps the Map bounded. This is an implementation detail — no
    // business code reaches into the buckets.
    const sweepTimer = setInterval(() => this.sweepBuckets(), 60_000);
    sweepTimer.unref();
  }

  createSession(
    caller: Caller,
    protocolVersion: string,
    clientInfo: string,
  ): GovernanceSession | null {
    if (this.sessions.size >= this.maxSessions) return null;
    const now = Date.now();
    const session: GovernanceSession = {
      id: randomUUID(),
      caller,
      protocolVersion,
      clientInfo,
      createdAt: now,
      lastSeenAt: now,
      sse: null,
    };
    this.sessions.set(session.id, session);
    return session;
  }

  getSession(id: string): GovernanceSession | undefined {
    const session = this.sessions.get(id);
    if (session) session.lastSeenAt = Date.now();
    return session;
  }

  deleteSession(id: string): void {
    const session = this.sessions.get(id);
    if (session?.sse) session.sse.close();
    this.sessions.delete(id);
  }

  notifySession(id: string, event: string, data: unknown): boolean {
    const session = this.sessions.get(id);
    return session?.sse ? session.sse.write(event, data) : false;
  }

  broadcast(event: string, data: unknown): number {
    let sent = 0;
    for (const session of this.sessions.values()) {
      if (session.sse?.write(event, data)) sent++;
    }
    return sent;
  }

  activeSessions(): number {
    return this.sessions.size;
  }

  sweepSessions(idleMs: number, now = Date.now()): number {
    let removed = 0;
    for (const [id, session] of this.sessions) {
      if (now - session.lastSeenAt > idleMs) {
        this.deleteSession(id);
        removed++;
      }
    }
    return removed;
  }

  drainSessions(): void {
    for (const id of this.sessions.keys()) this.deleteSession(id);
  }

  // Token bucket: a forbidden call must be rejected BEFORE a token is taken,
  // so the governance chain calls this only after RBAC succeeds.
  takeToken(key: string, capacity: number, refillPerSecond: number, now = Date.now()): TokenResult {
    if (capacity <= 0) return { ok: false, retryAfterMs: 1000 };
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = { tokens: capacity, lastRefill: now };
      this.buckets.set(key, bucket);
    }
    const elapsed = Math.max(0, now - bucket.lastRefill);
    bucket.tokens = Math.min(capacity, bucket.tokens + (elapsed * refillPerSecond) / 1000);
    bucket.lastRefill = now;
    if (bucket.tokens < 1) {
      return { ok: false, retryAfterMs: Math.ceil(((1 - bucket.tokens) / refillPerSecond) * 1000) };
    }
    bucket.tokens -= 1;
    return { ok: true, retryAfterMs: 0 };
  }

  breakerState(upstream: string): BreakerStateName {
    const breaker = this.breakers.get(upstream);
    if (!breaker) return "closed";
    if (breaker.state === "open" && Date.now() - breaker.openedAt >= COOLDOWN_MS) {
      breaker.state = "half-open";
      breaker.probing = false;
    }
    return breaker.state;
  }

  // The reference breaker's `isOpen` claims the single half-open probe slot.
  // Keeping that inside the implementation preserves the interface: business
  // code still only asks "should this call fast-fail?".
  isBreakerOpen(upstream: string): boolean {
    const state = this.breakerState(upstream);
    if (state === "closed") return false;
    if (state === "open") return true;
    if (this.breakers.get(upstream)?.probing) return true;
    const breaker = this.breakers.get(upstream);
    if (breaker) breaker.probing = true;
    return false;
  }

  onBreakerSuccess(upstream: string): boolean {
    const breaker = this.breakers.get(upstream);
    if (!breaker) return false;
    const wasOpen = breaker.state !== "closed";
    this.breakers.delete(upstream);
    return wasOpen;
  }

  onBreakerFailure(upstream: string, reason: string): boolean {
    // A bad argument or a permission failure is a client problem. Counting it
    // would let any caller melt an otherwise healthy upstream.
    if (reason === "client-error") return false;
    const now = Date.now();
    const breaker = this.breakers.get(upstream) ?? {
      state: "closed" as BreakerStateName,
      failures: 0,
      openedAt: 0,
      windowStart: now,
      probing: false,
      reason: "",
    };
    if (now - breaker.windowStart > FAILURE_WINDOW_MS) {
      breaker.windowStart = now;
      breaker.failures = 0;
    }
    breaker.failures++;
    breaker.reason = reason;
    if (breaker.state === "half-open" || breaker.failures >= FAILURE_THRESHOLD) {
      breaker.state = "open";
      breaker.openedAt = now;
      breaker.probing = false;
    }
    this.breakers.set(upstream, breaker);
    return breaker.state === "open" && breaker.openedAt === now;
  }

  sweepBuckets(idleMs = 600_000, now = Date.now()): number {
    let removed = 0;
    for (const [key, bucket] of this.buckets) {
      if (now - bucket.lastRefill > idleMs) {
        this.buckets.delete(key);
        removed++;
      }
    }
    return removed;
  }

  bucketCount(): number {
    return this.buckets.size;
  }

  breakerSnapshot(upstream: string): { state: BreakerStateName; fails: number; openedAt: number } {
    const breaker = this.breakers.get(upstream);
    return {
      state: breaker?.state ?? "closed",
      fails: breaker?.failures ?? 0,
      openedAt: breaker?.openedAt ?? 0,
    };
  }

  breakerSnapshotAll(): Array<{
    upstream: string;
    state: BreakerStateName;
    fails: number;
    openedAt: number;
  }> {
    return [...this.breakers.entries()].map(([upstream, breaker]) => ({
      upstream,
      state: breaker.state,
      fails: breaker.failures,
      openedAt: breaker.openedAt,
    }));
  }

  slotStats(upstream: string): { active: number; waiting: number } {
    const state = this.slots.get(upstream);
    return { active: state?.active ?? 0, waiting: state?.waiters.length ?? 0 };
  }

  async acquire(
    slot: string,
    limit: number,
    maxQueueMs: number,
  ): Promise<{ ok: boolean; queueMs: number }> {
    const state = this.slots.get(slot) ?? { active: 0, waiters: [] };
    this.slots.set(slot, state);
    if (state.active < limit) {
      state.active++;
      return { ok: true, queueMs: 0 };
    }
    if (state.waiters.length >= MAX_WAITERS) {
      return Promise.resolve({ ok: false, queueMs: 0 });
    }
    return new Promise((resolve) => {
      const enqueuedAt = Date.now();
      const waiter = {
        resolve,
        enqueuedAt,
        timer: setTimeout(() => {
          const index = state.waiters.indexOf(waiter);
          if (index >= 0) state.waiters.splice(index, 1);
          resolve({ ok: false, queueMs: Date.now() - enqueuedAt });
        }, maxQueueMs),
      };
      state.waiters.push(waiter);
    });
  }

  release(slot: string): void {
    const state = this.slots.get(slot);
    if (!state) return;
    const waiter = state.waiters.shift();
    if (waiter) {
      clearTimeout(waiter.timer);
      waiter.resolve({ ok: true, queueMs: Date.now() - waiter.enqueuedAt });
      return; // active count is handed to the waiter, not decremented
    }
    state.active = Math.max(0, state.active - 1);
  }

  activeSlots(slot: string): number {
    return this.slots.get(slot)?.active ?? 0;
  }
}
