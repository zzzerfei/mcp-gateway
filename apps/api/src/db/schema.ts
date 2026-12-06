import { bigint, index, integer, pgTable, serial, text, uniqueIndex } from "drizzle-orm/pg-core";

// The single source of truth for table structure: drizzle-kit generates
// migrations from this file and `$inferSelect` derives row types from it.
// All timestamps are epoch milliseconds (INTEGER) so no layer parses or
// re-interprets a timezone between Postgres and the browser.

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    email: text("email").notNull(),
    passwordHash: text("password_hash"),
    mustChangePassword: integer("must_change_password").notNull().default(0),
    adminRole: text("admin_role").notNull().default("viewer"),
    toolRole: text("tool_role").notNull().default("intern"),
    // human accounts can log in; service accounts only hold API keys.
    kind: text("kind").notNull().default("human"),
    // The public demo account is seeded only when DEMO_MODE is on; it must not
    // be able to change its password or mint credentials.
    isDemo: integer("is_demo").notNull().default(0),
    status: text("status").notNull().default("active"),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (t) => [uniqueIndex("idx_users_email").on(t.email)],
);

export const emailCodes = pgTable(
  "email_codes",
  {
    id: serial("id").primaryKey(),
    email: text("email").notNull(),
    codeHash: text("code_hash").notNull(),
    expiresAt: bigint("expires_at", { mode: "number" }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    used: integer("used").notNull().default(0),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (t) => [index("idx_email_codes_email").on(t.email)],
);

// A Key carries the data-plane identity only. The control-plane role lives on
// users.adminRole so an administrator does not automatically get every tool.
export const apiKeys = pgTable(
  "api_keys",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id),
    keyHash: text("key_hash").notNull(),
    keyPrefix: text("key_prefix").notNull(),
    name: text("name").notNull(),
    team: text("team").notNull().default(""),
    toolRole: text("tool_role").notNull(),
    profile: text("profile").notNull().default(""),
    expiresAt: bigint("expires_at", { mode: "number" }),
    revoked: integer("revoked").notNull().default(0),
    revokedAt: bigint("revoked_at", { mode: "number" }),
    revokeReason: text("revoke_reason").notNull().default(""),
    lastUsedAt: bigint("last_used_at", { mode: "number" }),
    createdBy: text("created_by").notNull().default(""),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (t) => [
    uniqueIndex("idx_api_keys_hash").on(t.keyHash),
    index("idx_api_keys_user").on(t.userId),
    index("idx_api_keys_prefix").on(t.keyPrefix),
  ],
);

export const roles = pgTable("roles", {
  name: text("name").primaryKey(),
  description: text("description").notNull().default(""),
  isBuiltin: integer("is_builtin").notNull().default(0),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
});

export const roleRules = pgTable(
  "role_rules",
  {
    id: serial("id").primaryKey(),
    role: text("role").notNull(),
    effect: text("effect").notNull(),
    pattern: text("pattern").notNull(),
    sort: integer("sort").notNull().default(0),
    memo: text("memo").notNull().default(""),
  },
  (t) => [index("idx_rules_role_sort").on(t.role, t.sort)],
);

export const upstreams = pgTable(
  "upstreams",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    displayName: text("display_name").notNull().default(""),
    transport: text("transport").notNull().default("http"),
    url: text("url"),
    headersEnc: text("headers_enc"),
    command: text("command"),
    argsJson: text("args_json"),
    cwd: text("cwd"),
    envEnc: text("env_enc"),
    sensitivity: text("sensitivity").notNull().default("normal"),
    enabled: integer("enabled").notNull().default(1),
    owner: text("owner").notNull().default(""),
    timeoutMs: integer("timeout_ms").notNull().default(20000),
    concurrency: integer("concurrency").notNull().default(20),
    remark: text("remark").notNull().default(""),
    lastStatus: text("last_status").notNull().default("unknown"),
    lastError: text("last_error").notNull().default(""),
    lastCheckedAt: bigint("last_checked_at", { mode: "number" }),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
    updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
  },
  (t) => [uniqueIndex("idx_upstreams_name").on(t.name)],
);

// Snapshot is overwritten on refresh; admin overrides live in their own table
// so a refresh never destroys them.
export const toolsSnapshot = pgTable(
  "tools_snapshot",
  {
    fullName: text("full_name").primaryKey(),
    upstream: text("upstream").notNull(),
    originalName: text("original_name").notNull(),
    title: text("title").notNull().default(""),
    description: text("description").notNull().default(""),
    inputSchema: text("input_schema").notNull().default("{}"),
    firstSeenAt: bigint("first_seen_at", { mode: "number" }).notNull(),
    lastSeenAt: bigint("last_seen_at", { mode: "number" }).notNull(),
  },
  (t) => [index("idx_snapshot_upstream").on(t.upstream)],
);

export const toolOverrides = pgTable("tool_overrides", {
  fullName: text("full_name").primaryKey(),
  description: text("description"),
  enabled: integer("enabled").notNull().default(1),
  rateQpm: integer("rate_qpm"),
  cacheTtlS: integer("cache_ttl_s").notNull().default(0),
  note: text("note").notNull().default(""),
  updatedBy: text("updated_by").notNull().default(""),
  updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
});

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedBy: text("updated_by").notNull().default(""),
  updatedAt: bigint("updated_at", { mode: "number" }).notNull(),
});

// Append-only: there is no business path that updates or deletes an audit row.
// Indexes are designed around the questions an auditor actually asks.
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: serial("id").primaryKey(),
    ts: bigint("ts", { mode: "number" }).notNull(),
    requestId: text("request_id").notNull(),
    event: text("event").notNull(),
    channel: text("channel").notNull().default("mcp"),
    keyId: integer("key_id"),
    userId: integer("user_id"),
    userName: text("user_name"),
    team: text("team"),
    role: text("role"),
    sessionId: text("session_id"),
    tool: text("tool"),
    upstream: text("upstream"),
    argsDigest: text("args_digest"),
    argsFull: text("args_full"),
    resultBytes: integer("result_bytes"),
    resultOk: integer("result_ok").notNull().default(1),
    errorCode: text("error_code"),
    errorMsg: text("error_msg"),
    durationMs: integer("duration_ms"),
    queueMs: integer("queue_ms"),
    sensitive: integer("sensitive").notNull().default(0),
    redacted: integer("redacted").notNull().default(0),
    callerIp: text("caller_ip"),
    clientInfo: text("client_info"),
  },
  (t) => [
    index("idx_audit_ts").on(t.ts),
    index("idx_audit_user_ts").on(t.userName, t.ts),
    index("idx_audit_tool_ts").on(t.tool, t.ts),
    index("idx_audit_upstream_ts").on(t.upstream, t.ts),
    index("idx_audit_request").on(t.requestId),
  ],
);

export const changeLogs = pgTable(
  "change_logs",
  {
    id: serial("id").primaryKey(),
    ts: bigint("ts", { mode: "number" }).notNull(),
    actor: text("actor").notNull(),
    actorIp: text("actor_ip").notNull().default(""),
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    action: text("action").notNull(),
    beforeJson: text("before_json"),
    afterJson: text("after_json"),
    diffSummary: text("diff_summary").notNull().default(""),
  },
  (t) => [index("idx_change_ts").on(t.ts), index("idx_change_target").on(t.targetType, t.targetId)],
);

export const circuitBreakerEvents = pgTable(
  "circuit_breaker_events",
  {
    id: serial("id").primaryKey(),
    ts: bigint("ts", { mode: "number" }).notNull(),
    upstream: text("upstream").notNull(),
    fromState: text("from_state").notNull(),
    toState: text("to_state").notNull(),
    reason: text("reason").notNull().default(""),
    createdAt: bigint("created_at", { mode: "number" }).notNull(),
  },
  (t) => [index("idx_breaker_events_up_ts").on(t.upstream, t.ts)],
);

export const backups = pgTable("backups", {
  id: serial("id").primaryKey(),
  filename: text("filename").notNull(),
  sizeBytes: integer("size_bytes").notNull().default(0),
  createdBy: text("created_by").notNull().default(""),
  createdAt: bigint("created_at", { mode: "number" }).notNull(),
  status: text("status").notNull().default("ok"),
});
