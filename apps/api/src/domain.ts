// Domain objects returned by repositories. Database row types never escape the
// repository layer, so a renamed column cannot leak into a service.
export interface DomainUser {
  id: number;
  email: string;
  passwordHash: string | null;
  mustChangePassword: boolean;
  adminRole: string;
  toolRole: string;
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
  lastStatus: string;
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
}

export interface ToolCallSample {
  ts: number;
  tool: string | null;
  upstream: string | null;
  userName: string | null;
  role: string | null;
  resultOk: boolean;
  durationMs: number;
  event: string;
}

export interface BreakerEventRecord {
  ts: number;
  upstream: string;
  from: string;
  to: string;
  reason: string;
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

/** Authenticated data-plane identity. Fixed when the MCP session is created. */
export interface Caller {
  keyId: number;
  userId: number;
  keyPrefix: string;
  userName: string;
  toolRole: string;
  profile: string;
}
