// Web's view of the REST contract.
//
// These mirror apps/api/src/controllers and domain.ts. They are web-only view
// models (the API never imports them), so they live here rather than in
// @app/shared — the admission rule for the shared package is "both tiers need
// it". The API contract itself is pinned by the backend's route/OpenAPI tests.

/** GET /api/auth/me — the access-token payload. */
export interface SessionUser {
  sub: number;
  email: string;
  adminRole: string;
  toolRole: string;
  mustChangePassword: boolean;
  kind?: "access" | "refresh";
}

/** Response of both login endpoints; the JWT itself is an httpOnly cookie. */
export interface LoginResponse {
  email: string;
  adminRole: string;
  toolRole: string;
  mustChangePassword: boolean;
}

/** POST /api/auth/send-code — devCode only exists in test mode. */
export type ServiceResult<T> = { ok: true; value: T } | { ok: false; reason: string };
export type SendCodeResult = ServiceResult<{ devCode?: string }>;

export interface ChangePasswordResponse {
  ok: true;
}

export interface LogoutResponse {
  ok: true;
}

/** GET /api/stats/overview */
export interface StatsOverview {
  days: number;
  totalCalls: number;
  totalFails: number;
  topTools: Array<{ tool: string; count: number; failPct: number }>;
  p95ByUpstream: Array<{ upstream: string; count: number; p95Ms: number }>;
  topUsers: Array<[string, number]>;
  rbacMode: string;
  wouldForbidCount: number;
  liveMetrics: {
    total: number;
    fails: number;
    byUpstream: Array<{ upstream: string; count: number; p95Ms: number }>;
  };
}

/** GET /api/stats/timeseries */
export interface TimeseriesPoint {
  ts: number;
  total: number;
  fails: number;
  failPct: number;
}

/** GET /api/audit */
export interface AuditEntryDto {
  ts: number;
  requestId: string;
  event: string;
  channel: string;
  keyId: number | null;
  userId: number | null;
  userName: string | null;
  role: string | null;
  sessionId: string | null;
  tool: string | null;
  upstream: string | null;
  argsDigest?: string | null;
  argsFull: string | null;
  resultOk: boolean;
  errorCode?: string | null;
  errorMsg?: string | null;
  durationMs: number | null;
  queueMs?: number | null;
  sensitive: boolean;
  redacted: boolean;
  callerIp: string | null;
}

/** GET /api/keys — the hash is never present. */
export interface ApiKeyDto {
  id: number;
  userId: number;
  keyPrefix: string;
  name: string;
  team: string;
  toolRole: string;
  profile: string;
  expiresAt: number | null;
  revoked: boolean;
  revokedAt: number | null;
  lastUsedAt: number | null;
  createdAt: number;
}

/** GET /api/tools */
export interface ToolDto {
  name: string;
  description: string;
  inputSchema: unknown;
}

/** GET /api/upstreams */
export interface UpstreamDto {
  id: number;
  name: string;
  displayName: string;
  transport: string;
  url: string | null;
  enabled: boolean;
  sensitivity: "normal" | "high";
  timeoutMs: number;
  concurrency: number;
  lastStatus: string;
}

/** GET /api/health */
export interface HealthDto {
  ok: boolean;
  db: string;
}
