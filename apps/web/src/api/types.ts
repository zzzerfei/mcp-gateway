// Web's view of the REST contract.
//
// These mirror apps/api/src/controllers and domain.ts. They are web-only view
// models (the API never imports them), so they live here rather than in
// @app/shared — the admission rule for the shared package is "both tiers need
// it". The API contract itself is pinned by the backend's route/OpenAPI tests.

/** Control-plane role; mirrors `AdminRole` in @app/shared. */
export type ControlRole = "owner" | "admin" | "viewer";

/** human accounts log in; service accounts only own API keys. */
export type UserKind = "human" | "service";

export type UserStatus = "active" | "disabled";

/** GET /api/auth/me — the access-token payload (role is re-read per request). */
export interface SessionUser {
  sub: number;
  email: string;
  adminRole: string;
  toolRole: string;
  mustChangePassword: boolean;
  /** human/service; `/me` names this field accountKind. */
  accountKind?: UserKind;
  isDemo?: boolean;
  kind?: "access" | "refresh";
}

/** Response of both login endpoints; the JWT itself is an httpOnly cookie. */
export interface LoginResponse {
  email: string;
  adminRole: string;
  toolRole: string;
  mustChangePassword: boolean;
  kind?: UserKind;
  isDemo?: boolean;
}

/** GET /api/auth/demo — public; credentials only exist when DEMO_MODE=true. */
export interface DemoAccountDto {
  enabled: boolean;
  email?: string;
  password?: string;
}

/** GET /api/users — never carries a password hash. */
export interface UserDto {
  id: number;
  email: string;
  adminRole: ControlRole;
  toolRole: string;
  kind: UserKind;
  isDemo: boolean;
  status: UserStatus;
  createdAt: number;
  updatedAt: number;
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
  topUsers: Array<{ user: string; count: number; failPct: number }>;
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
  /** Redacted sensitive touches in the bucket — the report's fourth chart. */
  sensitive: number;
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
  /** Joined from the key row by the ledger query; never the secret itself. */
  keyPrefix?: string | null;
  keyName?: string | null;
}

/** GET /api/audit — one page plus aggregates over the whole filtered set. */
export interface AuditPageDto {
  items: AuditEntryDto[];
  total: number;
  failed: number;
  sensitive: number;
  page: number;
  limit: number;
}

export interface IssuedKeyResponse {
  /** One-time plaintext; the server stores only its SHA-256. */
  raw: string;
  /** The issue/rotate endpoints return the bare record, without join fields. */
  key: ApiKeyRecordDto;
}

/** One row without the management join. */
export interface ApiKeyRecordDto {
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

/** GET /api/keys — the hash is never present. */
export interface ApiKeyDto extends ApiKeyRecordDto {
  /** Joined owner email; the admin view shows it instead of guessing. */
  userEmail: string;
  /** Whether the current actor may revoke/rotate this key. */
  canManage: boolean;
}

/** GET /api/tools */
export interface ToolDto {
  name: string;
  description: string;
  inputSchema: unknown;
}

/** POST /api/tools/:name/call */
export interface CallToolResponse {
  content: unknown;
  isError: boolean;
  errorCode: string | null;
  requestId: string;
  durationMs: number;
}

export type UpstreamLastStatus = "unknown" | "up" | "down";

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
  lastStatus: UpstreamLastStatus;
  /** Server-sanitized (safeMessage), never the raw upstream error. */
  lastError: string;
  lastCheckedAt: number | null;
  /** Whether encrypted credentials are stored; values are never returned. */
  hasHeaders: boolean;
}

/** POST /api/upstreams */
export interface RegisterUpstreamResponse {
  name: string;
  tools: number;
  /** Present when clearing credentials saved without a successful probe. */
  warning?: string;
}

/** POST /api/upstreams/test */
export interface TestUpstreamResponse {
  ok: true;
  tools: number;
  latencyMs: number;
}

/** GET /api/roles */
export interface RoleDto {
  name: string;
  description: string;
  isBuiltin: boolean;
  createdAt: number;
}

/** GET /api/roles/:name/rules */
export interface RoleRuleDto {
  effect: "allow" | "deny";
  pattern: string;
  sort: number;
  memo?: string;
}

/** POST /api/permissions/preview (and the preview half of save/rollback) */
export interface PermissionPreviewDto {
  role: string;
  currentCount: number;
  nextCount: number;
  gained: string[];
  lost: string[];
  affectedKeyCount: number;
  lostCalls7d: number;
  gainedCalls7d: number;
  totalImpact7d: number;
}

/** PUT /api/roles/:name/rules and POST /api/roles/:name/rules/rollback */
export interface RulesMutationResponse {
  ok: boolean;
  reason?: string;
  preview?: PermissionPreviewDto;
  dryRun?: boolean;
}

/** GET /api/changes — the recorded before/after snapshots. */
export interface ChangeDto {
  id: number;
  ts: number;
  actor: string;
  actorIp: string;
  targetType: string;
  targetId: string;
  action: string;
  before: unknown;
  after: unknown;
  diffSummary: string;
}

/** GET /api/changes — one page plus the total over the same filters. */
export interface ChangePageDto {
  items: ChangeDto[];
  total: number;
  page: number;
  limit: number;
}

/** GET /api/settings */
export type SettingsDto = Record<string, string>;

export interface SettingMutationResponse {
  ok: boolean;
  reason?: string;
}

/** GET /api/health */
export interface HealthDto {
  ok: boolean;
  db: string;
}

export type BreakerStateDto = "closed" | "half-open" | "open";

/** GET /api/breaker-state — one entry per registered upstream. */
export interface BreakerUpstreamStateDto {
  upstream: string;
  displayName: string;
  enabled: boolean;
  state: BreakerStateDto;
  consecutiveFailures: number;
  failureThreshold: number;
  openedAt: number | null;
  retryAt: number | null;
  lastProbeAt: number | null;
  lastEvent: BreakerEventDto | null;
}

export interface BreakerStateResponseDto {
  threshold: number;
  cooldownMs: number;
  /** Server clock the page uses to precompute the recovery countdown. */
  generatedAt: number;
  items: BreakerUpstreamStateDto[];
}

/** GET /api/breaker-events */
export interface BreakerEventDto {
  ts: number;
  upstream: string;
  from: string;
  to: string;
  reason: string;
}

export interface BreakerEventPageDto {
  items: BreakerEventDto[];
  total: number;
  page: number;
  limit: number;
}

/** GET /api/backups */
export interface BackupDto {
  id: number;
  filename: string;
  sizeBytes: number;
  createdBy: string;
  createdAt: number;
  status: "ok" | "failed";
}

export interface BackupPageDto {
  items: BackupDto[];
  total: number;
  page: number;
  limit: number;
  summary: {
    lastSuccess: BackupDto | null;
    lastFailure: BackupDto | null;
  };
}
