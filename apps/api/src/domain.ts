// Domain objects returned by repositories. Database row types never escape the
// repository layer, so a renamed column cannot leak into a service.
export type UserKind = "human" | "service";

export interface DomainUser {
  id: number;
  email: string;
  passwordHash: string | null;
  mustChangePassword: boolean;
  adminRole: string;
  toolRole: string;
  kind: UserKind;
  isDemo: boolean;
  status: string;
  createdAt: number;
  updatedAt: number;
}

/** Control-plane user list row. Never carries a password hash. */
export interface UserListItem {
  id: number;
  email: string;
  adminRole: string;
  toolRole: string;
  kind: UserKind;
  isDemo: boolean;
  status: string;
  createdAt: number;
  updatedAt: number;
}

export interface EmailCode {
  id: number;
  email: string;
  codeHash: string;
  expiresAt: number;
  attempts: number;
  used: boolean;
}

export interface ApiKeyRecord {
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

/** A key joined to its owner, for ownership and visibility decisions. */
export interface ApiKeyWithOwner {
  key: ApiKeyRecord;
  userEmail: string;
  userAdminRole: string;
}

/** Management view returned by GET /api/keys. Never carries the hash. */
export interface ManagedApiKeyRecord extends ApiKeyRecord {
  userEmail: string;
  canManage: boolean;
}

export interface Rule {
  effect: "allow" | "deny";
  pattern: string;
  sort: number;
  memo?: string;
}

export interface RoleRecord {
  name: string;
  description: string;
  isBuiltin: boolean;
  createdAt: number;
}

/** Health is the last probe/registration result only, not the breaker state. */
export type UpstreamStatus = "unknown" | "up" | "down";

export interface UpstreamRecord {
  id: number;
  name: string;
  displayName: string;
  transport: string;
  url: string | null;
  enabled: boolean;
  sensitivity: "normal" | "high";
  timeoutMs: number;
  concurrency: number;
  lastStatus: UpstreamStatus;
  /** Safe-to-display probe error; raw errors only reach logs/audit. */
  lastError: string;
  /** Epoch ms of the last probe / registration / test; null when never run. */
  lastCheckedAt: number | null;
  /** Whether encrypted upstream headers are stored; never expose the value. */
  hasHeaders: boolean;
}

export interface ToolSnapshotRecord {
  fullName: string;
  upstream: string;
  originalName: string;
  title: string;
  description: string;
  inputSchema: unknown;
}

export interface ToolOverrideRecord {
  fullName: string;
  description: string | null;
  enabled: boolean;
  rateQpm: number | null;
}

export interface AuditEntry {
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
  /**
   * Joined from api_keys for the audit ledger only. The write path never sets
   * them, and the plaintext key is never stored anywhere.
   */
  keyPrefix?: string | null;
  keyName?: string | null;
}

/** The five result categories the ledger UI and its export understand. */
export type AuditResultFilter = "success" | "forbidden" | "busy" | "timeout" | "observe";

/** Filters shared by the list query, the aggregate summary and the CSV export. */
export interface AuditQueryFilters {
  from?: number;
  to?: number;
  user?: string;
  tool?: string;
  /** Exact event names; the page asks for the two ledger events by default. */
  event?: string[];
  result?: AuditResultFilter;
  keyword?: string;
}

export interface AuditQuery {
  filters: AuditQueryFilters;
  page: number;
  limit: number;
}

/** Aggregates over the filtered set, not just the visible page. */
export interface AuditStats {
  total: number;
  failed: number;
  sensitive: number;
}

export interface AuditPage extends AuditStats {
  items: AuditEntry[];
  page: number;
  limit: number;
}

export interface ToolCallSample {
  ts: number;
  tool: string | null;
  upstream: string | null;
  userName: string | null;
  role: string | null;
  resultOk: boolean;
  /** Reports count sensitive touches per bucket; the write path never selects args. */
  sensitive: boolean;
  durationMs: number;
  event: string;
}

export type BreakerStateName = "closed" | "half-open" | "open";

export interface BreakerEventRecord {
  ts: number;
  upstream: string;
  from: string;
  to: string;
  reason: string;
}

/** One row of `GET /api/breaker-state`: runtime state joined to the last event. */
export interface BreakerStateEntry {
  upstream: string;
  displayName: string;
  enabled: boolean;
  state: BreakerStateName;
  consecutiveFailures: number;
  failureThreshold: number;
  /** Epoch ms of the trip; null when the breaker never opened. */
  openedAt: number | null;
  /** Epoch ms when an open breaker becomes probe-able; null when not open. */
  retryAt: number | null;
  /** Epoch ms of the last half-open probe claim; null when none yet. */
  lastProbeAt: number | null;
  /** Newest persisted transition for this upstream, if any. */
  lastEvent: BreakerEventRecord | null;
}

export interface BreakerStateResponse {
  threshold: number;
  cooldownMs: number;
  /** Server clock used to compute the countdown; avoids trusting the browser. */
  generatedAt: number;
  items: BreakerStateEntry[];
}

/** Filters shared by the event page and its total count. */
export interface BreakerEventQueryFilters {
  upstream?: string;
  /** Target state (`to_state`), e.g. open. */
  state?: BreakerStateName;
  from?: number;
  to?: number;
}

export interface BreakerEventQuery {
  filters: BreakerEventQueryFilters;
  page: number;
  limit: number;
}

export interface BreakerEventPage {
  items: BreakerEventRecord[];
  total: number;
  page: number;
  limit: number;
}

export type BackupStatus = "ok" | "failed";

export interface BackupRecord {
  id: number;
  filename: string;
  sizeBytes: number;
  createdBy: string;
  createdAt: number;
  status: BackupStatus;
}

export interface BackupQuery {
  page: number;
  limit: number;
}

export interface BackupPage {
  items: BackupRecord[];
  total: number;
  page: number;
  limit: number;
  /** The two tiles the page's summary card needs, read from the same query. */
  summary: {
    lastSuccess: BackupRecord | null;
    lastFailure: BackupRecord | null;
  };
}

export interface ChangeRecord {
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

/** Filters shared by the change list and its total count. */
export interface ChangeQueryFilters {
  actor?: string;
  targetType?: string;
  action?: string;
  from?: number;
  to?: number;
}

export interface ChangeQuery {
  filters: ChangeQueryFilters;
  page: number;
  limit: number;
}

export interface ChangePage {
  items: Array<ChangeRecord & { id: number }>;
  total: number;
  page: number;
  limit: number;
}

/** Authenticated data-plane identity. Fixed when the MCP session is created. */
export interface Caller {
  keyId: number;
  userId: number;
  keyPrefix: string;
  userName: string;
  toolRole: string;
  profile: string;
}
